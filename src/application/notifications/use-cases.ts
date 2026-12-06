import { type NotificationRepository, type PushSubscriptionData } from "@/domain/notifications/ports";

export function notificationUseCases(repo: NotificationRepository) {
  return {
    list: (page: number, unreadOnly = false) => repo.list({ page, pageSize: 20, unreadOnly }),
    unreadCount: () => repo.unreadCount(),
    markRead: (id: string) => repo.markRead(id),
    markAllRead: () => repo.markAllRead(),
    webPushPublicKey: () => repo.webPushPublicKey(),
    subscribePush: (s: PushSubscriptionData) => repo.subscribePush(s),
    unsubscribePush: (endpoint: string) => repo.unsubscribePush(endpoint),
  };
}

export type NotificationUseCases = ReturnType<typeof notificationUseCases>;
