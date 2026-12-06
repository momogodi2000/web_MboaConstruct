import { type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import { AlertIcon, CheckIcon, InfoIcon } from "./icons";

type ButtonVariant = "primary" | "secondary" | "ghost" | "accent" | "danger";

export function Button({
  variant = "primary",
  size,
  className,
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "small"; busy?: boolean }) {
  const cls = ["ce-button", variant !== "primary" && `ce-button--${variant}`, size && `ce-button--${size}`, className].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} aria-busy={busy || undefined} disabled={rest.disabled || busy} {...rest}>
      {children}
    </button>
  );
}

export function Card({ title, actions, children, className, headingLevel = 2, ...rest }: HTMLAttributes<HTMLElement> & { title?: ReactNode; actions?: ReactNode; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className={["ce-card", className].filter(Boolean).join(" ")} {...rest}>
      {(title || actions) && (
        <div className="ce-row ce-row--between ce-card__title">
          {title && <H style={{ margin: 0 }}>{title}</H>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

/** Status is never conveyed by colour alone: the label is always text. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={["ce-badge", tone !== "neutral" && `ce-badge--${tone}`].filter(Boolean).join(" ")}>{children}</span>;
}

export function Alert({
  tone = "info",
  title,
  children,
  role,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  title?: ReactNode;
  children?: ReactNode;
  role?: "alert" | "status";
}) {
  const Icon = tone === "success" ? CheckIcon : tone === "info" ? InfoIcon : AlertIcon;
  return (
    <div className={`ce-alert ce-alert--${tone}`} role={role}>
      <div className="ce-row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
        <Icon style={{ flexShrink: 0, marginTop: 3 }} />
        <div>
          {title && <div className="ce-alert__title">{title}</div>}
          {children}
        </div>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ce-page-header">
      <div>
        <h1>{title}</h1>
        {description && <p className="ce-muted">{description}</p>}
      </div>
      {actions && <div className="ce-row">{actions}</div>}
    </div>
  );
}

export function Skeleton({ lines = 3, label }: { lines?: number; label: string }) {
  return (
    <div role="status" aria-live="polite" className="ce-stack" style={{ gap: 8 }}>
      <span className="ce-sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="ce-skeleton" style={{ width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="ce-empty">
      <p style={{ fontWeight: 600, color: "var(--ce-text)" }}>{title}</p>
      {children}
    </div>
  );
}

export function ProgressBar({ value, label, tone = "info" }: { value: number; label: string; tone?: "info" | "warning" | "danger" }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="ce-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
      <div className={["ce-progress__bar", tone !== "info" && `ce-progress__bar--${tone}`].filter(Boolean).join(" ")} style={{ width: `${v}%` }} />
    </div>
  );
}

export function KpiCard({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="ce-card ce-card--plain">
      <div className="ce-label">{label}</div>
      <div className="ce-kpi">{value}</div>
      {hint && <div className="ce-muted ce-small">{hint}</div>}
    </div>
  );
}

export function DefinitionList({ items }: { items: readonly (readonly [ReactNode, ReactNode])[] }) {
  return (
    <dl style={{ display: "grid", gridTemplateColumns: "minmax(140px, max-content) 1fr", gap: "6px 16px", margin: 0 }}>
      {items.map(([k, v], i) => (
        <div key={i} style={{ display: "contents" }}>
          <dt className="ce-muted ce-small">{k}</dt>
          <dd style={{ margin: 0 }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
