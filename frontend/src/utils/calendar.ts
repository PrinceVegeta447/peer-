import type { LearningSessionItem } from "@/types/session";

function formatIcsUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * Generate and download an RFC 5545 `.ics` calendar file compatible with
 * Google Calendar, Apple Calendar, and Microsoft Outlook.
 */
export function downloadSessionIcs(session: LearningSessionItem): void {
  const start = new Date(session.scheduled_at);
  const end = new Date(start.getTime() + session.duration_minutes * 60_000);
  const roomUrl = `${window.location.origin}/sessions/${session.id}/room`;

  const descriptionParts = [
    session.description || `PeerLoop learning session: ${session.topic}`,
    `Join in-app room: ${roomUrl}`,
  ];
  if (session.meeting_link) {
    descriptionParts.push(`External link: ${session.meeting_link}`);
  }

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PeerLoop//Learning Sessions//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${session.id}@peerloop`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(`PeerLoop: ${session.title}`)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
    `URL:${roomUrl}`,
    `LOCATION:${escapeIcsText(session.learning_mode === "offline" ? "In-person" : roomUrl)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `peerloop-${session.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "session"}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
