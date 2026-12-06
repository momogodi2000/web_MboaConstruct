import { notFound } from "next/navigation";
import { moduleBySlug } from "@/domain/workspace/modules";
import { ModuleOverview } from "@/presentation/workspace/module-overview";

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const m = moduleBySlug(module);
  if (!m) notFound();
  return <ModuleOverview code={m.code} />;
}
