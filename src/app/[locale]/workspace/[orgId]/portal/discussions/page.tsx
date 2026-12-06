import { PortalDiscussions } from "@/presentation/portal/discussions";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M7-02"]}>
      <PortalDiscussions />
    </FeatureGate>
  );
}
