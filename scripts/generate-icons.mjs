// Generates the PWA / favicon icon set from the brand logo (documentation/logo/logo.png).
// The emblem (circle, buildings, crane) is cropped from the full logo; the wordmark is left out
// because it is unreadable at icon sizes. Run: node scripts/generate-icons.mjs
// sharp ships with Next.js (image optimisation); icons are committed, so CI never runs this.
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { root } from "./contracts.mjs";

const source = resolve(root, "../documentation/logo/logo.png");
if (!existsSync(source)) {
  console.error(`logo not found: ${source}`);
  process.exit(1);
}
const out = resolve(root, "public/icons");
mkdirSync(out, { recursive: true });
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
// Emblem box in the 1254 x 1254 logo.
const emblem = await sharp(source).extract({ left: 262, top: 78, width: 720, height: 672 }).toBuffer();

/** Emblem centred on a white square; `ratio` is the emblem's share of the side. */
async function icon(size, ratio, file) {
  const inner = Math.round(size * ratio);
  const art = await sharp(emblem).resize(inner, inner, { fit: "contain", background: WHITE }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: WHITE } })
    .composite([{ input: art, gravity: "center" }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(resolve(out, file));
  console.log(`icons/${file}`);
}

await icon(192, 0.92, "icon-192.png");
await icon(512, 0.92, "icon-512.png");
// Maskable: keep the art inside the 80 % safe zone (W3C maskable icon guidance).
await icon(192, 0.72, "maskable-192.png");
await icon(512, 0.72, "maskable-512.png");
await icon(180, 0.86, "apple-touch-icon.png");
await icon(48, 0.96, "favicon-48.png");
await icon(32, 0.98, "favicon-32.png");
