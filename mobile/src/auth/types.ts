export type AuthUser = {
  id: number;
  email: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  initial: string;
  department: string | null;
  is_operator_verified: boolean;
};

export type MePayload = {
  authenticated: boolean;
  user: AuthUser | null;
  onboarding_required?: boolean;
  onboarding_step?: string | null;
  onboarding_completed?: boolean;
  pending_signup?: boolean;
  linked_profiles?: unknown[];
  unread_notifications?: number;
  dm_unread_total?: number;
};

export type TokenPairResponse = {
  ok: true;
  token_type: 'Bearer';
  access_token: string;
  refresh_token: string;
  expires_in: number;
  refresh_expires_at: string;
  me: MePayload;
};

export type AuthErrorBody = {
  ok: false;
  error: string;
  message: string;
  pending_token?: string;
};

export type AuthStatus =
  | 'bootstrapping'
  | 'authenticated'
  | 'unauthenticated'
  | 'verification_required'
  | 'offline'
  | 'error';
