"use client";
import { type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import { type Page } from "@/domain/shared/page";
import { useApiQuery } from "./use-api";

/** A paginated list query: page number state + the query for that page. */
export function usePaged<T>(key: QueryKey, fn: (page: number) => Promise<Page<T>>) {
  const [page, setPage] = useState(1);
  const query = useApiQuery([...key, page], () => fn(page));
  return { page, setPage, query };
}
