import { InsightsAi } from "@/presentation/insights/ai";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M9-01", "M9-03"]}>
      <InsightsAi />
    </FeatureGate>
  );
}
