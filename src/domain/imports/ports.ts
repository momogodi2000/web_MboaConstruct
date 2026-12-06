import { type Page, type PageQuery } from "../shared/page";
import { type ImportJob, type ImportKind, type ImportTemplate } from "./types";

export interface ImportRepository {
  templates(organizationId: string): Promise<ImportTemplate[]>;
  jobs(organizationId: string, query: PageQuery): Promise<Page<ImportJob>>;
  job(organizationId: string, id: string): Promise<ImportJob>;
  upload(organizationId: string, kind: ImportKind, file: File, projectId: string | null): Promise<ImportJob>;
  confirm(organizationId: string, id: string): Promise<ImportJob>;
  cancel(organizationId: string, id: string): Promise<ImportJob>;
}
