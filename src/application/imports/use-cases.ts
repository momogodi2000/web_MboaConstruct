import { type ImportRepository } from "@/domain/imports/ports";
import { validateFile } from "@/domain/imports/rules";
import { type ImportKind, type ImportTemplate } from "@/domain/imports/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function importUseCases(repo: ImportRepository) {
  return {
    templates: (organizationId: string) => repo.templates(organizationId),
    jobs: (organizationId: string, page: number) => repo.jobs(organizationId, { page, pageSize: PAGE }),
    job: (organizationId: string, id: string) => repo.job(organizationId, id),
    /** Format, size and project are checked before the upload; the server re-validates everything. */
    async upload(organizationId: string, template: ImportTemplate, file: File, projectId: string | null) {
      const errors = validateFile(file, template);
      if (template.needsProject && !projectId) errors.push({ field: "project", code: "required", message: "required" });
      if (errors.length) invalid(errors);
      return repo.upload(organizationId, template.kind as ImportKind, file, template.needsProject ? projectId : null);
    },
    confirm: (organizationId: string, id: string) => repo.confirm(organizationId, id),
    cancel: (organizationId: string, id: string) => repo.cancel(organizationId, id),
  };
}
