import { EquipmentRegister } from "@/presentation/operations/equipment";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** M15 Equipment (proposed M15-01/04/15 → M3-14, read on the web). */
export default function Page() {
  return (
    <FeatureGate features={["M3-14"]}>
      <EquipmentRegister />
    </FeatureGate>
  );
}
