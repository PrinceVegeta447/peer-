import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/services/api";
import type { LearningMode } from "@/types/profile";
import type { LearningSessionItem } from "@/types/session";

interface EditSessionModalProps {
  open: boolean;
  session: LearningSessionItem;
  onClose: () => void;
  onUpdated: () => void;
}

function toLocalDateTimeInput(iso: string): string {
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function EditSessionModal({ open, session, onClose, onUpdated }: EditSessionModalProps) {
  const [title, setTitle] = useState(session.title);
  const [topic, setTopic] = useState(session.topic);
  const [description, setDescription] = useState(session.description || "");
  const [dateTimeLocal, setDateTimeLocal] = useState(toLocalDateTimeInput(session.scheduled_at));
  const [durationMinutes, setDurationMinutes] = useState(session.duration_minutes);
  const [learningMode, setLearningMode] = useState<LearningMode>(session.learning_mode);
  const [meetingLink, setMeetingLink] = useState(session.meeting_link || "");
  const [maxParticipants, setMaxParticipants] = useState(session.max_participants);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(session.title);
    setTopic(session.topic);
    setDescription(session.description || "");
    setDateTimeLocal(toLocalDateTimeInput(session.scheduled_at));
    setDurationMinutes(session.duration_minutes);
    setLearningMode(session.learning_mode);
    setMeetingLink(session.meeting_link || "");
    setMaxParticipants(session.max_participants);
  }, [open, session]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || topic.trim().length < 2) {
      toast.error("Please enter a valid title and topic.");
      return;
    }
    setSaving(true);
    try {
      await api.updateSession(session.id, {
        title: title.trim(),
        topic: topic.trim(),
        description: description.trim() || undefined,
        scheduled_at: new Date(dateTimeLocal).toISOString(),
        duration_minutes: Number(durationMinutes),
        learning_mode: learningMode,
        meeting_link: meetingLink.trim() || null,
        max_participants: Math.max(Number(maxParticipants), session.participant_count, 2),
      });
      toast.success("Session updated!");
      onUpdated();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update session.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="card-elevated max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--fg)]">Edit Learning Session</h2>
            <p className="text-xs text-[var(--muted-fg)]">Update schedule, agenda, or capacity.</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close edit modal">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="editTitle">Session title</Label>
              <Input id="editTitle" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editTopic">Topic</Label>
              <Input id="editTopic" value={topic} onChange={(e) => setTopic(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editDur">Duration (min)</Label>
              <Input
                id="editDur"
                type="number"
                min={15}
                max={480}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editDate">Date & local time</Label>
              <Input
                id="editDate"
                type="datetime-local"
                value={dateTimeLocal}
                onChange={(e) => setDateTimeLocal(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="editMax">Max participants</Label>
              <Input
                id="editMax"
                type="number"
                min={Math.max(2, session.participant_count)}
                max={50}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="editMode">Mode</Label>
              <select
                id="editMode"
                value={learningMode}
                onChange={(e) => setLearningMode(e.target.value as LearningMode)}
                className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="online">Online</option>
                <option value="offline">Offline / In-person</option>
                <option value="both">Hybrid</option>
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="editLink">External meeting link (optional)</Label>
              <Input
                id="editLink"
                type="url"
                value={meetingLink}
                onChange={(e) => setMeetingLink(e.target.value)}
                placeholder="Optional — built-in PeerLoop video room is always active"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="editDesc">Description / agenda</Label>
              <textarea
                id="editDesc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--fg)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
