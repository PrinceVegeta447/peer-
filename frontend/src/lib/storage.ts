import { supabase } from "@/lib/supabase";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB
const AVATAR_BUCKET = "avatars";

export async function uploadProfileAvatar(userId: string, file: File): Promise<string> {
  if (!supabase) {
    throw new Error(
      "Supabase Storage is not configured yet. You can still paste a direct image URL or configure frontend/.env."
    );
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Please upload a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error("Image must be 2 MB or smaller.");
  }

  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
    contentType: file.type,
  });

  if (error) {
    throw new Error(
      `Upload failed: ${error.message}. Ensure the public "avatars" bucket exists in Supabase Storage.`
    );
  }

  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
