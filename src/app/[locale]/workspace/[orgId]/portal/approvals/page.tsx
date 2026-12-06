import { PortalApprovals } from "@/presentation/portal/finance";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M5-07", "M6-03", "M6-02"]}>
      <PortalApprovals />
    </FeatureGate>
  );
}
