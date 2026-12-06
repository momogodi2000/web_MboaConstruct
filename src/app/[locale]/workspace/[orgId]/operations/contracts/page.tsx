import { ContractRegister } from "@/presentation/operations/contracts";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** M16 Contracts (proposed M16-08 → M3-18 / M13-04). */
export default function Page() {
  return (
    <FeatureGate features={["M3-18"]}>
      <ContractRegister />
    </FeatureGate>
  );
}
