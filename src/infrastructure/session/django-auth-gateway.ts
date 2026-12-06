import { type AuthTokenGateway, type TokenLoginResult, type TokenPair } from "@/application/session/tokens";
import { type ApiClient, call, callLoose } from "../api/client";
import { type components } from "../api/schema.generated";
import { obj, str, toUser } from "../repositories/mappers";

/**
 * Django's login answers either a TokenPair or {mfa_required, challenge, method} with HTTP 200.
 * The second shape is not in the OpenAPI contract (gap G-02).
 */
function toLoginResult(raw: Record<string, unknown>): TokenLoginResult {
  if (raw.mfa_required === true) {
    return { kind: "mfa_required", challenge: str(raw.challenge), method: str(raw.method, "totp") };
  }
  return {
    kind: "tokens",
    tokens: { access: str(raw.access), refresh: str(raw.refresh) },
    user: toUser(obj(raw.user) as unknown as components["schemas"]["User"]),
  };
}

export class DjangoAuthGateway implements AuthTokenGateway {
  constructor(private readonly api: ApiClient, private readonly withToken: (token: string) => ApiClient) {}

  async login(email: string, password: string): Promise<TokenLoginResult> {
    return toLoginResult(await callLoose(this.api.POST("/api/v1/auth/login/", { body: { email, password } })));
  }

  async verifyMfa(challenge: string, code: string): Promise<TokenLoginResult> {
    return toLoginResult(await callLoose(this.api.POST("/api/v1/auth/mfa/challenge/verify/", { body: { challenge, code } })));
  }

  async resendMfa(challenge: string): Promise<void> {
    await call(this.api.POST("/api/v1/auth/mfa/challenge/resend/", { body: { challenge } }));
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const r = await call(this.api.POST("/api/v1/auth/refresh/", { body: { refresh: refreshToken } }));
    return { access: r.access, refresh: r.refresh || refreshToken };
  }

  async logout(tokens: TokenPair): Promise<void> {
    await call(this.withToken(tokens.access).POST("/api/v1/auth/logout/", { body: { refresh: tokens.refresh } }));
  }
}
