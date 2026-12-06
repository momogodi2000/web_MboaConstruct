import { PlatformOrganizations } from "@/presentation/platform/console";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="organizations">
      <PlatformOrganizations />
    </PlatformGate>
  );
}
