import { PlatformHealth } from "@/presentation/platform/console";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="health">
      <PlatformHealth />
    </PlatformGate>
  );
}
