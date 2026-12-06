"use client";
import { useTranslations } from "next-intl";
import { BellIcon } from "@/presentation/design-system/icons";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";

/** Unread count polled every 60 s; read state is shared with the desktop through the API. */
export function NotificationBell({ href }: { href: string }) {
  const t = useTranslations("shell");
  const c = useContainer();
  const q = useApiQuery(["notifications", "unread"], () => c.notifications.unreadCount(), { refetchInterval: 60_000 });
  const count = q.data ?? 0;
  return (
    <Link href={href} className="ce-button ce-button--ghost ce-button--small" aria-label={t("notificationsCount", { count })}>
      <BellIcon />
      {count > 0 && <span className="ce-badge ce-badge--accent" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}
