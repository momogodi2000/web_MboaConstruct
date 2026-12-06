import { type Page, type PageQuery } from "../shared/page";
import { type AppNotification } from "./types";

export interface PushSubscriptionData {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

export interface NotificationRepository {
  list(query: PageQuery & { unreadOnly?: boolean }): Promise<Page<AppNotification>>;
  unreadCount(): Promise<number>;
  markRead(id: string): Promise<void>;
  markAllRead(): Promise<number>;
  /** VAPID public key, or null when Web Push is not configured on the server (W8). */
  webPushPublicKey(): Promise<string | null>;
  subscribePush(subscription: PushSubscriptionData): Promise<void>;
  unsubscribePush(endpoint: string): Promise<void>;
}
