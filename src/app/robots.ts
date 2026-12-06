import { type MetadataRoute } from "next";
import { publicConfig } from "@/di/config";
import { PRIVATE_PREFIXES } from "@/domain/site/routes";

export default function robots(): MetadataRoute.Robots {
  const site = publicConfig.siteUrl.replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE_PREFIXES }],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
