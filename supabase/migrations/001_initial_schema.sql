create extension if not exists pgcrypto;

create table if not exists public.capsules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  message text not null check (char_length(message) between 1 and 10000),
  unlock_at timestamptz not null,
  visibility text not null default 'private' check (visibility in ('private', 'public_link')),
  share_token text unique,
  cover_thumbnail_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint capsules_unlock_after_creation check (unlock_at > created_at),
  constraint capsules_public_share_token check (
    (visibility = 'public_link' and share_token is not null)
    or (visibility = 'private' and share_token is null)
  )
);

create table if not exists public.capsule_media (
  id uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules(id) on delete cascade,
  storage_path text not null unique,
  data_url text,
  media_type text not null check (media_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 5242880),
  uploaded_at timestamptz not null default now()
);

alter table public.capsule_media add column if not exists data_url text;

create index if not exists capsules_user_unlock_idx on public.capsules(user_id, unlock_at);
create index if not exists capsules_share_token_idx on public.capsules(share_token) where share_token is not null;
create index if not exists capsule_media_capsule_idx on public.capsule_media(capsule_id);

alter table public.capsules enable row level security;
alter table public.capsule_media enable row level security;

revoke all on public.capsules from anon, authenticated;
revoke all on public.capsule_media from anon, authenticated;
grant select, insert, update, delete on public.capsules to service_role;
grant select, insert, update, delete on public.capsule_media to service_role;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;

drop trigger if exists capsules_set_updated_at on public.capsules;
create trigger capsules_set_updated_at
before update on public.capsules
for each row
execute function public.set_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'capsule-media',
  'capsule-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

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
  first_media text;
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
          'signed_url', data_url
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

  select data_url
  into first_media
  from public.capsule_media
  where capsule_id = p_capsule.id
  order by uploaded_at
  limit 1;

  payload := payload || jsonb_build_object('message_snippet', left(p_capsule.message, 180));
  if first_media is not null then
    payload := payload || jsonb_build_object('thumbnail_url', first_media);
  end if;
  return payload;
end;
$$;

create or replace function public.api_list_capsules()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'capsules',
    coalesce(jsonb_agg(public.api_capsule_json(c, false) order by c.unlock_at), '[]'::jsonb)
  )
  from public.capsules c
  where c.user_id = auth.uid();
$$;

create or replace function public.api_get_capsule(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  capsule public.capsules;
begin
  select * into capsule from public.capsules where id = p_id and user_id = auth.uid();
  if capsule.id is null then
    raise exception 'Capsule not found';
  end if;
  return public.api_capsule_json(capsule, true);
end;
$$;

create or replace function public.api_get_public_capsule(p_share_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  capsule public.capsules;
begin
  select * into capsule
  from public.capsules
  where share_token = p_share_token and visibility = 'public_link';
  if capsule.id is null then
    raise exception 'Capsule not found';
  end if;
  return public.api_capsule_json(capsule, true);
end;
$$;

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
      capsule.user_id || '/' || capsule.id || '/' || (item->>'storage_path'),
      item->>'data_url',
      item->>'media_type',
      (item->>'file_size_bytes')::integer
    );
  end loop;

  return public.api_capsule_json(capsule, true);
end;
$$;

create or replace function public.api_update_unlock_date(p_id uuid, p_unlock_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  capsule public.capsules;
begin
  select * into capsule from public.capsules where id = p_id and user_id = auth.uid();
  if capsule.id is null then
    raise exception 'Capsule not found';
  end if;
  if now() >= capsule.unlock_at then
    raise exception 'Unlocked capsules cannot be resealed';
  end if;
  if p_unlock_at <= now() then
    raise exception 'Unlock date must be in the future';
  end if;

  update public.capsules
  set unlock_at = p_unlock_at
  where id = p_id and user_id = auth.uid()
  returning * into capsule;

  return public.api_capsule_json(capsule, true);
end;
$$;

create or replace function public.api_delete_capsule(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.capsules where id = p_id and user_id = auth.uid();
  if not found then
    raise exception 'Capsule not found';
  end if;
end;
$$;

create or replace function public.api_delete_me()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.api_capsule_json(public.capsules, boolean) from public;
revoke all on function public.api_list_capsules() from public;
revoke all on function public.api_get_capsule(uuid) from public;
revoke all on function public.api_get_public_capsule(text) from public;
revoke all on function public.api_create_capsule(text, text, timestamptz, text, text, jsonb) from public;
revoke all on function public.api_update_unlock_date(uuid, timestamptz) from public;
revoke all on function public.api_delete_capsule(uuid) from public;
revoke all on function public.api_delete_me() from public;

grant execute on function public.api_list_capsules() to authenticated;
grant execute on function public.api_get_capsule(uuid) to authenticated;
grant execute on function public.api_get_public_capsule(text) to anon, authenticated;
grant execute on function public.api_create_capsule(text, text, timestamptz, text, text, jsonb) to authenticated;
grant execute on function public.api_update_unlock_date(uuid, timestamptz) to authenticated;
grant execute on function public.api_delete_capsule(uuid) to authenticated;
grant execute on function public.api_delete_me() to authenticated;
