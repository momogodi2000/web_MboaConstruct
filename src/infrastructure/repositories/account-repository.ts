import { type AccountRepository } from "@/domain/identity/ports";
import {
  type AccountInvitation,
  type ActivityEntry,
  type DeletionRequest,
  type LegalAcceptance,
  type LoginSession,
  type MfaStatus,
  type NotificationPreferences,
  type ProfileUpdate,
  type TotpSetup,
  type User,
} from "@/domain/identity/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { isDomainError } from "@/domain/shared/errors";
import { type ApiClient, call } from "../api/client";
import { type components } from "../api/schema.generated";
import { str, toPage, toUser } from "./mappers";

type S = components["schemas"];

const toDeletion = (d: S["DeletionRequest"]): DeletionRequest => ({
  id: d.id,
  status: d.status,
  reason: d.reason,
  requestedAt: d.requested_at,
  resolvedAt: d.resolved_at ?? null,
  resolutionNote: d.resolution_note,
});

const toPrefs = (p: S["NotificationPreference"]): NotificationPreferences => ({
  emailProjectUpdates: p.email_project_updates ?? true,
  emailTaskAssigned: p.email_task_assigned ?? true,
  emailReportSubmitted: p.email_report_submitted ?? true,
  emailInvoiceUpdates: p.email_invoice_updates ?? true,
  emailMentions: p.email_mentions ?? true,
  emailDigestFrequency: p.email_digest_frequency ?? "none",
  browserPushEnabled: p.browser_push_enabled ?? false,
  whatsappEnabled: p.whatsapp_enabled ?? false,
  smsEnabled: p.sms_enabled ?? false,
  phoneE164: p.phone_e164 ?? "",
});

export class HttpAccountRepository implements AccountRepository {
  constructor(private readonly api: ApiClient) {}

  async me(): Promise<User> {
    return toUser(await call(this.api.GET("/api/v1/auth/me/")));
  }

  async updateProfile(update: ProfileUpdate): Promise<User> {
    const body = {
      first_name: update.firstName,
      last_name: update.lastName,
      preferred_language: update.preferredLanguage,
      timezone: update.timezone,
    };
    return toUser(await call(this.api.PATCH("/api/v1/auth/me/", { body })));
  }

  async sessions(): Promise<LoginSession[]> {
    const rows = await call(this.api.GET("/api/v1/auth/sessions/"));
    return rows.map((s) => ({
      id: s.id,
      deviceLabel: s.device_label,
      ipAddress: s.ip_address ?? null,
      createdAt: s.created_at,
      lastSeenAt: s.last_seen_at,
      isActive: s.is_active,
    }));
  }

  async revokeSession(id: string): Promise<void> {
    await call(this.api.DELETE("/api/v1/auth/sessions/{session_id}/", { params: { path: { session_id: id } } }));
  }

  async logoutAll(): Promise<void> {
    await call(this.api.POST("/api/v1/auth/logout-all/"));
  }

  async mfaStatus(): Promise<MfaStatus> {
    const s = await call(this.api.GET("/api/v1/auth/mfa/"));
    return { enabled: s.enabled, method: s.method, recoveryCodesRemaining: s.recovery_codes_remaining };
  }

  async startTotp(): Promise<TotpSetup> {
    const s = await call(this.api.POST("/api/v1/auth/mfa/totp/setup/"));
    return { secret: s.secret, otpauthUri: s.otpauth_uri };
  }

  async confirmTotp(code: string): Promise<string[]> {
    return (await call(this.api.POST("/api/v1/auth/mfa/totp/confirm/", { body: { code } }))).recovery_codes;
  }

  async startEmailMfa(): Promise<{ sentTo: string }> {
    const s = await call(this.api.POST("/api/v1/auth/mfa/email/setup/"));
    return { sentTo: s.sent_to };
  }

  async confirmEmailMfa(code: string): Promise<string[]> {
    return (await call(this.api.POST("/api/v1/auth/mfa/email/confirm/", { body: { code } }))).recovery_codes;
  }

  async disableMfa(input: { code?: string; password?: string }): Promise<void> {
    await call(this.api.POST("/api/v1/auth/mfa/disable/", { body: { code: input.code ?? "", password: input.password ?? "" } }));
  }

  async activity(query: PageQuery): Promise<Page<ActivityEntry>> {
    const raw = await call(
      this.api.GET("/api/v1/account/activity/", { params: { query: { page: query.page, page_size: query.pageSize } } }),
    );
    return toPage(raw, (a) => ({
      id: a.id,
      action: a.action,
      objectType: a.object_type ?? "",
      organizationId: a.organization ?? null,
      createdAt: a.created_at,
    }));
  }

  async legalAcceptances(): Promise<LegalAcceptance[]> {
    const rows = await call(this.api.GET("/api/v1/account/legal-acceptances/"));
    return rows.map((a) => ({
      id: a.id,
      version: a.version,
      language: a.accepted_language ?? "",
      surface: a.surface ?? "",
      acceptedAt: a.accepted_at,
    }));
  }

  async invitations(): Promise<AccountInvitation[]> {
    const rows = await call(this.api.GET("/api/v1/account/invitations/"));
    return rows.map((i) => ({
      id: i.id,
      organizationName: i.organization_name,
      roleName: i.role_name,
      roleKey: i.role_key,
      expiresAt: i.expires_at,
      createdAt: i.created_at,
    }));
  }

  async acceptInvitation(id: string): Promise<void> {
    await call(this.api.POST("/api/v1/account/invitations/{id}/accept/", { params: { path: { id } } }));
  }

  async declineInvitation(id: string): Promise<void> {
    await call(this.api.POST("/api/v1/account/invitations/{id}/decline/", { params: { path: { id } } }));
  }

  async requestDataExport(): Promise<void> {
    await call(this.api.POST("/api/v1/account/data-export/"));
  }

  async deletionRequest(): Promise<DeletionRequest | null> {
    try {
      const d = await call(this.api.GET("/api/v1/account/deletion-request/"));
      return d && str(d.id) ? toDeletion(d) : null;
    } catch (e) {
      if (isDomainError(e) && e.kind === "not_found") return null;
      throw e;
    }
  }

  async requestDeletion(reason: string): Promise<DeletionRequest> {
    return toDeletion(await call(this.api.POST("/api/v1/account/deletion-request/", { body: { reason } })));
  }

  async cancelDeletion(): Promise<DeletionRequest> {
    return toDeletion(await call(this.api.DELETE("/api/v1/account/deletion-request/")));
  }

  async notificationPreferences(): Promise<NotificationPreferences> {
    return toPrefs(await call(this.api.GET("/api/v1/notifications/preferences/")));
  }

  async updateNotificationPreferences(update: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
    const body = {
      email_project_updates: update.emailProjectUpdates,
      email_task_assigned: update.emailTaskAssigned,
      email_report_submitted: update.emailReportSubmitted,
      email_invoice_updates: update.emailInvoiceUpdates,
      email_mentions: update.emailMentions,
      email_digest_frequency: update.emailDigestFrequency,
      browser_push_enabled: update.browserPushEnabled,
      whatsapp_enabled: update.whatsappEnabled,
      sms_enabled: update.smsEnabled,
      phone_e164: update.phoneE164,
    };
    return toPrefs(await call(this.api.PATCH("/api/v1/notifications/preferences/", { body })));
  }
}
