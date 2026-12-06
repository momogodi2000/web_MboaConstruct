import { type AccountRepository, type RegistrationGateway, type SessionGateway } from "@/domain/identity/ports";
import { type NotificationPreferences, type ProfileUpdate, type Registration } from "@/domain/identity/types";
import { DomainError, type FieldError } from "@/domain/shared/errors";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function invalid(errors: FieldError[]): never {
  throw new DomainError({ kind: "validation", status: 400, code: "VALIDATION_ERROR", message: errors[0]?.message ?? "Invalid input.", fieldErrors: errors });
}

/** Client-side checks only catch obvious mistakes; the backend password policy is authoritative. */
export function validateRegistration(data: Registration & { passwordConfirm: string; acceptTerms: boolean }): void {
  const errors: FieldError[] = [];
  if (!EMAIL.test(data.email.trim())) errors.push({ field: "email", code: "INVALID_EMAIL", message: "invalid_email" });
  if (!data.password) errors.push({ field: "password", code: "REQUIRED", message: "required" });
  if (data.password !== data.passwordConfirm) errors.push({ field: "passwordConfirm", code: "MISMATCH", message: "password_mismatch" });
  if (!data.acceptTerms) errors.push({ field: "acceptTerms", code: "REQUIRED", message: "accept_terms" });
  if (errors.length) invalid(errors);
}

export function authUseCases(session: SessionGateway, registration: RegistrationGateway) {
  return {
    login: (email: string, password: string) => session.login(email, password),
    verifyMfa: (challenge: string, code: string) => session.verifyMfa(challenge, code),
    resendMfa: (challenge: string) => session.resendMfa(challenge),
    logout: () => session.logout(),
    async register(data: Registration & { passwordConfirm: string; acceptTerms: boolean }) {
      validateRegistration(data);
      const { passwordConfirm: _pc, acceptTerms: _at, ...payload } = data;
      return registration.register({ ...payload, email: payload.email.trim().toLowerCase() });
    },
    verifyEmail: (token: string) => registration.verifyEmail(token),
    resendVerification: (email: string) => registration.resendVerification(email.trim().toLowerCase()),
    requestPasswordReset: (email: string) => registration.requestPasswordReset(email.trim().toLowerCase()),
    async confirmPasswordReset(token: string, password: string, confirm: string) {
      if (password !== confirm) invalid([{ field: "passwordConfirm", code: "MISMATCH", message: "password_mismatch" }]);
      return registration.confirmPasswordReset(token, password);
    },
  };
}

export function accountUseCases(repo: AccountRepository) {
  return {
    me: () => repo.me(),
    updateProfile(update: ProfileUpdate) {
      const clean: ProfileUpdate = {
        ...update,
        firstName: update.firstName?.trim(),
        lastName: update.lastName?.trim(),
      };
      return repo.updateProfile(clean);
    },
    sessions: () => repo.sessions(),
    revokeSession: (id: string) => repo.revokeSession(id),
    logoutAll: () => repo.logoutAll(),
    mfaStatus: () => repo.mfaStatus(),
    startTotp: () => repo.startTotp(),
    confirmTotp: (code: string) => repo.confirmTotp(code.replace(/\s+/g, "")),
    startEmailMfa: () => repo.startEmailMfa(),
    confirmEmailMfa: (code: string) => repo.confirmEmailMfa(code.replace(/\s+/g, "")),
    disableMfa: (input: { code?: string; password?: string }) => {
      if (!input.code && !input.password) invalid([{ field: "code", code: "REQUIRED", message: "required" }]);
      return repo.disableMfa(input);
    },
    activity: (page: number) => repo.activity({ page, pageSize: 20 }),
    legalAcceptances: () => repo.legalAcceptances(),
    invitations: () => repo.invitations(),
    acceptInvitation: (id: string) => repo.acceptInvitation(id),
    declineInvitation: (id: string) => repo.declineInvitation(id),
    requestDataExport: () => repo.requestDataExport(),
    deletionRequest: () => repo.deletionRequest(),
    requestDeletion: (reason: string) => repo.requestDeletion(reason.trim()),
    cancelDeletion: () => repo.cancelDeletion(),
    notificationPreferences: () => repo.notificationPreferences(),
    updateNotificationPreferences(update: Partial<NotificationPreferences>) {
      if ((update.smsEnabled || update.whatsappEnabled) && update.phoneE164 !== undefined && !/^\+\d{8,15}$/.test(update.phoneE164)) {
        invalid([{ field: "phoneE164", code: "INVALID_PHONE", message: "invalid_phone" }]);
      }
      return repo.updateNotificationPreferences(update);
    },
  };
}

export type AuthUseCases = ReturnType<typeof authUseCases>;
export type AccountUseCases = ReturnType<typeof accountUseCases>;
