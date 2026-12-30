import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import {
  deleteSessionResource,
  formatFileSize,
  getSessionResourceDownloadUrl,
  listSessionResources,
  SESSION_RESOURCES_BUCKET,
  uploadSessionResource,
  type SessionResourceFile,
} from "@/lib/storage";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { SessionParticipant } from "@/types/session";

interface SessionResourcesPanelProps {
  sessionId: string;
  currentUserId: string;
  isHost: boolean;
  participants: SessionParticipant[];
}

function FileIcon({ ext }: { ext: string }) {
  if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
    return <FileImage className="h-5 w-5 text-cyan-500" />;
  }
  if (["csv", "xls", "xlsx"].includes(ext)) {
    return <FileSpreadsheet className="h-5 w-5 text-emerald-500" />;
  }
  if (["md", "json", "txt"].includes(ext)) {
    return <FileCode2 className="h-5 w-5 text-violet-500" />;
  }
  if (ext === "zip") {
    return <FileArchive className="h-5 w-5 text-amber-500" />;
  }
  return <FileText className="h-5 w-5 text-[var(--primary)]" />;
}

export function SessionResourcesPanel({
  sessionId,
  currentUserId,
  isHost,
  participants,
}: SessionResourcesPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);

  const [files, setFiles] = useState<SessionResourceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const participantNameMap = new Map(participants.map((p) => [p.user_id, p.full_name]));

  const refresh = useCallback(async () => {
    if (!supabase) {
      setSetupError("Supabase Storage is not configured in this environment.");
      setLoading(false);
      return;
    }
    try {
      setSetupError(null);
      const list = await listSessionResources(sessionId);
      setFiles(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load resources.";
      if (/bucket/i.test(msg) && /not found/i.test(msg)) {
        setSetupError(
          `Create a private "${SESSION_RESOURCES_BUCKET}" bucket in Supabase Storage and apply the policies in backend/supabase/rls_policies.sql to enable file sharing.`
        );
      } else {
        setSetupError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Live broadcast so peers see new/deleted resources immediately
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel(`session-resources:${sessionId}`, {
      config: { broadcast: { self: false } },
    });
    channel
      .on("broadcast", { event: "resources_changed" }, () => {
        refresh();
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      supabase?.removeChannel(channel);
      channelRef.current = null;
    };
  }, [sessionId, refresh]);

  const notifyPeers = () => {
    channelRef.current?.send({
      type: "broadcast",
      event: "resources_changed",
      payload: {},
    });
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !currentUserId) return;
    setUploading(true);
    let uploadedCount = 0;
    try {
      for (const file of Array.from(fileList)) {
        try {
          await uploadSessionResource(sessionId, currentUserId, file);
          uploadedCount++;
        } catch (err) {
          toast.error(err instanceof Error ? err.message : `Failed to upload ${file.name}.`);
        }
      }
      if (uploadedCount > 0) {
        toast.success(
          `Uploaded ${uploadedCount} ${uploadedCount === 1 ? "resource" : "resources"}!`
        );
        await refresh();
        notifyPeers();
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDownload = async (item: SessionResourceFile) => {
    setDownloadingPath(item.path);
    try {
      const url = await getSessionResourceDownloadUrl(item.path);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate download link.");
    } finally {
      setDownloadingPath(null);
    }
  };

  const handleDelete = async (item: SessionResourceFile) => {
    if (!window.confirm(`Delete "${item.displayName}" from this session?`)) return;
    setDeletingPath(item.path);
    try {
      await deleteSessionResource(item.path);
      toast.success("Resource deleted.");
      setFiles((prev) => prev.filter((f) => f.path !== item.path));
      notifyPeers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete resource.");
    } finally {
      setDeletingPath(null);
    }
  };

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-[var(--fg)]">
            <Paperclip className="h-4 w-4 text-[var(--primary)]" />
            Shared Study Resources
            <Badge variant="secondary">{files.length}</Badge>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted-fg)]">
            PDFs, slides, cheat sheets, and datasets shared securely with confirmed participants (max
            10 MB per file).
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button
            type="button"
            size="sm"
            isLoading={uploading}
            disabled={Boolean(setupError)}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Upload File
          </Button>
        </div>
      </div>

      {/* Drag & Drop Upload Zone */}
      {!setupError && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors",
            dragging
              ? "border-[var(--primary)] bg-[var(--accent-soft)]/50"
              : "border-[var(--border)] bg-[var(--surface-muted)]/30 hover:border-[var(--primary)]/50"
          )}
        >
          <Upload className="mb-1.5 h-5 w-5 text-[var(--primary)]" />
          <p className="text-xs font-semibold text-[var(--fg)]">
            {uploading ? "Uploading…" : "Drop files here or click to browse"}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted-fg)]">
            PDF, PNG, JPG, PPTX, DOCX, XLSX, CSV, TXT, MD, JSON, ZIP
          </p>
        </div>
      )}

      {/* Setup / Storage Error Notice */}
      {setupError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
          <p className="font-semibold">Supabase Storage setup required</p>
          <p className="mt-1">{setupError}</p>
        </div>
      )}

      {/* File List */}
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
        </div>
      ) : files.length === 0 && !setupError ? (
        <div className="flex flex-col items-center gap-1.5 py-6 text-center text-xs text-[var(--muted-fg)]">
          <FolderOpen className="h-6 w-6 opacity-60" />
          <span>No study resources uploaded for this session yet.</span>
        </div>
      ) : (
        <ul className="space-y-2">
          {files.map((item) => {
            const uploaderName =
              (item.uploaderId && participantNameMap.get(item.uploaderId)) || "Participant";
            const canDelete = isHost || item.uploaderId === currentUserId;
            return (
              <li
                key={item.path}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)]">
                    <FileIcon ext={item.ext} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--fg)]">
                      {item.displayName}
                    </p>
                    <p className="truncate text-[11px] text-[var(--muted-fg)]">
                      {formatFileSize(item.sizeBytes)} · Shared by {uploaderName} ·{" "}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={downloadingPath === item.path}
                    onClick={() => handleDownload(item)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Open</span>
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      isLoading={deletingPath === item.path}
                      onClick={() => handleDelete(item)}
                      className="text-[var(--destructive)] hover:bg-rose-500/10"
                      aria-label={`Delete ${item.displayName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
