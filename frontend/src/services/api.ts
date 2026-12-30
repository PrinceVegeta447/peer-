import { supabase } from "@/lib/supabase";
import type { ApiEnvelope, ApiErrorPayload, AuthUser, HealthStatus } from "@/types/auth";
import type {
  ProfileUpdatePayload,
  PublicPortfolio,
  Skill,
  StudentProfile,
  UserSkillsUpdatePayload,
} from "@/types/profile";
import type {
  ConnectionItem,
  ConnectionRequestItem,
  ConnectionRequestsList,
  DiscoveryQueryParams,
  MatchMode,
  MatchStudent,
  PaginatedMatches,
} from "@/types/matching";
import type { LearningSessionItem, SessionCreatePayload, SessionRoomInfo } from "@/types/session";
import type {
  ConversationItem,
  MessageItem,
  NotificationItem,
  NotificationList,
} from "@/types/messaging";
import type {
  DashboardAnalytics,
  LeaderboardEntry,
  ReviewItem,
  UserReviews,
} from "@/types/gamification";
import type {
  CircleDetail,
  CirclePost,
  CircleSummary,
  EndorsementItem,
  SkillEndorsementCount,
} from "@/types/v3";
import type {
  CodeRunResult,
  InterviewRecommendation,
  InterviewScorecard,
  RunnableLanguage,
  SessionSnapshotItem,
  SnapshotKind,
  TeachingCertificate,
} from "@/types/v4";

const API_BASE_URL = (
  (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:8000/api/v1"
).replace(/\/$/, "");

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, "");

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: ApiErrorPayload["error"]["details"];

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: ApiErrorPayload["error"]["details"]
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  { requireAuth = true }: { requireAuth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (requireAuth) {
    const token = await getAccessToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch {
    throw new ApiClientError(
      "Unable to reach the PeerLoop API server. Confirm the backend is running.",
      0,
      "NETWORK_ERROR"
    );
  }

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const err = (payload as ApiErrorPayload | null)?.error;
    const retryAfter = response.headers.get("Retry-After");
    const defaultMsg =
      response.status === 429
        ? `Too many requests. Please wait ${retryAfter || "a few"} seconds and try again.`
        : response.status >= 500
          ? "The server ran into a temporary issue. Please try again in a moment."
          : `Request failed with status ${response.status}`;
    throw new ApiClientError(
      err?.message || defaultMsg,
      response.status,
      err?.code || `HTTP_${response.status}`,
      err?.details
    );
  }

  return (payload as ApiEnvelope<T>).data;
}

export const api = {
  health: () => request<HealthStatus>(`${API_ORIGIN}/health`, { method: "GET" }, { requireAuth: false }),
  me: () => request<AuthUser>(`${API_BASE_URL}/auth/me`, { method: "GET" }),

  // Profiles
  getMyProfile: () => request<StudentProfile>(`${API_BASE_URL}/profiles/me`, { method: "GET" }),
  updateMyProfile: (payload: ProfileUpdatePayload) =>
    request<StudentProfile>(`${API_BASE_URL}/profiles/me`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getPublicProfile: (userId: string) =>
    request<Omit<StudentProfile, "email" | "timezone" | "onboarding_completed" | "total_learning_minutes" | "updated_at">>(
      `${API_BASE_URL}/profiles/${encodeURIComponent(userId)}`,
      { method: "GET" }
    ),
  getPublicPortfolio: (userId: string) =>
    request<PublicPortfolio>(
      `${API_BASE_URL}/profiles/${encodeURIComponent(userId)}/portfolio`,
      { method: "GET" },
      { requireAuth: false }
    ),

  // Skills
  listSkills: (params?: { q?: string; category?: string }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.category) search.set("category", params.category);
    const qs = search.toString();
    return request<Skill[]>(`${API_BASE_URL}/skills${qs ? `?${qs}` : ""}`, { method: "GET" });
  },
  suggestSkill: (payload: { name: string; category: string }) =>
    request<Skill>(`${API_BASE_URL}/skills/suggest`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMySkills: (payload: UserSkillsUpdatePayload) =>
    request<StudentProfile>(`${API_BASE_URL}/skills/me`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Matching & Discovery
  getMatches: (params: DiscoveryQueryParams = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        search.set(k, String(v));
      }
    });
    const qs = search.toString();
    return request<PaginatedMatches>(`${API_BASE_URL}/matches${qs ? `?${qs}` : ""}`, {
      method: "GET",
    });
  },
  getMatchDetail: (userId: string, mode: MatchMode = "skill_exchange") =>
    request<MatchStudent>(
      `${API_BASE_URL}/matches/${encodeURIComponent(userId)}?mode=${encodeURIComponent(mode)}`,
      { method: "GET" }
    ),
  searchUsers: (params: DiscoveryQueryParams = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") {
        search.set(k, String(v));
      }
    });
    const qs = search.toString();
    return request<PaginatedMatches>(`${API_BASE_URL}/users/search${qs ? `?${qs}` : ""}`, {
      method: "GET",
    });
  },

  // Connections
  sendConnectionRequest: (recipient_id: string, message?: string) =>
    request<ConnectionRequestItem>(`${API_BASE_URL}/connections/request`, {
      method: "POST",
      body: JSON.stringify({ recipient_id, message }),
    }),
  getConnectionRequests: () =>
    request<ConnectionRequestsList>(`${API_BASE_URL}/connections/requests`, {
      method: "GET",
    }),
  actOnConnectionRequest: (requestId: string, action: "accept" | "reject" | "cancel") =>
    request<ConnectionRequestItem>(
      `${API_BASE_URL}/connections/requests/${encodeURIComponent(requestId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ action }),
      }
    ),
  getConnections: () =>
    request<ConnectionItem[]>(`${API_BASE_URL}/connections`, { method: "GET" }),
  removeConnection: (connectionId: string) =>
    request<{ deleted: boolean }>(
      `${API_BASE_URL}/connections/${encodeURIComponent(connectionId)}`,
      { method: "DELETE" }
    ),

  // Sessions
  createSession: (payload: SessionCreatePayload) =>
    request<LearningSessionItem>(`${API_BASE_URL}/sessions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listSessions: (scope: "upcoming" | "past" | "mine" | "discover" = "upcoming") =>
    request<LearningSessionItem[]>(`${API_BASE_URL}/sessions?scope=${encodeURIComponent(scope)}`, {
      method: "GET",
    }),
  getSession: (sessionId: string) =>
    request<LearningSessionItem>(`${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}`, {
      method: "GET",
    }),
  updateSession: (
    sessionId: string,
    payload: Partial<Omit<SessionCreatePayload, "skill_id" | "invite_user_ids">>
  ) =>
    request<LearningSessionItem>(`${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getSessionRoom: (sessionId: string) =>
    request<SessionRoomInfo>(`${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/room`, {
      method: "GET",
    }),
  inviteMembersToSession: (
    sessionId: string,
    userIds: string[],
    autoExpandCapacity = true
  ) =>
    request<{ added_count: number; already_joined_count: number; session: LearningSessionItem }>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/invite`,
      {
        method: "POST",
        body: JSON.stringify({ user_ids: userIds, auto_expand_capacity: autoExpandCapacity }),
      }
    ),
  requestJoinSession: (sessionId: string, message?: string) =>
    request<LearningSessionItem>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/join`,
      {
        method: "POST",
        body: JSON.stringify({ message }),
      }
    ),
  respondSessionRequest: (sessionId: string, requestId: string, action: "accept" | "reject") =>
    request<LearningSessionItem>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/requests/${encodeURIComponent(requestId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ action }),
      }
    ),
  completeSession: (sessionId: string) =>
    request<LearningSessionItem>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/complete`,
      { method: "POST" }
    ),
  cancelSession: (sessionId: string) =>
    request<LearningSessionItem>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/cancel`,
      { method: "POST" }
    ),

  // Messaging
  listConversations: () =>
    request<ConversationItem[]>(`${API_BASE_URL}/conversations`, { method: "GET" }),
  openConversationWithPeer: (peerId: string) =>
    request<ConversationItem>(
      `${API_BASE_URL}/conversations/with/${encodeURIComponent(peerId)}`,
      { method: "POST" }
    ),
  listMessages: (conversationId: string) =>
    request<MessageItem[]>(
      `${API_BASE_URL}/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: "GET" }
    ),
  sendMessage: (conversationId: string, body: string) =>
    request<MessageItem>(
      `${API_BASE_URL}/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify({ body }),
      }
    ),

  // Notifications
  listNotifications: (limit = 50) =>
    request<NotificationList>(`${API_BASE_URL}/notifications?limit=${limit}`, { method: "GET" }),
  markNotificationRead: (notificationId: string) =>
    request<NotificationItem>(
      `${API_BASE_URL}/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: "PATCH" }
    ),
  markAllNotificationsRead: () =>
    request<{ updated_count: number }>(`${API_BASE_URL}/notifications/read-all`, {
      method: "POST",
    }),

  // Reviews, Leaderboard & Analytics
  submitReview: (payload: {
    session_id: string;
    reviewee_id: string;
    rating: number;
    comment?: string;
  }) =>
    request<ReviewItem>(`${API_BASE_URL}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getUserReviews: (userId: string) =>
    request<UserReviews>(`${API_BASE_URL}/reviews/${encodeURIComponent(userId)}`, {
      method: "GET",
    }),
  getLeaderboard: (limit = 25) =>
    request<LeaderboardEntry[]>(`${API_BASE_URL}/leaderboard?limit=${limit}`, {
      method: "GET",
    }),
  getDashboardAnalytics: () =>
    request<DashboardAnalytics>(`${API_BASE_URL}/analytics/dashboard`, {
      method: "GET",
    }),

  // v3: Verified Peer Skill Endorsements
  endorseSkill: (payload: { endorsed_user_id: string; skill_id: string; session_id: string }) =>
    request<EndorsementItem>(`${API_BASE_URL}/endorsements`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getUserEndorsements: (userId: string) =>
    request<SkillEndorsementCount[]>(
      `${API_BASE_URL}/endorsements/users/${encodeURIComponent(userId)}`,
      { method: "GET" },
      { requireAuth: false }
    ),

  // v3: Study Circles
  listCircles: (params?: { q?: string; scope?: "all" | "mine" }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set("q", params.q);
    if (params?.scope) search.set("scope", params.scope);
    const qs = search.toString();
    return request<CircleSummary[]>(`${API_BASE_URL}/circles${qs ? `?${qs}` : ""}`, {
      method: "GET",
    });
  },
  createCircle: (payload: {
    name: string;
    topic: string;
    description?: string;
    is_public: boolean;
  }) =>
    request<CircleDetail>(`${API_BASE_URL}/circles`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCircleDetail: (circleId: string) =>
    request<CircleDetail>(`${API_BASE_URL}/circles/${encodeURIComponent(circleId)}`, {
      method: "GET",
    }),
  joinCircle: (circleId: string) =>
    request<CircleDetail>(`${API_BASE_URL}/circles/${encodeURIComponent(circleId)}/join`, {
      method: "POST",
    }),
  leaveCircle: (circleId: string) =>
    request<{ left: boolean }>(`${API_BASE_URL}/circles/${encodeURIComponent(circleId)}/leave`, {
      method: "POST",
    }),
  createCirclePost: (circleId: string, payload: { body: string; session_id?: string }) =>
    request<CirclePost>(`${API_BASE_URL}/circles/${encodeURIComponent(circleId)}/posts`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteCirclePost: (circleId: string, postId: string) =>
    request<{ deleted: boolean }>(
      `${API_BASE_URL}/circles/${encodeURIComponent(circleId)}/posts/${encodeURIComponent(postId)}`,
      { method: "DELETE" }
    ),
  deleteCircle: (circleId: string) =>
    request<{ deleted: boolean }>(`${API_BASE_URL}/circles/${encodeURIComponent(circleId)}`, {
      method: "DELETE",
    }),

  // v4: Cloud-Saved Session Snapshots
  getSessionSnapshots: (sessionId: string) =>
    request<SessionSnapshotItem[]>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/snapshots`,
      { method: "GET" }
    ),
  saveSessionSnapshot: (sessionId: string, kind: SnapshotKind, payload_json: string) =>
    request<SessionSnapshotItem>(
      `${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}/snapshots/${kind}`,
      {
        method: "PUT",
        body: JSON.stringify({ payload_json }),
      }
    ),

  // v4: Sandboxed Code Execution
  runCode: (payload: { language: RunnableLanguage; code: string; stdin: string }) =>
    request<CodeRunResult>(`${API_BASE_URL}/code/run`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // v4: Mock Interview Scorecards
  createScorecard: (payload: {
    session_id: string;
    candidate_id: string;
    role_track: string;
    problem_title: string;
    communication: number;
    problem_solving: number;
    code_quality: number;
    technical_depth: number;
    strengths?: string;
    improvements?: string;
    recommendation: InterviewRecommendation;
  }) =>
    request<InterviewScorecard>(`${API_BASE_URL}/interviews/scorecards`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSessionScorecards: (sessionId: string) =>
    request<InterviewScorecard[]>(
      `${API_BASE_URL}/interviews/sessions/${encodeURIComponent(sessionId)}/scorecards`,
      { method: "GET" }
    ),
  getMyScorecards: () =>
    request<InterviewScorecard[]>(`${API_BASE_URL}/interviews/me`, { method: "GET" }),

  // v4: Reliability Score & Verified Teaching Certificate
  getTeachingCertificate: (userId: string) =>
    request<TeachingCertificate>(
      `${API_BASE_URL}/profiles/${encodeURIComponent(userId)}/certificate`,
      { method: "GET" },
      { requireAuth: false }
    ),
};
