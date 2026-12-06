import { FeatureGate } from "@/presentation/workspace/feature-gate";
import { ReportCenter } from "@/presentation/work/reports";

/** Reports: on-demand exports (M14-07) and scheduled e-mail reports (M14-06). */
export default function Page() {
  return (
    <FeatureGate features={["M14-07", "M14-06"]}>
      <ReportCenter />
    </FeatureGate>
  );
}
