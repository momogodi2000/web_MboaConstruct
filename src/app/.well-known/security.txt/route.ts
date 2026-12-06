import { publicConfig } from "@/di/config";
import { securityTxt } from "@/domain/site/security-txt";

/**
 * RFC 9116 security.txt. Contact is the disclosure page (and SECURITY_CONTACT_EMAIL when the
 * owner configures one); Expires is recomputed on each request (180 days ahead).
 */
export function GET() {
  const body = securityTxt({ siteUrl: publicConfig.siteUrl, email: process.env["SECURITY_CONTACT_EMAIL"] ?? "", now: new Date() });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
