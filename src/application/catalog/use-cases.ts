import { type CatalogRepository } from "@/domain/catalog/ports";
import { sortPlans } from "@/domain/catalog/types";

export function catalogUseCases(repo: CatalogRepository) {
  return {
    plans: async () => sortPlans(await repo.plans()),
    legalIdentity: () => repo.legalIdentity(),
    currentEula: () => repo.currentEula(),
    latestReleases: async () => {
      const results = await Promise.allSettled([repo.latestRelease("windows"), repo.latestRelease("linux")]);
      return results.map((r, i) =>
        r.status === "fulfilled"
          ? r.value
          : { platform: (i === 0 ? "windows" : "linux") as "windows" | "linux", version: null, downloadUrl: null, sha256: null, publishedAt: null, notes: null },
      );
    },
    health: () => repo.health(),
    features: () => repo.features(),
  };
}

export type CatalogUseCases = ReturnType<typeof catalogUseCases>;
