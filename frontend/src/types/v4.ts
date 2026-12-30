export type SnapshotKind = "notes" | "whiteboard" | "code" | "kanban";

export interface SessionSnapshotItem {
  session_id: string;
  kind: SnapshotKind;
  payload_json: string;
  updated_by_id: string | null;
  updated_at: string;
}

export type RunnableLanguage = "python" | "javascript" | "typescript" | "cpp" | "java";

export interface CodeRunResult {
  language: string;
  stdout: string;
  stderr: string;
  exit_code: number | null;
  timed_out: boolean;
  runtime_ms: number | null;
}

export type InterviewRecommendation =
  | "strong_hire"
  | "hire"
  | "leaning_hire"
  | "needs_practice";

export interface InterviewScorecard {
  id: string;
  session_id: string;
  interviewer_id: string;
  interviewer_name: string;
  candidate_id: string;
  candidate_name: string;
  role_track: string;
  problem_title: string;
  communication: number;
  problem_solving: number;
  code_quality: number;
  technical_depth: number;
  overall_score: number;
  strengths: string | null;
  improvements: string | null;
  recommendation: InterviewRecommendation;
  created_at: string;
}

export interface TeachingCertificate {
  user_id: string;
  full_name: string;
  college: string | null;
  certificate_id: string;
  tier: "peer_learner" | "verified_mentor" | "top_mentor";
  eligible: boolean;
  sessions_completed: number;
  sessions_hosted_completed: number;
  cancelled_as_host: number;
  reliability_pct: number | null;
  total_teaching_hours: number;
  total_learning_hours: number;
  avg_rating: number;
  review_count: number;
  top_skills: string[];
  issued_at: string;
}
