import { type NotificationRepository, type PushSubscriptionData } from "@/domain/notifications/ports";
import { type AppNotification } from "@/domain/notifications/types";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call, callLoose } from "../api/client";
import { num, strOrNull, toPage } from "./mappers";

export class HttpNotificationRepository implements NotificationRepository {
  constructor(
    private readonly api: ApiClient,
    private readonly fallbackVapidKey: string | null = null,
  ) {}

  async list(query: PageQuery & { unreadOnly?: boolean }): Promise<Page<AppNotification>> {
    const raw = await call(
      this.api.GET("/api/v1/notifications/", {
        params: { query: { page: query.page, page_size: query.pageSize, ordering: "-created_at" } },
      }),
    );
    const page = toPage(raw, (n) => ({
      id: n.id,
      type: n.notification_type,
      title: n.title,
      message: n.message,
      isRead: n.is_read ?? false,
      priority: n.priority ?? "NORMAL",
      actionUrl: n.action_url ?? "",
      createdAt: n.created_at,
      organizationId: n.organization ?? null,
    }));
    return query.unreadOnly ? { ...page, items: page.items.filter((n) => !n.isRead) } : page;
  }

  async unreadCount(): Promise<number> {
    return (await call(this.api.GET("/api/v1/notifications/unread-count/"))).count;
  }

  async markRead(id: string): Promise<void> {
    await call(this.api.POST("/api/v1/notifications/{id}/read/", { params: { path: { id } } }));
  }

  async markAllRead(): Promise<number> {
    const r = await call(this.api.POST("/api/v1/notifications/read-all/"));
    return num(r.marked_count ?? r.count);
  }

  /**
   * GET /notifications/web-push/ is untyped in the contract (gap G-04); the backend answers
   * {enabled, public_key, subscribed}. The server key wins; NEXT_PUBLIC_VAPID_PUBLIC_KEY is only a
   * fallback when the server enables push without publishing its key. Disabled means no push.
   */
  async webPushPublicKey(): Promise<string | null> {
    const raw = await callLoose(this.api.GET("/api/v1/notifications/web-push/"));
    return raw.enabled === true ? (strOrNull(raw.public_key) ?? this.fallbackVapidKey) : null;
  }

  async subscribePush(s: PushSubscriptionData): Promise<void> {
    await call(this.api.POST("/api/v1/notifications/web-push/subscriptions/", { body: { endpoint: s.endpoint, keys: { ...s.keys } } }));
  }

  async unsubscribePush(endpoint: string): Promise<void> {
    await call(this.api.DELETE("/api/v1/notifications/web-push/subscriptions/", { body: { endpoint } } as never));
  }
}
