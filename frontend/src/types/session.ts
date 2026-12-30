import type { LearningMode } from "@/types/profile";

export type SessionStatus = "scheduled" | "ongoing" | "completed" | "cancelled";
export type SessionParticipantRole = "host" | "participant";

export interface SessionUserMini {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
}

export interface SessionParticipant {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
  role: SessionParticipantRole;
  joined_at: string;
}

export interface SessionRequestItem {
  id: string;
  session_id: string;
  requester: SessionUserMini;
  message: string | null;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  created_at: string;
}

export interface LearningSessionItem {
  id: string;
  host_id: string;
  host: SessionUserMini;
  skill_id: string | null;
  skill_name: string | null;
  title: string;
  description: string | null;
  topic: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_link: string | null;
  learning_mode: LearningMode;
  max_participants: number;
  status: SessionStatus;
  participant_count: number;
  is_participant: boolean;
  is_host: boolean;
  my_request_status: "pending" | "accepted" | "rejected" | "cancelled" | null;
  participants: SessionParticipant[];
  requests: SessionRequestItem[];
  created_at: string;
  updated_at: string;
}

export interface SessionCreatePayload {
  title: string;
  topic: string;
  description?: string;
  skill_id?: string | null;
  scheduled_at: string;
  duration_minutes: number;
  meeting_link?: string | null;
  learning_mode: LearningMode;
  max_participants: number;
  invite_user_ids?: string[];
}

export interface SessionRoomInfo {
  session_id: string;
  title: string;
  topic: string;
  provider: "webrtc" | "daily";
  room_name: string;
  room_url: string | null;
  domain: string | null;
  token: string | null;
  ice_servers: RTCIceServer[];
  display_name: string;
  scheduled_at: string;
  duration_minutes: number;
  is_host: boolean;
  external_meeting_link: string | null;
  status: SessionStatus;
  participants: SessionParticipant[];
}
