import { AuditLog } from "@/presentation/admin/audit-log";

export default async function Page({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  return <AuditLog orgId={orgId} />;
}
