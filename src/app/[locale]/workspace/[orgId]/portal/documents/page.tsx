import { PortalDocuments } from "@/presentation/portal/documents";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M5-01"]}>
      <PortalDocuments />
    </FeatureGate>
  );
}
