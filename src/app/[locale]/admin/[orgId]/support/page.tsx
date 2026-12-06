import { AdminGate } from "@/presentation/admin/admin-gate";
import { OrgSupport } from "@/presentation/support/org-support";

export default function Page() {
  return (
    <AdminGate>
      <OrgSupport />
    </AdminGate>
  );
}
