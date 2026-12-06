import { type Page, type PageQuery } from "../shared/page";
import { type Defect, type DefectInput, type DefectStatus, type Warranty } from "./types";

export interface HandoverRepository {
  warranties(organizationId: string): Promise<Warranty[]>;
  defects(organizationId: string, query: PageQuery & { status?: "open" | "all" }): Promise<Page<Defect>>;
  report(organizationId: string, input: DefectInput): Promise<Defect>;
  move(organizationId: string, defect: Defect, to: DefectStatus, note: string): Promise<Defect>;
}
