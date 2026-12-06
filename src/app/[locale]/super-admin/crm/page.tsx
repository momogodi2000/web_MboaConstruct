import { PlatformGate } from "@/presentation/platform/platform-gate";
import { PlatformCrm } from "@/presentation/platform/saas";

export default function Page() {
  return (
    <PlatformGate section="crm">
      <PlatformCrm />
    </PlatformGate>
  );
}
