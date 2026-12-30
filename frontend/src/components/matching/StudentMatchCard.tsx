import { Link } from "react-router-dom";
import { Check, CheckCircle2, Clock, Star, UserPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getInitials } from "@/lib/utils";
import type { MatchStudent } from "@/types/matching";

interface StudentMatchCardProps {
  student: MatchStudent;
  onConnect: (student: MatchStudent) => void;
  onAcceptRequest?: (requestId: string) => void;
  isBusy?: boolean;
}

export function StudentMatchCard({
  student,
  onConnect,
  onAcceptRequest,
  isBusy = false,
}: StudentMatchCardProps) {
  const scoreVariant =
    student.compatibility_score >= 75
      ? "success"
      : student.compatibility_score >= 45
        ? "default"
        : "secondary";

  return (
    <Card className="flex h-full flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:border-[var(--primary)]/40">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-sm font-bold text-[var(--primary)]">
              {student.avatar_url ? (
                <img
                  src={student.avatar_url}
                  alt={student.full_name}
                  className="h-full w-full object-cover"
                />
              ) : (
                getInitials(student.full_name)
              )}
            </div>
            <div className="min-w-0">
              <Link
                to={`/students/${student.user_id}`}
                className="block truncate text-sm font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
              >
                {student.full_name}
              </Link>
              <p className="truncate text-xs text-[var(--muted-fg)]">
                {student.college || student.location || "PeerLoop Student"}
              </p>
            </div>
          </div>

          <Badge variant={scoreVariant} className="shrink-0">
            {student.compatibility_score}% Match
          </Badge>
        </div>

        {/* Rating & meta */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-fg)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--fg)]">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {student.review_count > 0 ? student.avg_rating.toFixed(1) : "New"}
          </span>
          <span>{student.preferred_language}</span>
          <span className="capitalize">{student.learning_mode}</span>
        </div>

        {/* Skills */}
        <div className="space-y-2.5 text-xs">
          <div>
            <p className="mb-1 font-medium text-[var(--muted-fg)]">Can teach</p>
            <div className="flex flex-wrap gap-1.5">
              {student.teach_skills.length > 0 ? (
                student.teach_skills.slice(0, 3).map((s) => (
                  <Badge key={s.skill_id}>{s.name}</Badge>
                ))
              ) : (
                <span className="text-[var(--muted-fg)]">None listed</span>
              )}
            </div>
          </div>
          <div>
            <p className="mb-1 font-medium text-[var(--muted-fg)]">Wants to learn</p>
            <div className="flex flex-wrap gap-1.5">
              {student.learn_skills.length > 0 ? (
                student.learn_skills.slice(0, 3).map((s) => (
                  <Badge key={s.skill_id} variant="outline">
                    {s.name}
                  </Badge>
                ))
              ) : (
                <span className="text-[var(--muted-fg)]">None listed</span>
              )}
            </div>
          </div>
        </div>

        {/* Match Reasons */}
        {student.match_reasons.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 text-xs text-[var(--muted-fg)]">
            {student.match_reasons.slice(0, 3).map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Actions */}
      <div className="mt-5 flex items-center gap-2 border-t border-[var(--border)] pt-4">
        <Link to={`/students/${student.user_id}`} className="flex-1">
          <Button variant="outline" size="sm" className="w-full">
            View Profile
          </Button>
        </Link>

        {student.connection_status === "connected" ? (
          <Button variant="secondary" size="sm" disabled className="flex-1">
            <Check className="h-3.5 w-3.5 text-[var(--success)]" />
            Connected
          </Button>
        ) : student.connection_status === "pending_sent" ? (
          <Button variant="secondary" size="sm" disabled className="flex-1">
            <Clock className="h-3.5 w-3.5" />
            Pending
          </Button>
        ) : student.connection_status === "pending_received" &&
          student.connection_request_id &&
          onAcceptRequest ? (
          <Button
            size="sm"
            className="flex-1"
            isLoading={isBusy}
            onClick={() => onAcceptRequest(student.connection_request_id!)}
          >
            Accept
          </Button>
        ) : (
          <Button
            size="sm"
            className="flex-1"
            isLoading={isBusy}
            onClick={() => onConnect(student)}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Connect
          </Button>
        )}
      </div>
    </Card>
  );
}
