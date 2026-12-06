import { OperationsSite } from "@/presentation/operations/site";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M4-01", "M4-17"]}>
      <OperationsSite />
    </FeatureGate>
  );
}
