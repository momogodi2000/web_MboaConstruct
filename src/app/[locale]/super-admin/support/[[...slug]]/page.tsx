import { PlatformGate } from "@/presentation/platform/platform-gate";
import { SupportConsole } from "@/presentation/support/console";

/** Super Admin support center (web-only): /super-admin/support/<section>[/<id>]. */
export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  return (
    <PlatformGate section="support">
      <SupportConsole segments={slug} />
    </PlatformGate>
  );
}
