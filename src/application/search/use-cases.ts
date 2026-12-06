import { type SearchRepository } from "@/domain/search/ports";
import { normalizeQuery } from "@/domain/search/rules";
import { type SearchHit, type SearchQuery } from "@/domain/search/types";
import { emptyPage, type Page } from "@/domain/shared/page";

const PAGE = 20;

export function searchUseCases(repo: SearchRepository) {
  return {
    /** A query under two characters is not sent (empty page). */
    search(organizationId: string, query: SearchQuery, page: number): Promise<Page<SearchHit>> {
      const q = normalizeQuery(query.q);
      if (!q) return Promise.resolve(emptyPage<SearchHit>());
      return repo.search(organizationId, { ...query, q }, { page, pageSize: PAGE });
    },
  };
}
