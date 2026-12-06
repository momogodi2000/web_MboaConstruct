import { Suspense } from "react";
import { NewTicketForm } from "@/presentation/support/support-center";

export default function Page() {
  return (
    <Suspense>
      <NewTicketForm />
    </Suspense>
  );
}
