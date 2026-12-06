import { FeatureGate } from "@/presentation/workspace/feature-gate";
import { ImportCenter } from "@/presentation/work/imports";

/**
 * Import centre (P0-07): CSV/Excel templates, server-side validation report, then confirmation.
 * The catalog keeps P0-07 desktop-only today, so the gate shows "desktop required" until the
 * catalog opens it on the web; the server still checks every call.
 */
export default function Page() {
  return (
    <FeatureGate features={["P0-07"]}>
      <ImportCenter />
    </FeatureGate>
  );
}
