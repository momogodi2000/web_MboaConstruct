import { InsightsBim } from "@/presentation/insights/bim";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M10-01"]}>
      <InsightsBim />
    </FeatureGate>
  );
}
