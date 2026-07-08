-- Migration 002: Adapt PL/pgSQL functions for Supabase Storage media.
--
-- Changes:
--   1. api_capsule_json — detail view returns storage_path alongside signed_url
--   2. api_capsule_json — summary view returns thumbnail_storage_path
--   3. api_create_capsule — data_url is now optional in media JSON

-- Re-create api_capsule_json with storage_path support
create or replace function public.api_capsule_json(p_capsule public.capsules, p_detail boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  unlocked boolean := now() >= p_capsule.unlock_at;
  media_count integer := 0;
  media_items jsonb := '[]'::jsonb;
  first_media_data_url text;
  first_media_storage_path text;
  payload jsonb;
begin
  select count(*) into media_count from public.capsule_media where capsule_id = p_capsule.id;

  payload := jsonb_build_object(
    'id', p_capsule.id,
    'title', p_capsule.title,
    'unlock_at', p_capsule.unlock_at,
    'visibility', p_capsule.visibility,
    'created_at', p_capsule.created_at,
    'is_unlocked', unlocked,
    'seconds_until_unlock', greatest(0, floor(extract(epoch from (p_capsule.unlock_at - now())))::integer),
    'media_count', media_count
  );

  if p_capsule.share_token is not null then
    payload := payload || jsonb_build_object('share_token', p_capsule.share_token);
  end if;

  if not unlocked then
    return payload;
  end if;

  if p_detail then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'media_type', media_type,
          'file_size_bytes', file_size_bytes,
          'uploaded_at', uploaded_at,
          'signed_url', data_url,
          'storage_path', storage_path
        )
        order by uploaded_at
      ),
      '[]'::jsonb
    )
    into media_items
    from public.capsule_media
    where capsule_id = p_capsule.id;

    return payload || jsonb_build_object('message', p_capsule.message, 'media', media_items);
  end if;

  -- Summary view: pick first media item for thumbnail
  select data_url, storage_path
  into first_media_data_url, first_media_storage_path
  from public.capsule_media
  where capsule_id = p_capsule.id
  order by uploaded_at
  limit 1;

  payload := payload || jsonb_build_object('message_snippet', left(p_capsule.message, 180));
  if first_media_data_url is not null then
    payload := payload || jsonb_build_object('thumbnail_url', first_media_data_url);
  elsif first_media_storage_path is not null then
    payload := payload || jsonb_build_object('thumbnail_storage_path', first_media_storage_path);
  end if;
  return payload;
end;
$$;

-- Re-create api_create_capsule: data_url is now optional in media items
create or replace function public.api_create_capsule(
  p_title text,
  p_message text,
  p_unlock_at timestamptz,
  p_visibility text,
  p_share_token text,
  p_media jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  capsule public.capsules;
  item jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_unlock_at <= now() then
    raise exception 'Unlock date must be in the future';
  end if;

  insert into public.capsules (user_id, title, message, unlock_at, visibility, share_token)
  values (auth.uid(), p_title, p_message, p_unlock_at, p_visibility, p_share_token)
  returning * into capsule;

  for item in select * from jsonb_array_elements(coalesce(p_media, '[]'::jsonb))
  loop
    insert into public.capsule_media (capsule_id, storage_path, data_url, media_type, file_size_bytes)
    values (
      capsule.id,
      item->>'storage_path',
      item->>'data_url',
      item->>'media_type',
      (item->>'file_size_bytes')::integer
    );
  end loop;

  return public.api_capsule_json(capsule, true);
end;
$$;
