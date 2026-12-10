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

export type LinkedProfile = {
  id: number;
  username: string;
  display_name: string;
  avatar_url: string;
  initial: string;
  is_current: boolean;
  is_credential: boolean;
};

export type MePayload = {
  authenticated: boolean;
  user: AuthUser | null;
  onboarding_required?: boolean;
  onboarding_step?: string | null;
  onboarding_completed?: boolean;
  pending_signup?: boolean;
  linked_profiles?: LinkedProfile[];
  can_add_linked_profile?: boolean;
  linked_profile_max?: number;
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

export type ProfileAction =
  | { type: 'switch'; userId: number }
  | { type: 'create'; username: string; displayName: string }
  | { type: 'delete'; userId: number; confirmation: 'DELETE_PROFILE' }
  | { type: 'withdraw'; userId: number; confirmation: 'DELETE_ALL_PROFILES' };
export type ProfileTransitionResponse = TokenPairResponse |
  { ok: true; deleted: true; me: MePayload };
