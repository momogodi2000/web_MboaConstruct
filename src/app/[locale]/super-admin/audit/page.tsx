import { AuditLog } from "@/presentation/admin/audit-log";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="audit">
      <AuditLog />
    </PlatformGate>
  );
}
