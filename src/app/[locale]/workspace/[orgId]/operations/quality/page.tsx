import { OperationsQuality } from "@/presentation/operations/quality";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M4-13"]}>
      <OperationsQuality />
    </FeatureGate>
  );
}
