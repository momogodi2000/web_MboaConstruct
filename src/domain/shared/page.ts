/** One page of a paginated list. */
export interface Page<T> {
  readonly items: readonly T[];
  readonly count: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
}

export interface PageQuery {
  readonly page?: number;
  readonly pageSize?: number;
  readonly search?: string;
  readonly ordering?: string;
}

/** The API caps `page_size` at 100 (apps/core/api/pagination.py; not stated in the contract). */
export const MAX_PAGE_SIZE = 100;

export const emptyPage = <T>(): Page<T> => ({ items: [], count: 0, hasNext: false, hasPrevious: false });
