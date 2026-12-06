import { type Page, type PageQuery } from "../shared/page";
import {
  type AccountInvitation,
  type ActivityEntry,
  type DeletionRequest,
  type LegalAcceptance,
  type LoginOutcome,
  type LoginSession,
  type MfaStatus,
  type NotificationPreferences,
  type ProfileUpdate,
  type Registration,
  type TotpSetup,
  type User,
} from "./types";

/** Browser-side session: talks to the BFF, which keeps tokens in httpOnly cookies. */
export interface SessionGateway {
  login(email: string, password: string): Promise<LoginOutcome>;
  verifyMfa(challenge: string, code: string): Promise<LoginOutcome>;
  resendMfa(challenge: string): Promise<void>;
  logout(): Promise<void>;
}

/** Public authentication flows that do not create a session. */
export interface RegistrationGateway {
  register(data: Registration): Promise<User>;
  verifyEmail(token: string): Promise<User>;
  resendVerification(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  confirmPasswordReset(token: string, newPassword: string): Promise<void>;
}

export interface AccountRepository {
  me(): Promise<User>;
  updateProfile(update: ProfileUpdate): Promise<User>;
  sessions(): Promise<LoginSession[]>;
  revokeSession(id: string): Promise<void>;
  logoutAll(): Promise<void>;
  mfaStatus(): Promise<MfaStatus>;
  startTotp(): Promise<TotpSetup>;
  confirmTotp(code: string): Promise<string[]>;
  startEmailMfa(): Promise<{ sentTo: string }>;
  confirmEmailMfa(code: string): Promise<string[]>;
  disableMfa(input: { code?: string; password?: string }): Promise<void>;
  activity(query: PageQuery): Promise<Page<ActivityEntry>>;
  legalAcceptances(): Promise<LegalAcceptance[]>;
  invitations(): Promise<AccountInvitation[]>;
  acceptInvitation(id: string): Promise<void>;
  declineInvitation(id: string): Promise<void>;
  requestDataExport(): Promise<void>;
  deletionRequest(): Promise<DeletionRequest | null>;
  requestDeletion(reason: string): Promise<DeletionRequest>;
  cancelDeletion(): Promise<DeletionRequest>;
  notificationPreferences(): Promise<NotificationPreferences>;
  updateNotificationPreferences(update: Partial<NotificationPreferences>): Promise<NotificationPreferences>;
}
