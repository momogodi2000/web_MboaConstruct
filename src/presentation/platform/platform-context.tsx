"use client";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { canSeeSection, normalizeSubRole, type PlatformSection, platformSections } from "@/domain/platform/capabilities";
import { type PlatformSubRole } from "@/domain/platform/types";

interface PlatformValue {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly subRole: PlatformSubRole | null;
  readonly sections: readonly PlatformSection[];
  can(section: PlatformSection): boolean;
}

const Ctx = createContext<PlatformValue | null>(null);

export function PlatformProvider({ userId, name, email, platformRole, children }: { userId: string; name: string; email: string; platformRole: string | null; children: ReactNode }) {
  const value = useMemo<PlatformValue>(() => {
    const subRole = normalizeSubRole(platformRole);
    return { userId, name, email, subRole, sections: platformSections(subRole), can: (s) => canSeeSection(subRole, s) };
  }, [userId, name, email, platformRole]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlatform(): PlatformValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePlatform must be used inside PlatformProvider");
  return v;
}
