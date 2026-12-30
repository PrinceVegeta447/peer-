import enum


class LearningMode(str, enum.Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    BOTH = "both"


class LearningStyle(str, enum.Enum):
    VISUAL = "visual"
    HANDS_ON = "hands_on"
    DISCUSSION = "discussion"
    STRUCTURED = "structured"
    MIXED = "mixed"


class SkillType(str, enum.Enum):
    TEACH = "teach"
    LEARN = "learn"


class ProficiencyLevel(str, enum.Enum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class TimeSlot(str, enum.Enum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    EVENING = "evening"
    NIGHT = "night"


class RequestStatus(str, enum.Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class SessionStatus(str, enum.Enum):
    SCHEDULED = "scheduled"
    ONGOING = "ongoing"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class SessionParticipantRole(str, enum.Enum):
    HOST = "host"
    PARTICIPANT = "participant"


class NotificationType(str, enum.Enum):
    CONNECTION_REQUEST = "connection_request"
    CONNECTION_ACCEPTED = "connection_accepted"
    NEW_MESSAGE = "new_message"
    SESSION_INVITATION = "session_invitation"
    SESSION_REQUEST = "session_request"
    SESSION_REQUEST_ACCEPTED = "session_request_accepted"
    SESSION_REMINDER = "session_reminder"
    SESSION_COMPLETED = "session_completed"
    REVIEW_RECEIVED = "review_received"
    ACHIEVEMENT_UNLOCKED = "achievement_unlocked"


class XPReason(str, enum.Enum):
    SESSION_COMPLETED = "session_completed"
    SESSION_HOSTED = "session_hosted"
    POSITIVE_REVIEW = "positive_review"
    PROFILE_COMPLETED = "profile_completed"
    ACHIEVEMENT_BONUS = "achievement_bonus"
