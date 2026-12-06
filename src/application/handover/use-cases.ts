import { validateDefect } from "@/domain/handover/rules";
import { type HandoverRepository } from "@/domain/handover/ports";
import { type Defect, type DefectInput, type DefectStatus, type Warranty } from "@/domain/handover/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;
const today = () => new Date().toISOString().slice(0, 10);

export function handoverUseCases(repo: HandoverRepository) {
  return {
    warranties: (organizationId: string) => repo.warranties(organizationId),
    defects: (organizationId: string, page: number, status: "open" | "all" = "open") => repo.defects(organizationId, { page, pageSize: PAGE, status }),
    async report(organizationId: string, input: DefectInput, warranties: readonly Warranty[], now = today()) {
      const errors = validateDefect(input, warranties, now);
      if (errors.length) invalid(errors);
      return repo.report(organizationId, { ...input, title: input.title.trim(), description: input.description.trim(), location: input.location.trim() });
    },
    /** Rejecting or resolving says why; the server re-checks state and rights. */
    async move(organizationId: string, defect: Defect, to: DefectStatus, note: string) {
      if (!defect.allowedTransitions.includes(to)) invalid([{ field: "status", code: "not_allowed", message: "not_allowed" }]);
      if ((to === "REJECTED" || to === "RESOLVED") && note.trim().length < 5) invalid([{ field: "note", code: "required", message: "required" }]);
      return repo.move(organizationId, defect, to, note.trim());
    },
  };
}
