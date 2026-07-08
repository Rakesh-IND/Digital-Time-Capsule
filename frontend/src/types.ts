export type Visibility = "private" | "public_link";

export type CapsuleMedia = {
  id: string;
  media_type: string;
  file_size_bytes?: number;
  uploaded_at?: string;
  signed_url: string;
  storage_path?: string;
};

export type Capsule = {
  id: string;
  title: string;
  unlock_at: string;
  visibility: Visibility;
  share_token?: string;
  created_at?: string;
  is_unlocked: boolean;
  seconds_until_unlock: number;
  media_count: number;
  message?: string;
  message_snippet?: string;
  media?: CapsuleMedia[];
  thumbnail_url?: string;
};

