import { DomainError } from "@/domain/shared/errors";
import { type AuthTokenGateway, isWebSurfaceToken, needsRefresh, type TokenLoginResult, type TokenPair } from "./tokens";

const wrongSurface = () =>
  new DomainError({
    kind: "denied",
    status: 403,
    code: "WRONG_SURFACE",
    message: "This session was not issued for the web.",
    denial: "permission",
  });

function checkSurface(result: TokenLoginResult): TokenLoginResult {
  if (result.kind === "tokens" && !isWebSurfaceToken(result.tokens.access)) throw wrongSurface();
  return result;
}

export function sessionUseCases(gateway: AuthTokenGateway) {
  return {
    async signIn(email: string, password: string): Promise<TokenLoginResult> {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        throw new DomainError({ kind: "validation", status: 400, code: "REQUIRED", message: "Email and password are required." });
      }
      return checkSurface(await gateway.login(cleanEmail, password));
    },
    async completeMfa(challenge: string, code: string): Promise<TokenLoginResult> {
      const clean = code.replace(/\s+/g, "");
      if (!challenge || !clean) {
        throw new DomainError({ kind: "validation", status: 400, code: "REQUIRED", message: "Enter the code.", fieldErrors: [{ field: "code", code: "REQUIRED", message: "Enter the code." }] });
      }
      return checkSurface(await gateway.verifyMfa(challenge, clean));
    },
    resendMfa: (challenge: string) => gateway.resendMfa(challenge),
    /**
     * Returns fresh tokens when the access token is about to expire, the same tokens when it
     * is still valid, or null when the session cannot be renewed (signed out).
     */
    async ensureFresh(tokens: Partial<TokenPair>, nowSeconds: number): Promise<{ tokens: TokenPair; rotated: boolean } | null> {
      if (tokens.access && tokens.refresh && !needsRefresh(tokens.access, nowSeconds)) {
        return { tokens: { access: tokens.access, refresh: tokens.refresh }, rotated: false };
      }
      if (!tokens.refresh) return null;
      try {
        const fresh = await gateway.refresh(tokens.refresh);
        if (!isWebSurfaceToken(fresh.access)) return null;
        return { tokens: fresh, rotated: true };
      } catch {
        return null;
      }
    },
    /** Best effort: the cookies are cleared whatever Django answers. */
    async signOut(tokens: Partial<TokenPair>): Promise<void> {
      if (!tokens.access || !tokens.refresh) return;
      try {
        await gateway.logout({ access: tokens.access, refresh: tokens.refresh });
      } catch {
        /* the session is cleared locally anyway */
      }
    },
  };
}

export type SessionUseCases = ReturnType<typeof sessionUseCases>;
