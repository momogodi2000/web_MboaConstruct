"use client";
import { type ReactNode } from "react";
import { type PlatformSection } from "@/domain/platform/capabilities";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { usePlatform } from "./platform-context";

/** Sections outside the sub-role's least-privilege set show the permission screen. */
export function PlatformGate({ section, children }: { section: PlatformSection; children: ReactNode }) {
  const p = usePlatform();
  if (!p.subRole || !p.can(section)) return <DenialNotice reason="permission" />;
  return <>{children}</>;
}
