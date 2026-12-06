import { PageLoading } from "@/presentation/access/route-error";

/** Placed below the layouts that may answer 404, so a not-found still gets its status code. */
export default function Loading() {
  return <PageLoading />;
}
