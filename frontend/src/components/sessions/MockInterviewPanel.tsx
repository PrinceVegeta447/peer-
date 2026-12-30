import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api } from "@/services/api";
import { cn } from "@/lib/utils";
import type { SessionParticipant } from "@/types/session";
import type { InterviewRecommendation } from "@/types/v4";

type Track = "DSA" | "System Design" | "Frontend" | "HR";

const TRACK_PROMPTS: Record<Track, Array<{ title: string; prompt: string; hint: string }>> = {
  DSA: [
    {
      title: "Two Sum (Easy)",
      prompt: "Given an integer array nums and an integer target, return indices of two numbers that add up to target.",
      hint: "Store seen values in a hash map to achieve O(n) time.",
    },
    {
      title: "LRU Cache (Medium)",
      prompt: "Design a data structure supporting O(1) get and put with least-recently-used eviction.",
      hint: "Combine a hash map with a doubly linked list (or OrderedDict).",
    },
    {
      title: "Valid Parentheses (Easy)",
      prompt: "Determine if a string containing (), {}, [] has properly nested and closed brackets.",
      hint: "Push expected closing brackets onto a stack.",
    },
  ],
  "System Design": [
    {
      title: "Design a URL Shortener",
      prompt: "Design a scalable service like bit.ly handling 100M redirects/day with custom aliases.",
      hint: "Discuss base62 encoding, read-heavy caching (Redis), DB indexing, and rate limiting.",
    },
    {
      title: "Design Real-Time Chat",
      prompt: "Design 1:1 messaging with delivery status, online presence, and history sync.",
      hint: "Cover WebSockets, message ordering IDs, fan-out, and offline queue storage.",
    },
  ],
  Frontend: [
    {
      title: "Build a Debounced Search Input",
      prompt: "Implement a search bar that avoids firing API calls on every keystroke and cancels stale requests.",
      hint: "Use setTimeout cleanup + AbortController or request sequence IDs.",
    },
    {
      title: "Accessible Modal Dialog",
      prompt: "Outline how to build a keyboard-accessible modal with focus trapping and Escape handling.",
      hint: "Cover role='dialog', aria-modal, focus restoration, and scroll lock.",
    },
  ],
  HR: [
    {
      title: "Tell me about a tough bug you solved",
      prompt: "Walk through a challenging technical problem using the STAR method (Situation, Task, Action, Result).",
      hint: "Quantify the impact and emphasize what you'd do differently next time.",
    },
    {
      title: "Disagreement with a teammate",
      prompt: "Describe a time you disagreed on an implementation or design choice and how you resolved it.",
      hint: "Show curiosity, objective trade-offs, and commitment to the team outcome.",
    },
  ],
};

const RECOMMENDATION_LABELS: Record<InterviewRecommendation, string> = {
  strong_hire: "Strong Hire",
  hire: "Hire",
  leaning_hire: "Leaning Hire",
  needs_practice: "Needs Practice",
};

interface MockInterviewPanelProps {
  sessionId: string;
  currentUserId: string;
  participants: SessionParticipant[];
}

export function MockInterviewPanel({
  sessionId,
  currentUserId,
  participants,
}: MockInterviewPanelProps) {
  const queryClient = useQueryClient();
  const candidates = participants.filter((p) => p.user_id !== currentUserId);

  const [track, setTrack] = useState<Track>("DSA");
  const [selectedPromptIdx, setSelectedPromptIdx] = useState(0);
  const [showHint, setShowHint] = useState(false);

  // Countdown timer
  const [durationMin, setDurationMin] = useState<30 | 45 | 60>(45);
  const [remainingSec, setRemainingSec] = useState(45 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Scorecard state
  const [candidateId, setCandidateId] = useState(candidates[0]?.user_id || "");
  const [problemTitle, setProblemTitle] = useState(TRACK_PROMPTS.DSA[0].title);
  const [communication, setCommunication] = useState(4);
  const [problemSolving, setProblemSolving] = useState(4);
  const [codeQuality, setCodeQuality] = useState(4);
  const [technicalDepth, setTechnicalDepth] = useState(4);
  const [recommendation, setRecommendation] = useState<InterviewRecommendation>("leaning_hire");
  const [strengths, setStrengths] = useState("");
  const [improvements, setImprovements] = useState("");
  const [saving, setSaving] = useState(false);

  const scorecardsQuery = useQuery({
    queryKey: ["session-scorecards", sessionId],
    queryFn: () => api.getSessionScorecards(sessionId),
  });

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          toast.info("Mock interview timer finished!");
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const selectTrack = (next: Track) => {
    setTrack(next);
    setSelectedPromptIdx(0);
    setShowHint(false);
    setProblemTitle(TRACK_PROMPTS[next][0].title);
  };

  const selectPrompt = (idx: number) => {
    setSelectedPromptIdx(idx);
    setShowHint(false);
    setProblemTitle(TRACK_PROMPTS[track][idx].title);
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  const activePrompt = TRACK_PROMPTS[track][selectedPromptIdx] || TRACK_PROMPTS[track][0];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = candidateId || candidates[0]?.user_id;
    if (!target) {
      toast.error("Invite a partner into this session to submit a scorecard.");
      return;
    }
    setSaving(true);
    try {
      await api.createScorecard({
        session_id: sessionId,
        candidate_id: target,
        role_track: track,
        problem_title: problemTitle.trim() || activePrompt.title,
        communication,
        problem_solving: problemSolving,
        code_quality: codeQuality,
        technical_depth: technicalDepth,
        strengths: strengths.trim() || undefined,
        improvements: improvements.trim() || undefined,
        recommendation,
      });
      toast.success("Mock interview scorecard saved!");
      setStrengths("");
      setImprovements("");
      queryClient.invalidateQueries({ queryKey: ["session-scorecards", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["my-scorecards"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save scorecard.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#0a0d16] text-slate-100">
      {/* Header & Timer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#121620] px-4 py-3">
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">Mock Interview Mode</h2>
        </div>

        <div className="flex items-center gap-2">
          {([30, 45, 60] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setDurationMin(m);
                setRemainingSec(m * 60);
              }}
              className={cn(
                "rounded px-2 py-1 text-[10px] font-semibold cursor-pointer",
                durationMin === m ? "bg-indigo-600 text-white" : "bg-white/10 text-slate-300"
              )}
            >
              {m}m
            </button>
          ))}
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 font-mono text-xs font-bold",
              remainingSec < 300 ? "text-amber-300" : "text-emerald-300"
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss}
          </span>
          <button
            type="button"
            onClick={() => setTimerRunning((v) => !v)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label={timerRunning ? "Pause timer" : "Start timer"}
          >
            {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setTimerRunning(false);
              setRemainingSec(durationMin * 60);
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-white/20 cursor-pointer"
            aria-label="Reset timer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-12">
        {/* Left: Track & Interviewer Prompt */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-white/10 bg-[#111521] p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(TRACK_PROMPTS) as Track[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => selectTrack(t)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer",
                    track === t ? "bg-indigo-600 text-white" : "bg-white/5 text-slate-300 hover:bg-white/10"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              value={selectedPromptIdx}
              onChange={(e) => selectPrompt(Number(e.target.value))}
              aria-label="Interview prompt"
              className="h-9 w-full rounded-lg border border-white/10 bg-[#0b0e17] px-3 text-xs text-white"
            >
              {TRACK_PROMPTS[track].map((p, idx) => (
                <option key={p.title} value={idx}>
                  {p.title}
                </option>
              ))}
            </select>

            <div className="rounded-lg bg-[#0b0e17] p-3 text-xs leading-relaxed text-slate-200">
              {activePrompt.prompt}
            </div>

            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              {showHint ? "Hide interviewer hint" : "Show interviewer hint"}
            </button>
            {showHint && (
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                {activePrompt.hint}
              </p>
            )}
          </div>

          {/* Saved scorecards in this session */}
          {(scorecardsQuery.data?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#111521] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-white">
                Submitted Scorecards ({scorecardsQuery.data!.length})
              </p>
              {scorecardsQuery.data!.map((sc) => (
                <div key={sc.id} className="rounded-lg border border-white/10 bg-[#0b0e17] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{sc.problem_title}</span>
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
                      {sc.overall_score.toFixed(1)} / 5
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {sc.interviewer_name} → {sc.candidate_name} · {RECOMMENDATION_LABELS[sc.recommendation]}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Structured Rubric Scorecard */}
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-white/10 bg-[#111521] p-4 lg:col-span-7"
        >
          <p className="text-xs font-semibold text-white">Interviewer Rubric Scorecard</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Candidate</label>
              <select
                value={candidateId || candidates[0]?.user_id || ""}
                onChange={(e) => setCandidateId(e.target.value)}
                disabled={candidates.length === 0}
                className="h-9 w-full rounded-lg border border-white/10 bg-[#0b0e17] px-3 text-xs text-white"
              >
                {candidates.length === 0 ? (
                  <option value="">No partner in session yet</option>
                ) : (
                  candidates.map((c) => (
                    <option key={c.user_id} value={c.user_id}>
                      {c.full_name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Problem / Topic</label>
              <input
                value={problemTitle}
                onChange={(e) => setProblemTitle(e.target.value)}
                maxLength={160}
                className="h-9 w-full rounded-lg border border-white/10 bg-[#0b0e17] px-3 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: "Communication", val: communication, set: setCommunication },
              { label: "Problem Solving", val: problemSolving, set: setProblemSolving },
              { label: "Code Quality", val: codeQuality, set: setCodeQuality },
              { label: "Technical Depth", val: technicalDepth, set: setTechnicalDepth },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-300">{row.label}</span>
                  <span className="font-bold text-indigo-300">{row.val} / 5</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={row.val}
                  onChange={(e) => row.set(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(RECOMMENDATION_LABELS) as InterviewRecommendation[]).map((rec) => (
              <button
                key={rec}
                type="button"
                onClick={() => setRecommendation(rec)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer",
                  recommendation === rec
                    ? "bg-emerald-600 text-white"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                )}
              >
                {RECOMMENDATION_LABELS[rec]}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <textarea
              rows={2}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="Key strengths..."
              className="rounded-lg border border-white/10 bg-[#0b0e17] p-2.5 text-xs text-white placeholder:text-slate-500"
            />
            <textarea
              rows={2}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              placeholder="Areas to improve..."
              className="rounded-lg border border-white/10 bg-[#0b0e17] p-2.5 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              isLoading={saving}
              disabled={candidates.length === 0}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Save Scorecard
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
