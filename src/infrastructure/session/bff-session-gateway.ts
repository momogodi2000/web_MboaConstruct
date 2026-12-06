import { type SessionGateway } from "@/domain/identity/ports";
import { type LoginOutcome } from "@/domain/identity/types";
import { networkError, toDomainError } from "../api/errors";
import { CSRF_HEADER, CSRF_VALUE } from "./cookies";

/** Browser side of the session: the BFF sets and clears the httpOnly cookies. */
export class BffSessionGateway implements SessionGateway {
  constructor(private readonly base = "/api/session", private readonly fetchImpl: typeof fetch = (...a) => globalThis.fetch(...a)) {}

  private async post(path: string, body: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.base}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [CSRF_HEADER]: CSRF_VALUE },
        body: JSON.stringify(body ?? {}),
        credentials: "same-origin",
      });
    } catch (e) {
      throw networkError(e);
    }
    const text = await res.text();
    const json: unknown = text ? JSON.parse(text) : null;
    if (!res.ok) throw toDomainError(res.status, json);
    return json;
  }

  async login(email: string, password: string): Promise<LoginOutcome> {
    return (await this.post("login", { email, password })) as LoginOutcome;
  }

  async verifyMfa(challenge: string, code: string): Promise<LoginOutcome> {
    return (await this.post("mfa", { challenge, code })) as LoginOutcome;
  }

  async resendMfa(challenge: string): Promise<void> {
    await this.post("mfa/resend", { challenge });
  }

  async logout(): Promise<void> {
    await this.post("logout", {});
  }
}
