export type NotificationPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export interface AppNotification {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly message: string;
  readonly isRead: boolean;
  readonly priority: NotificationPriority;
  readonly actionUrl: string;
  readonly createdAt: string;
  readonly organizationId: string | null;
}

/** Only relative in-app links are followed; anything else is shown as text (no open redirect). */
export const safeActionPath = (url: string): string | null =>
  url.startsWith("/") && !url.startsWith("//") && !url.includes("\\") ? url : null;
