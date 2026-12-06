import { SupplierPortal } from "@/presentation/portal/supplier-portal";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** M11-02 — supplier profile, catalogue and quotations (supplier side). */
export default function Page() {
  return (
    <FeatureGate features={["M11-02"]}>
      <SupplierPortal />
    </FeatureGate>
  );
}
