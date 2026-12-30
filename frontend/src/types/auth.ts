export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string | null;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
  request_id?: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  email_verified: boolean;
  onboarding_completed: boolean;
  profile_exists: boolean;
}

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  environment: string;
  database: "connected" | "unconfigured" | "unreachable" | string;
  auth_verification_configured: boolean;
}
