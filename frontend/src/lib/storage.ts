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

// ============================================================================
// Session Shared Resources Vault (private Supabase Storage bucket)
// ============================================================================

export const SESSION_RESOURCES_BUCKET = "session-resources";
export const MAX_RESOURCE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_RESOURCE_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "txt",
  "md",
  "csv",
  "json",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "xls",
  "xlsx",
  "zip",
]);

export interface SessionResourceFile {
  path: string;
  objectName: string;
  displayName: string;
  uploaderId: string | null;
  sizeBytes: number;
  mimeType: string;
  ext: string;
  createdAt: string;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || "resource";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return (cleaned || "resource").slice(0, 90);
}

function parseObjectName(objectName: string): {
  uploaderId: string | null;
  displayName: string;
  ext: string;
} {
  // Format: <uploaderUuid>__<timestamp>__<sanitizedFilename>
  const parts = objectName.split("__");
  let uploaderId: string | null = null;
  let displayName = objectName;
  if (parts.length >= 3) {
    uploaderId = parts[0] || null;
    displayName = parts.slice(2).join("__");
  }
  const ext = displayName.includes(".") ? displayName.split(".").pop()?.toLowerCase() || "" : "";
  return { uploaderId, displayName, ext };
}

export async function listSessionResources(sessionId: string): Promise<SessionResourceFile[]> {
  if (!supabase) {
    throw new Error("Supabase Storage is not configured.");
  }
  const { data, error } = await supabase.storage
    .from(SESSION_RESOURCES_BUCKET)
    .list(sessionId, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? [])
    .filter((obj) => obj.name && obj.name !== ".emptyFolderPlaceholder")
    .map((obj) => {
      const parsed = parseObjectName(obj.name);
      return {
        path: `${sessionId}/${obj.name}`,
        objectName: obj.name,
        displayName: parsed.displayName,
        uploaderId: parsed.uploaderId,
        sizeBytes: Number(obj.metadata?.size ?? 0),
        mimeType: String(obj.metadata?.mimetype ?? ""),
        ext: parsed.ext,
        createdAt: obj.created_at || new Date().toISOString(),
      };
    });
}

export async function uploadSessionResource(
  sessionId: string,
  userId: string,
  file: File
): Promise<SessionResourceFile> {
  if (!supabase) {
    throw new Error("Supabase Storage is not configured.");
  }
  const ext = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "" : "";
  if (!ALLOWED_RESOURCE_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file type (.${ext || "unknown"}). Allowed: PDF, images, slides, docs, sheets, CSV, TXT, MD, JSON, ZIP.`
    );
  }
  if (file.size > MAX_RESOURCE_SIZE_BYTES) {
    throw new Error("File must be 10 MB or smaller.");
  }

  const safeName = sanitizeFileName(file.name);
  const objectName = `${userId}__${Date.now()}__${safeName}`;
  const path = `${sessionId}/${objectName}`;

  const { error } = await supabase.storage
    .from(SESSION_RESOURCES_BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || undefined,
    });

  if (error) {
    throw new Error(error.message);
  }

  return {
    path,
    objectName,
    displayName: safeName,
    uploaderId: userId,
    sizeBytes: file.size,
    mimeType: file.type,
    ext,
    createdAt: new Date().toISOString(),
  };
}

export async function getSessionResourceDownloadUrl(path: string): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase Storage is not configured.");
  }
  const { data, error } = await supabase.storage
    .from(SESSION_RESOURCES_BUCKET)
    .createSignedUrl(path, 3600);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Could not create download link.");
  }
  return data.signedUrl;
}

export async function deleteSessionResource(path: string): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase Storage is not configured.");
  }
  const { error } = await supabase.storage.from(SESSION_RESOURCES_BUCKET).remove([path]);
  if (error) {
    throw new Error(error.message);
  }
}
