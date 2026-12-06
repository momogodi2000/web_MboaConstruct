"use client";
import { type QueryKey, useMutation, useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useState } from "react";
import { type DomainError, isDomainError } from "@/domain/shared/errors";

/** Server state lives in TanStack Query; authorization outcomes are never cached beyond it. */
export function useApiQuery<T>(key: QueryKey, fn: () => Promise<T>, options: Omit<UseQueryOptions<T, DomainError>, "queryKey" | "queryFn"> = {}) {
  return useQuery<T, DomainError>({
    queryKey: key,
    queryFn: fn,
    retry: (count, error) => isDomainError(error) && (error.kind === "network" || error.kind === "server") && count < 2,
    ...options,
  });
}

/**
 * A mutation that invalidates the given keys on success and exposes the last DomainError, so
 * screens can show field errors, denials and version conflicts.
 */
export function useApiMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, invalidate: QueryKey[] = [], onSuccess?: (r: TResult) => void) {
  const qc = useQueryClient();
  const [lastError, setLastError] = useState<DomainError | null>(null);
  const m = useMutation<TResult, DomainError, TVars>({
    mutationFn: fn,
    onMutate: () => setLastError(null),
    onError: (e) => setLastError(isDomainError(e) ? e : null),
    onSuccess: async (r) => {
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k })));
      onSuccess?.(r);
    },
  });
  return { ...m, lastError, clearError: () => setLastError(null) };
}
