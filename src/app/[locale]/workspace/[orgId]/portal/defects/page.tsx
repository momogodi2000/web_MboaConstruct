import { DefectPortal } from "@/presentation/portal/defects";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** Handover and warranty with the client defect portal (reception phase of M13-02). */
export default function Page() {
  return (
    <FeatureGate features={["M13-02"]}>
      <DefectPortal />
    </FeatureGate>
  );
}
