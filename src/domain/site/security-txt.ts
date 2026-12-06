const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAYS = 180;

/** RFC 9116 fields: Contact (required), Expires (required, < 1 year), languages, canonical, policy. */
export function securityTxt({ siteUrl, email, now }: { siteUrl: string; email: string; now: Date }): string {
  const site = siteUrl.replace(/\/$/, "");
  const expires = new Date(now.getTime() + DAYS * 86_400_000);
  expires.setUTCHours(0, 0, 0, 0);
  const lines = [
    ...(EMAIL.test(email.trim()) ? [`Contact: mailto:${email.trim()}`] : []),
    `Contact: ${site}/fr/security`,
    `Expires: ${expires.toISOString().replace(/\.\d{3}Z$/, "Z")}`,
    "Preferred-Languages: fr, en",
    `Canonical: ${site}/.well-known/security.txt`,
    `Policy: ${site}/fr/security`,
  ];
  return `${lines.join("\n")}\n`;
}
