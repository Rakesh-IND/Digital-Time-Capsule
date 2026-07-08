import { supabase } from "./supabase";
import type { Capsule } from "../types";

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";

async function accessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("Please sign in again.");
  }
  return data.session.access_token;
}

async function parseError(response: Response): Promise<Error> {
  try {
    const body = await response.json();
    return new Error(body.detail || "Request failed");
  } catch {
    return new Error("Request failed");
  }
}

async function authedRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (!(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export async function listCapsules(): Promise<Capsule[]> {
  const data = await authedRequest<{ capsules: Capsule[] }>("/capsules");
  return data.capsules;
}

export async function getCapsule(id: string): Promise<Capsule> {
  return authedRequest<Capsule>(`/capsules/${id}`);
}

export async function getPublicCapsule(shareToken: string): Promise<Capsule> {
  const response = await fetch(`${API_URL}/public/capsules/${shareToken}`);
  if (!response.ok) {
    throw await parseError(response);
  }
  return response.json() as Promise<Capsule>;
}

export async function updateUnlockDate(id: string, unlockAt: string): Promise<Capsule> {
  return authedRequest<Capsule>(`/capsules/${id}/unlock-date`, {
    method: "PATCH",
    body: JSON.stringify({ unlock_at: unlockAt }),
  });
}

export async function deleteCapsule(id: string): Promise<void> {
  await authedRequest<void>(`/capsules/${id}`, { method: "DELETE" });
}

export async function deleteAccount(): Promise<void> {
  await authedRequest<void>("/me", { method: "DELETE" });
}

export async function createCapsule(
  formData: FormData,
  onProgress: (percent: number) => void,
): Promise<Capsule> {
  const token = await accessToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/capsules`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(JSON.parse(xhr.responseText) as Capsule);
        return;
      }
      try {
        const body = JSON.parse(xhr.responseText);
        reject(new Error(body.detail || "Capsule could not be sealed"));
      } catch {
        reject(new Error("Capsule could not be sealed"));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while sealing capsule"));
    xhr.send(formData);
  });
}
