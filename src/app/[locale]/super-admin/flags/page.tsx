import { PlatformGate } from "@/presentation/platform/platform-gate";
import { PlatformFlags } from "@/presentation/platform/saas";

export default function Page() {
  return (
    <PlatformGate section="flags">
      <PlatformFlags />
    </PlatformGate>
  );
}
