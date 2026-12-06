import { PlatformPaymentSwitches } from "@/presentation/platform/finance";
import { PlatformGate } from "@/presentation/platform/platform-gate";

export default function Page() {
  return (
    <PlatformGate section="paymentSwitches">
      <PlatformPaymentSwitches />
    </PlatformGate>
  );
}
