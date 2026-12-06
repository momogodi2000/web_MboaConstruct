"use client";
import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

/** WAI-ARIA tabs with arrow-key navigation. */
export function Tabs({ label, tabs }: { label: string; tabs: readonly { id: string; label: ReactNode; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, index: number) => {
    const last = tabs.length - 1;
    const target: Record<string, number> = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index - 1 + tabs.length) % tabs.length, Home: 0, End: last };
    const next = target[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const t = tabs[next];
    if (t) {
      setActive(t.id);
      refs.current[next]?.focus();
    }
  };
  return (
    <div>
      <div role="tablist" aria-label={label} className="ce-tabs">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`${base}-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            className="ce-tab"
            onClick={() => setActive(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${base}-panel-${t.id}`} aria-labelledby={`${base}-tab-${t.id}`} hidden={active !== t.id} tabIndex={0}>
          {active === t.id && t.content}
        </div>
      ))}
    </div>
  );
}
