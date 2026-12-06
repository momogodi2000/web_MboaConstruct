import { type Page, type PageQuery } from "../shared/page";
import { type SearchHit, type SearchQuery } from "./types";

export interface SearchRepository {
  search(organizationId: string, query: SearchQuery, page: PageQuery): Promise<Page<SearchHit>>;
}
