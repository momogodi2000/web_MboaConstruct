import { OperationsFinance } from "@/presentation/operations/finance";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M6-10", "M6-12"]}>
      <OperationsFinance />
    </FeatureGate>
  );
}
