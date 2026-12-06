import { PlatformDevices } from "@/presentation/platform/operations";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="devices">
      <PlatformDevices />
    </PlatformGate>
  );
}
