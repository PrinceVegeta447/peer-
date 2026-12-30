import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckSquare, Search, Square, UserPlus, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";

interface InviteMembersModalProps {
  open: boolean;
  sessionId: string;
  sessionTitle: string;
  existingParticipantIds: string[];
  onClose: () => void;
  onInvited: () => void;
}

export function InviteMembersModal({
  open,
  sessionId,
  sessionTitle,
  existingParticipantIds,
  onClose,
  onInvited,
}: InviteMembersModalProps) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [autoExpand, setAutoExpand] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const connsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.getConnections,
    enabled: open,
  });

  const existingSet = useMemo(() => new Set(existingParticipantIds), [existingParticipantIds]);

  const availablePeers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (connsQuery.data ?? [])
      .map((c) => c.peer)
      .filter((p) => {
        if (existingSet.has(p.user_id)) return false;
        if (!q) return true;
        return (
          p.full_name.toLowerCase().includes(q) ||
          (p.college || "").toLowerCase().includes(q)
        );
      });
  }, [connsQuery.data, existingSet, search]);

  if (!open) return null;

  const toggle = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const selectAllAvailable = () => {
    if (availablePeers.length === 0) return;
    const allSelected = availablePeers.every((p) => selectedIds.includes(p.user_id));
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(availablePeers.map((p) => p.user_id));
    }
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      toast.error("Select at least one peer to invite.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.inviteMembersToSession(sessionId, selectedIds, autoExpand);
      toast.success(
        res.added_count > 0
          ? `Invited ${res.added_count} member(s) to "${sessionTitle}"!`
          : "Selected members are already in this room."
      );
      setSelectedIds([]);
      setSearch("");
      onInvited();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not invite members.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="card-elevated w-full max-w-lg rounded-2xl p-6 text-[var(--fg)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg font-bold">
              <UserPlus className="h-5 w-5 text-[var(--primary)]" />
              Invite Members
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted-fg)]">
              Add multiple accepted connections into{" "}
              <span className="font-semibold text-[var(--fg)]">{sessionTitle}</span> at once.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close invite modal">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search connections..."
                className="pl-9"
              />
            </div>
            {availablePeers.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={selectAllAvailable}>
                {availablePeers.every((p) => selectedIds.includes(p.user_id))
                  ? "Clear"
                  : "Select all"}
              </Button>
            )}
          </div>

          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2">
            {connsQuery.isLoading ? (
              <p className="py-8 text-center text-xs text-[var(--muted-fg)]">
                Loading your connections…
              </p>
            ) : availablePeers.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--muted-fg)]">
                {(connsQuery.data ?? []).length === 0
                  ? "You don't have any accepted connections yet."
                  : "All matching connections are already inside this session."}
              </p>
            ) : (
              availablePeers.map((peer) => {
                const checked = selectedIds.includes(peer.user_id);
                return (
                  <button
                    key={peer.user_id}
                    type="button"
                    onClick={() => toggle(peer.user_id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer",
                      checked
                        ? "border-[var(--primary)] bg-[var(--accent-soft)]"
                        : "border-transparent hover:bg-[var(--surface-muted)]"
                    )}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[var(--muted-fg)]" />
                    )}
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[11px] font-bold text-[var(--primary)]">
                      {getInitials(peer.full_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{peer.full_name}</p>
                      <p className="truncate text-[11px] text-[var(--muted-fg)]">
                        {peer.college || peer.location || "PeerLoop Student"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--muted-fg)] cursor-pointer">
            <input
              type="checkbox"
              checked={autoExpand}
              onChange={(e) => setAutoExpand(e.target.checked)}
              className="rounded border-[var(--border)] accent-[var(--primary)]"
            />
            Automatically increase room capacity if needed (up to 50)
          </label>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-4">
          <Badge variant="secondary">{selectedIds.length} selected</Badge>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={selectedIds.length === 0}
              isLoading={submitting}
              onClick={handleSubmit}
            >
              Invite {selectedIds.length > 0 ? selectedIds.length : ""} Member
              {selectedIds.length === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
