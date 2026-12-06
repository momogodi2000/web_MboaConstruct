import { Suspense } from "react";
import { GlobalSearch } from "@/presentation/work/search";

/** Global search: open to every member; the server only returns what each one may read. */
export default function Page() {
  return (
    <Suspense>
      <GlobalSearch />
    </Suspense>
  );
}
