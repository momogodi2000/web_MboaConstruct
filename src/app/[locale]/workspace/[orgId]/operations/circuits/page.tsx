import { OperationsCircuits } from "@/presentation/operations/circuits";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M5-05", "M5-06"]}>
      <OperationsCircuits />
    </FeatureGate>
  );
}
