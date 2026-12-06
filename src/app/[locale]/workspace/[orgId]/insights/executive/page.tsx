import { InsightsExecutive } from "@/presentation/insights/executive";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M14-01", "M14-03"]}>
      <InsightsExecutive />
    </FeatureGate>
  );
}
