import { InsightsCompliance } from "@/presentation/insights/compliance";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M13-02", "M13-06"]}>
      <InsightsCompliance />
    </FeatureGate>
  );
}
