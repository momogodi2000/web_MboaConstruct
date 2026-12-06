import { Suspense } from "react";
import { DesktopRequired } from "@/presentation/workspace/desktop-required";

export default function DesktopRequiredPage() {
  return (
    <Suspense>
      <DesktopRequired />
    </Suspense>
  );
}
