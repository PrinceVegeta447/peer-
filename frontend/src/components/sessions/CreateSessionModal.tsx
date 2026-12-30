import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { api } from "@/services/api";
import type { LearningMode } from "@/types/profile";

interface CreateSessionModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateSessionModal({ open, onClose, onCreated }: CreateSessionModalProps) {
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [description, setDescription] = useState("");
  const [skillId, setSkillId] = useState("");
  const [dateTimeLocal, setDateTimeLocal] = useState(() => {
    const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    dt.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:00`;
  });
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [learningMode, setLearningMode] = useState<LearningMode>("online");
  const [meetingLink, setMeetingLink] = useState("");
  const [maxParticipants, setMaxParticipants] = useState(2);
  const [selectedInvites, setSelectedInvites] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const skillsQuery = useQuery({
    queryKey: ["skills-catalog"],
    queryFn: () => api.listSkills(),
    enabled: open,
  });

  const connectionsQuery = useQuery({
    queryKey: ["connections"],
    queryFn: api.getConnections,
    enabled: open,
  });

  if (!open) return null;

  const toggleInvite = (userId: string) => {
    setSelectedInvites((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || topic.trim().length < 2) {
      toast.error("Please provide a title and topic.");
      return;
    }
    const isoDate = new Date(dateTimeLocal).toISOString();
    setSubmitting(true);
    try {
      await api.createSession({
        title: title.trim(),
        topic: topic.trim(),
        description: description.trim() || undefined,
        skill_id: skillId || null,
        scheduled_at: isoDate,
        duration_minutes: Number(durationMinutes),
        learning_mode: learningMode,
        meeting_link: meetingLink.trim() || null,
        max_participants: Math.max(Number(maxParticipants), selectedInvites.length + 1, 2),
        invite_user_ids: selectedInvites,
      });
      toast.success("Learning session scheduled!");
      setTitle("");
      setTopic("");
      setDescription("");
      setMeetingLink("");
      setSelectedInvites([]);
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not schedule session.");
    } finally {
      setSubmitting(false);
    }
  };

  const connections = connectionsQuery.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="card-elevated max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--fg)]">Schedule Learning Session</h2>
            <p className="text-xs text-[var(--muted-fg)]">
              Create a session and optionally invite accepted connections.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sessTitle">Session title *</Label>
              <Input
                id="sessTitle"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Python Decorators ↔ Figma Auto-Layout"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessTopic">Topic *</Label>
              <Input
                id="sessTopic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Python / UI Design"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessSkill">Related skill</Label>
              <select
                id="sessSkill"
                value={skillId}
                onChange={(e) => setSkillId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="">Optional skill tag</option>
                {(skillsQuery.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessDate">Date & local time *</Label>
              <Input
                id="sessDate"
                type="datetime-local"
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessDur">Duration (minutes)</Label>
              <Input
                id="sessDur"
                type="number"
                min={15}
                max={480}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessMode">Mode</Label>
              <select
                id="sessMode"
                value={learningMode}
                onChange={(e) => setLearningMode(e.target.value as LearningMode)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="online">Online</option>
                <option value="offline">Offline / In-person</option>
                <option value="both">Hybrid</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessMax">Max participants</Label>
              <Input
                id="sessMax"
                type="number"
                min={2}
                max={50}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sessLink">External meeting link (optional)</Label>
              <Input
                id="sessLink"
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="Optional — every session includes a built-in PeerLoop video room"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sessDesc">Agenda / description</Label>
              <textarea
                id="sessDesc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline what you'll cover and any prep needed..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--fg)]"
              />
            </div>
          </div>

          {connections.length > 0 && (
            <div className="space-y-2">
              <Label>Invite connected peers (optional)</Label>
              <div className="flex flex-wrap gap-2">
                {connections.map((conn) => {
                  const active = selectedInvites.includes(conn.peer.user_id);
                  return (
                    <button
                      key={conn.id}
                      type="button"
                      onClick={() => toggleInvite(conn.peer.user_id)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--primary)]/50"
                      )}
                    >
                      {conn.peer.full_name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting}>
              Create Session
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
