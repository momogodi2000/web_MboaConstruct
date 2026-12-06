import { WorkCalendar } from "@/presentation/work/calendar";
import { FeatureGate } from "@/presentation/workspace/feature-gate";

/** Calendar of the user's projects (planning dates, M3-03). */
export default function Page() {
  return (
    <FeatureGate features={["M3-03"]}>
      <WorkCalendar />
    </FeatureGate>
  );
}
