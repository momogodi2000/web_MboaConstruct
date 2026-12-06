import { type DesktopRelease, type Eula, type FeatureInfo, type LegalIdentity, type Plan, type ServiceHealth } from "./types";

export interface CatalogRepository {
  plans(): Promise<Plan[]>;
  legalIdentity(): Promise<LegalIdentity>;
  currentEula(): Promise<Eula>;
  latestRelease(platform: "windows" | "linux"): Promise<DesktopRelease>;
  health(): Promise<ServiceHealth>;
  features(): Promise<FeatureInfo[]>;
}
