import { InsightsHr } from "@/presentation/insights/hr";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M12-05", "M12-06"]}>
      <InsightsHr />
    </FeatureGate>
  );
}
