from functools import lru_cache

from supabase import Client, create_client

from .config import get_settings


@lru_cache
def get_auth_client() -> Client:
    settings = get_settings()
    settings.require_supabase()
    return create_client(settings.supabase_url, settings.supabase_anon_key)


@lru_cache
def get_service_client() -> Client:
    """Supabase client authenticated with the service role key.

    Use for Storage uploads and signed URL generation — never expose
    this client or its key to the browser.
    """
    settings = get_settings()
    settings.require_supabase()
    return create_client(settings.supabase_url, settings.supabase_service_role_key)

