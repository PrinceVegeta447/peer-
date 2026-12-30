import type { MatchStudent } from "@/types/matching";
import type { ConversationItem, NotificationItem } from "@/types/messaging";
import type { LearningSessionItem } from "@/types/session";

export interface ReviewItem {
  id: string;
  session_id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_avatar_url: string | null;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface UserReviews {
  user_id: string;
  avg_rating: number;
  review_count: number;
  items: ReviewItem[];
}

export interface AchievementItem {
  code: string;
  name: string;
  description: string;
  icon: string;
  xp_bonus: number;
  unlocked: boolean;
  unlocked_at: string | null;
}

export interface XPTransactionItem {
  id: string;
  amount: number;
  reason: string;
  description: string;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  total_xp: number;
  sessions_completed: number;
  avg_rating: number;
  review_count: number;
}

export interface ActivityPoint {
  week_label: string;
  hours: number;
  sessions: number;
}

export interface DailyActivityPoint {
  date: string;
  minutes: number;
  sessions: number;
  xp: number;
  level: number;
}

export interface XPBreakdownItem {
  reason: string;
  amount: number;
}

export interface DashboardAnalytics {
  total_learning_hours: number;
  sessions_completed: number;
  connections_count: number;
  total_xp: number;
  completion_percentage: number;
  avg_rating: number;
  review_count: number;
  weekly_goal_hours: number;
  weekly_goal_completed_hours: number;
  weekly_goal_progress_pct: number;
  current_streak_days: number;
  longest_streak_days: number;
  active_days_last_30: number;
  daily_activity: DailyActivityPoint[];
  weekly_activity: ActivityPoint[];
  xp_breakdown: XPBreakdownItem[];
  achievements: AchievementItem[];
  recent_xp: XPTransactionItem[];
  recommended_partners: MatchStudent[];
  upcoming_sessions: LearningSessionItem[];
  recent_messages: ConversationItem[];
  recent_notifications: NotificationItem[];
}
