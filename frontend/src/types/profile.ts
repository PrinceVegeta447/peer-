export type LearningMode = "online" | "offline" | "both";
export type LearningStyle = "visual" | "hands_on" | "discussion" | "structured" | "mixed";
export type SkillType = "teach" | "learn";
export type ProficiencyLevel = "beginner" | "intermediate" | "advanced";
export type TimeSlot = "morning" | "afternoon" | "evening" | "night";

export interface Skill {
  id: string;
  name: string;
  slug: string;
  category: string;
  is_approved: boolean;
}

export interface UserSkill {
  skill_id: string;
  name: string;
  slug: string;
  category: string;
  skill_type: SkillType;
  proficiency_level: ProficiencyLevel;
}

export interface AvailabilitySlot {
  day_of_week: number; // 0 = Mon ... 6 = Sun
  time_slot: TimeSlot;
}

export interface StudentProfile {
  user_id: string;
  email: string | null;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  course_branch: string | null;
  academic_year: string | null;
  location: string | null;
  bio: string | null;
  preferred_language: string;
  learning_mode: LearningMode;
  learning_style: LearningStyle;
  weekly_goal_hours: number;
  timezone: string;
  onboarding_completed: boolean;
  completion_percentage: number;
  avg_rating: number;
  review_count: number;
  total_xp: number;
  sessions_completed: number;
  total_learning_minutes: number;
  teach_skills: UserSkill[];
  learn_skills: UserSkill[];
  availability: AvailabilitySlot[];
  updated_at: string;
}

export interface ProfileUpdatePayload {
  full_name?: string;
  avatar_url?: string | null;
  college?: string | null;
  course_branch?: string | null;
  academic_year?: string | null;
  location?: string | null;
  bio?: string | null;
  preferred_language?: string;
  learning_mode?: LearningMode;
  learning_style?: LearningStyle;
  weekly_goal_hours?: number;
  timezone?: string;
  availability?: AvailabilitySlot[];
  complete_onboarding?: boolean;
}

export interface SkillSelectionPayload {
  skill_id: string;
  proficiency_level: ProficiencyLevel;
}

export interface UserSkillsUpdatePayload {
  teach: SkillSelectionPayload[];
  learn: SkillSelectionPayload[];
}

export interface PortfolioAchievement {
  code: string;
  name: string;
  description: string;
  icon: string;
  unlocked_at: string | null;
}

export interface PortfolioReview {
  reviewer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface PublicPortfolio {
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
  learning_style: LearningStyle;
  avg_rating: number;
  review_count: number;
  total_xp: number;
  sessions_completed: number;
  total_learning_hours: number;
  current_streak_days: number;
  longest_streak_days: number;
  member_since: string;
  teach_skills: UserSkill[];
  learn_skills: UserSkill[];
  achievements: PortfolioAchievement[];
  recent_reviews: PortfolioReview[];
}

export const DAYS_OF_WEEK = [
  { value: 0, label: "Mon" },
  { value: 1, label: "Tue" },
  { value: 2, label: "Wed" },
  { value: 3, label: "Thu" },
  { value: 4, label: "Fri" },
  { value: 5, label: "Sat" },
  { value: 6, label: "Sun" },
] as const;

export const TIME_SLOTS: Array<{ value: TimeSlot; label: string; hint: string }> = [
  { value: "morning", label: "Morning", hint: "6am–12pm" },
  { value: "afternoon", label: "Afternoon", hint: "12pm–5pm" },
  { value: "evening", label: "Evening", hint: "5pm–9pm" },
  { value: "night", label: "Night", hint: "9pm–12am" },
];
