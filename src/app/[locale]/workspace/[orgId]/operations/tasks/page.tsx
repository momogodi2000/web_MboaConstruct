import { OperationsTasks } from "@/presentation/operations/tasks";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M3-03"]}>
      <OperationsTasks />
    </FeatureGate>
  );
}
