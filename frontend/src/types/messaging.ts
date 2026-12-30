export type NotificationType =
  | "connection_request"
  | "connection_accepted"
  | "new_message"
  | "session_invitation"
  | "session_request"
  | "session_request_accepted"
  | "session_reminder"
  | "session_completed"
  | "review_received"
  | "achievement_unlocked";

export interface ConversationPeer {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college: string | null;
}

export interface ConversationItem {
  id: string;
  peer: ConversationPeer;
  last_message_preview: string | null;
  last_message_at: string | null;
  unread_count: number;
  created_at: string;
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
  /** Client-only optimistic state flag */
  pending?: boolean;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationList {
  items: NotificationItem[];
  unread_count: number;
}
