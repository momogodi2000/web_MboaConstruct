"use client";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link, useRouter } from "@/presentation/i18n/navigation";

export function UserMenu({ name, email, showAdmin, orgId, showSuperAdmin }: { name: string; email: string; showAdmin: boolean; orgId?: string; showSuperAdmin: boolean }) {
  const t = useTranslations("shell");
  const c = useContainer();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);
  const logout = async () => {
    // Navigate away even if the BFF call fails: the cookies expire on their own.
    await c.auth.logout().catch(() => undefined);
    qc.clear();
    router.replace("/login");
  };
  return (
    <div className="ce-menu" ref={ref}>
      <button type="button" className="ce-button ce-button--secondary ce-button--small" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        {name}
      </button>
      {open && (
        <div id={id} className="ce-menu__panel">
          <p className="ce-small ce-muted" style={{ margin: "4px 8px 8px" }}>{email}</p>
          <ul className="ce-list" style={{ padding: "0 8px" }}>
            <li><Link href="/account">{t("account")}</Link></li>
            {showAdmin && orgId && <li><Link href={`/admin/${orgId}`}>{t("admin")}</Link></li>}
            {showSuperAdmin && <li><Link href="/super-admin">{t("superAdmin")}</Link></li>}
            <li>
              <button type="button" className="ce-button ce-button--ghost ce-button--small" style={{ paddingLeft: 0 }} onClick={logout}>
                {t("logout")}
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
