export interface SkillEndorsementCount {
  skill_id: string;
  skill_name: string;
  endorsement_count: number;
  endorsed_by_me: boolean;
}

export interface EndorsementItem {
  id: string;
  endorser_id: string;
  endorsed_user_id: string;
  skill_id: string;
  skill_name: string;
  session_id: string;
  created_at: string;
}

export interface CircleMember {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  role: "owner" | "member" | string;
  joined_at: string;
}

export interface CirclePost {
  id: string;
  circle_id: string;
  author_id: string;
  author_name: string;
  author_avatar_url: string | null;
  body: string;
  session_id: string | null;
  session_title: string | null;
  created_at: string;
}

export interface CircleSummary {
  id: string;
  name: string;
  slug: string;
  topic: string;
  description: string | null;
  creator_id: string;
  creator_name: string;
  is_public: boolean;
  member_count: number;
  post_count: number;
  is_member: boolean;
  my_role: string | null;
  created_at: string;
}

export interface CircleDetail extends CircleSummary {
  members: CircleMember[];
  posts: CirclePost[];
}
