import { PlatformProformas } from "@/presentation/platform/finance";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="proformas">
      <PlatformProformas />
    </PlatformGate>
  );
}
