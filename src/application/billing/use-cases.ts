import { type BillingRepository, type CheckoutRequest } from "@/domain/billing/ports";
import { validateCancellation } from "@/domain/billing/recovery";
import { DomainError, invalid } from "@/domain/shared/errors";

export function billingUseCases(repo: BillingRepository) {
  return {
    subscription: (orgId: string) => repo.subscription(orgId),
    invoices: (orgId: string, page: number) => repo.invoices(orgId, { page, pageSize: 20 }),
    usage: (orgId: string) => repo.usage(orgId),
    devices: (orgId: string) => repo.devices(orgId),
    revokeDevice: (orgId: string, deviceId: string, reason: string) => repo.revokeDevice(orgId, deviceId, reason.trim()),
    payments: (page: number) => repo.payments({ page, pageSize: 20 }),
    quote: (orgId: string, planCode: string, cycle: "MONTHLY" | "YEARLY") => repo.quote(orgId, planCode, cycle),
    /**
     * Starts a provider-hosted checkout. Card payments go to the hosted 3-D Secure page; mobile
     * money needs a phone number. The routing (CamPay, Digitalist Pay, Genius Pay) is decided by
     * the backend, never here.
     */
    async checkout(orgId: string, request: CheckoutRequest) {
      if (request.method === "mobile_money" && !/^\+?\d{8,15}$/.test((request.phone ?? "").replace(/\s+/g, ""))) {
        throw new DomainError({ kind: "validation", status: 400, code: "INVALID_PHONE", message: "invalid_phone", fieldErrors: [{ field: "phone", code: "INVALID_PHONE", message: "invalid_phone" }] });
      }
      const result = await repo.checkout(orgId, { ...request, phone: request.phone?.replace(/\s+/g, "") });
      if (!/^https:\/\//.test(result.checkoutUrl) && !result.checkoutUrl.startsWith("/")) {
        throw new DomainError({ kind: "server", status: 502, code: "INVALID_CHECKOUT_URL", message: "The payment provider returned an invalid address." });
      }
      return result;
    },
    verifyPayment: (paymentId: string) => repo.verifyPayment(paymentId),
    scheduleDowngrade: (orgId: string, planCode: string, cycle: "MONTHLY" | "YEARLY") => repo.scheduleDowngrade(orgId, planCode, cycle),
    cancelDowngrade: (orgId: string) => repo.cancelDowngrade(orgId),
    /** Cancellation with a reason and an explicit confirmation; the server's resulting state is returned. */
    async cancel(orgId: string, reason: string, confirmed: boolean) {
      const errors = validateCancellation(reason, confirmed);
      if (errors.length) invalid(errors);
      return repo.cancel(orgId, reason.trim());
    },
  };
}

export type BillingUseCases = ReturnType<typeof billingUseCases>;
