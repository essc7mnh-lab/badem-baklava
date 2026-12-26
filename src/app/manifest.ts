import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "متجر بادم | للبقلاوة التركية الفاخرة",
    short_name: "متجر بادم",
    description:
      "أفخر أنواع البقلاوة التركية الفاخرة بالفستق العنتابي والسمن البلدي النقي في الرياض.",
    start_url: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    background_color: "#FAF5ED",
    theme_color: "#4A0E17",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  };
}
