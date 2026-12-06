import { type ContractRepository } from "@/domain/contracts/ports";
import { validateClaimDecision } from "@/domain/contracts/rules";
import { type Claim, type ClaimDecision, type Contract, type ContractStatus } from "@/domain/contracts/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function contractUseCases(repo: ContractRepository) {
  return {
    contracts: (organizationId: string, page: number, status?: ContractStatus) => repo.contracts(organizationId, { page, pageSize: PAGE, status }),
    /** Only the transitions the server offers are sent; the server re-checks state and version. */
    async transition(organizationId: string, contract: Contract, to: ContractStatus, note: string) {
      if (!contract.allowedTransitions.includes(to)) invalid([{ field: "status", code: "not_allowed", message: "not_allowed" }]);
      return repo.transition(organizationId, contract, to, note.trim());
    },
    claims: (organizationId: string, contractId: string) => repo.claims(organizationId, contractId),
    async decideClaim(organizationId: string, claim: Claim, decision: ClaimDecision) {
      const errors = validateClaimDecision(claim, decision);
      if (errors.length) invalid(errors);
      return repo.decideClaim(organizationId, claim, { ...decision, reason: decision.reason.trim() });
    },
    obligations: (organizationId: string, contractId: string) => repo.obligations(organizationId, contractId),
  };
}
