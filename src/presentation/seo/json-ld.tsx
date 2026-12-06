import { type JsonLd as Ld, serializeLd } from "@/domain/site/structured-data";

/** Structured data block (a data block, never executed, so the script CSP does not apply). */
export function JsonLd({ data }: { data: Ld | readonly Ld[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeLd(data) }} />;
}
