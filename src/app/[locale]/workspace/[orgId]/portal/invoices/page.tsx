import { PortalInvoices } from "@/presentation/portal/finance";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

export default function Page() {
  return (
    <FeatureGate features={["M6-01", "M6-02", "M6-03"]}>
      <PortalInvoices />
    </FeatureGate>
  );
}
