import { PortalPayments } from "@/presentation/portal/finance";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M6-09"]}>
      <PortalPayments />
    </FeatureGate>
  );
}
