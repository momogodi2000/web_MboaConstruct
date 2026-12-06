import { ApprovalInbox } from "@/presentation/work/approvals";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** Approval inbox: approvable records (M5-05 documents, M6-01/02/03 finance) waiting on the user. */
export default function Page() {
  return (
    <FeatureGate features={["M5-05", "M6-01", "M6-02", "M6-03"]}>
      <ApprovalInbox />
    </FeatureGate>
  );
}
