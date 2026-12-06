import { type User } from "@/domain/identity/types";

/** Server-side token pair. Only the BFF route handlers ever hold these (never the browser JS). */
export interface TokenPair {
  readonly access: string;
  readonly refresh: string;
}

export type TokenLoginResult =
  | { readonly kind: "tokens"; readonly tokens: TokenPair; readonly user: User }
  | { readonly kind: "mfa_required"; readonly challenge: string; readonly method: string };

/** Django authentication endpoints, called from the BFF only. */
export interface AuthTokenGateway {
  login(email: string, password: string): Promise<TokenLoginResult>;
  verifyMfa(challenge: string, code: string): Promise<TokenLoginResult>;
  resendMfa(challenge: string): Promise<void>;
  refresh(refreshToken: string): Promise<TokenPair>;
  logout(tokens: TokenPair): Promise<void>;
}

export interface TokenClaims {
  readonly exp: number | null;
  readonly surface: string | null;
  readonly userId: string | null;
}

function base64UrlDecode(segment: string): string {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(segment.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Reads (does not verify) the JWT claims. Django verifies signatures; the BFF only needs the
 * expiry to refresh in time and the surface to refuse a non-web token.
 */
export function readClaims(token: string): TokenClaims {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return { exp: null, surface: null, userId: null };
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1])) as Record<string, unknown>;
    return {
      exp: typeof payload.exp === "number" ? payload.exp : null,
      surface: typeof payload.srf === "string" ? payload.srf : null,
      userId: typeof payload.user_id === "string" ? payload.user_id : null,
    };
  } catch {
    return { exp: null, surface: null, userId: null };
  }
}

/** Refresh when less than `marginSeconds` of validity remain (or when the expiry is unknown). */
export function needsRefresh(accessToken: string | undefined, nowSeconds: number, marginSeconds = 60): boolean {
  if (!accessToken) return true;
  const { exp } = readClaims(accessToken);
  return exp === null || exp - nowSeconds <= marginSeconds;
}

/**
 * The web must only hold web-surface tokens (W2). A token without the claim (older backend)
 * is accepted; a desktop token is refused.
 */
export const isWebSurfaceToken = (token: string): boolean => {
  const { surface } = readClaims(token);
  return surface === null || surface.toUpperCase() === "WEB";
};
