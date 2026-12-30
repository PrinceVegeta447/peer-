import type {
  AvailabilitySlot,
  LearningMode,
  TimeSlot,
  UserSkill,
} from "@/types/profile";

export type MatchMode = "skill_exchange" | "study_partner";
export type ConnectionRelation = "none" | "connected" | "pending_sent" | "pending_received";

export interface ScoreBreakdown {
  skills_score: number;
  availability_score: number;
  language_score: number;
  preference_score: number;
  completeness_score: number;
}

export interface MatchStudent {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  course_branch: string | null;
  academic_year: string | null;
  location: string | null;
  bio: string | null;
  preferred_language: string;
  learning_mode: LearningMode;
  avg_rating: number;
  review_count: number;
  total_xp: number;
  sessions_completed: number;
  completion_percentage: number;
  teach_skills: UserSkill[];
  learn_skills: UserSkill[];
  availability: AvailabilitySlot[];
  mode: MatchMode;
  compatibility_score: number;
  score_breakdown: ScoreBreakdown;
  match_reasons: string[];
  shared_interests: string[];
  they_can_teach_me: string[];
  i_can_teach_them: string[];
  connection_status: ConnectionRelation;
  connection_request_id: string | null;
  connection_id: string | null;
}

export interface PaginatedMatches {
  items: MatchStudent[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PeerSummary {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  course_branch: string | null;
  location: string | null;
  avg_rating: number;
  total_xp: number;
  teach_skills: UserSkill[];
  learn_skills: UserSkill[];
}

export interface ConnectionRequestItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  message: string | null;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  created_at: string;
  responded_at: string | null;
  peer: PeerSummary;
}

export interface ConnectionRequestsList {
  incoming: ConnectionRequestItem[];
  outgoing: ConnectionRequestItem[];
}

export interface ConnectionItem {
  id: string;
  connected_at: string;
  peer: PeerSummary;
}

export interface DiscoveryQueryParams {
  q?: string;
  skill?: string;
  college?: string;
  language?: string;
  location?: string;
  availability?: TimeSlot | "";
  learning_mode?: LearningMode | "";
  sort?: "compatibility" | "rating" | "recent";
  mode?: MatchMode;
  exclude_connected?: boolean;
  page?: number;
  page_size?: number;
}
