import { PlatformGate } from "@/presentation/platform/platform-gate";
import { PlatformMetrics } from "@/presentation/platform/saas";

export default function Page() {
  return (
    <PlatformGate section="metrics">
      <PlatformMetrics />
    </PlatformGate>
  );
}
