import { type Page, type PageQuery } from "../shared/page";
import { type Claim, type ClaimDecision, type Contract, type ContractStatus, type Obligation } from "./types";

export interface ContractRepository {
  contracts(organizationId: string, query: PageQuery & { status?: ContractStatus }): Promise<Page<Contract>>;
  transition(organizationId: string, contract: Contract, to: ContractStatus, note: string): Promise<Contract>;
  claims(organizationId: string, contractId: string): Promise<Claim[]>;
  decideClaim(organizationId: string, claim: Claim, decision: ClaimDecision): Promise<Claim>;
  obligations(organizationId: string, contractId: string): Promise<Obligation[]>;
}
