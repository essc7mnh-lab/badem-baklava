import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin/", "/login"],
    },
    sitemap: "https://www.bademsa.com/sitemap.xml",
    host: "https://www.bademsa.com",
  };
}
