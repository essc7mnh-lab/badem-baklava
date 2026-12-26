import React from "react";
import type { Metadata } from "next";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  HomeClient,
  type HomeCategoryItem,
  type HomeProductItem,
} from "@/components/storefront/HomeClient";
import type { BannerItem } from "@/components/banner/PromoCarousel";
import type { Product } from "@/types";

export const metadata: Metadata = {
  alternates: {
    canonical: "https://www.bademsa.com/",
  },
};

// 🚀 تفعيل التخزين المؤقت التدريجي (ISR): يُعاد تحديث الصفحة كل 60 ثانية أو فورياً عبر revalidatePath
export const revalidate = 60;

const SITE_URL = "https://www.bademsa.com";

function toAbsoluteUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${SITE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

function extractPositivePrices(p: HomeProductItem): number[] {
  const prices: number[] = [];
  const pushValid = (v: unknown) => {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) prices.push(Number(n.toFixed(2)));
  };

  if (p.has_weights !== false && p.weight_prices && typeof p.weight_prices === "object") {
    pushValid(p.weight_prices.quarter);
    pushValid(p.weight_prices.half);
    pushValid(p.weight_prices.kilo);
  }

  if (prices.length === 0) {
    pushValid(p.basePrice);
  }

  return Array.from(new Set(prices)).sort((a, b) => a - b);
}

interface RawSupabaseProduct {
  id: string;
  title_ar: string;
  title_en: string;
  category_slug: string;
  base_price: string | number;
  original_price?: string | number | null;
  has_discount?: boolean | null;
  weight_prices?: HomeProductItem["weight_prices"];
  image_url: string;
  images?: string[];
  is_available?: boolean;
  description_ar?: string | null;
  description_en?: string | null;
  ingredients?: Product["ingredients"];
  has_weights?: boolean | null;
}

export default async function HomePage() {
  let initialProducts: HomeProductItem[] = [];
  let initialCategories: HomeCategoryItem[] = [];
  let initialBanners: BannerItem[] = [];
  let approvedRatings: number[] = [];

  try {
    const supabase = getSupabaseAdmin();
    const [prodRes, catRes, banRes, revRes] = await Promise.all([
      supabase
        .from("products")
        .select(
          "id, title_ar, title_en, category_slug, base_price, original_price, has_discount, weight_prices, image_url, images, is_available, description_ar, description_en, ingredients, has_weights"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("categories")
        .select("id, slug, name_ar, name_en, image_url, sort_order")
        .order("sort_order", { ascending: true }),
      supabase
        .from("banners")
        .select("id, title_ar, title_en, subtitle_ar, subtitle_en, tag_ar, tag_en, image_url, target_category_slug")
        .order("created_at", { ascending: false }),
      supabase
        .from("reviews")
        .select("rating")
        .or("is_approved.is.null,is_approved.eq.true"),
    ]);

    if (prodRes.data && !prodRes.error) {
      const rawList = prodRes.data as unknown as RawSupabaseProduct[];
      initialProducts = rawList.map((d) => ({
        id: d.id,
        titleAr: d.title_ar,
        titleEn: d.title_en,
        category: d.category_slug,
        basePrice:
          typeof d.base_price === "number"
            ? d.base_price
            : parseFloat(d.base_price) || 0,
        originalPrice: d.original_price
          ? typeof d.original_price === "number"
            ? d.original_price
            : parseFloat(d.original_price)
          : undefined,
        hasDiscount: Boolean(d.has_discount),
        weight_prices: d.weight_prices ?? null,
        image: d.image_url,
        images: Array.isArray(d.images) && d.images.length > 0 ? d.images : [d.image_url],
        is_available: d.is_available ?? true,
        isOutOfStock: d.is_available === false,
        descriptionAr: d.description_ar || "",
        descriptionEn: d.description_en || "",
        ingredients: (d.ingredients || []) as NonNullable<Product["ingredients"]>,
        has_weights: d.has_weights ?? true,
      }));
    }

    if (catRes.data && !catRes.error) {
      initialCategories = catRes.data as HomeCategoryItem[];
    }

    if (banRes.data && !banRes.error) {
      initialBanners = banRes.data as BannerItem[];
    }

    if (revRes.data && !revRes.error) {
      approvedRatings = revRes.data
        .map((r) => Number((r as { rating?: number | string }).rating))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
    }
  } catch (err) {
    console.error("ISR HomePage data fetch error:", err);
  }

  // بناء بيانات JSON-LD الديناميكية المترابطة (@graph) من البيانات الحقيقية فقط
  const bakeryEntity: Record<string, unknown> = {
    "@type": ["Bakery", "LocalBusiness"],
    "@id": `${SITE_URL}/#bakery`,
    name: "متجر بادم",
    legalName: "مؤسسة رواد اللذة للحلويات",
    alternateName: "BADEM BAKLAVA",
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/icon-192.png`,
    image: [`${SITE_URL}/opengraph-image.jpg`, `${SITE_URL}/icon-192.png`],
    telephone: "+966592320106",
    priceRange: "$$",
    servesCuisine: ["Turkish", "Baklava", "Middle Eastern Sweets"],
    address: {
      "@type": "PostalAddress",
      streetAddress: "شارع التخصصي، حي المحمدية",
      addressLocality: "الرياض",
      addressRegion: "الرياض",
      postalCode: "12363",
      addressCountry: "SA",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: 24.7136,
      longitude: 46.6753,
    },
    hasMap: "https://maps.app.goo.gl/WSoqTwxhk6684U7M6",
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: "16:00",
        closes: "23:59",
      },
    ],
    sameAs: ["https://instagram.com/badem_sa"],
  };

  if (approvedRatings.length > 0) {
    const avg =
      approvedRatings.reduce((sum, val) => sum + val, 0) / approvedRatings.length;
    bakeryEntity.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(avg.toFixed(1)),
      bestRating: 5,
      worstRating: 1,
      reviewCount: approvedRatings.length,
    };
  }

  const productListItems = initialProducts
    .filter((p) => p.is_available !== false)
    .map((p) => ({ product: p, prices: extractPositivePrices(p) }))
    .filter((entry) => entry.prices.length > 0)
    .map(({ product: p, prices }, idx) => {
      const imageUrl = toAbsoluteUrl(p.image);
      const productSchema: Record<string, unknown> = {
        "@type": "Product",
        name: p.titleAr,
        brand: {
          "@type": "Brand",
          name: "متجر بادم",
        },
        offers:
          prices.length > 1
            ? {
                "@type": "AggregateOffer",
                priceCurrency: "SAR",
                lowPrice: prices[0],
                highPrice: prices[prices.length - 1],
                offerCount: prices.length,
                availability: "https://schema.org/InStock",
              }
            : {
                "@type": "Offer",
                priceCurrency: "SAR",
                price: prices[0],
                availability: "https://schema.org/InStock",
                url: `${SITE_URL}/`,
              },
      };

      if (p.descriptionAr?.trim()) {
        productSchema.description = p.descriptionAr.trim();
      }
      if (imageUrl) {
        productSchema.image = imageUrl;
      }

      return {
        "@type": "ListItem",
        position: idx + 1,
        item: productSchema,
      };
    });

  const structuredDataGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: "متجر بادم",
        alternateName: ["بادم", "متجر بادم للبقلاوة الفاخرة", "BADEM BAKLAVA"],
        inLanguage: "ar-SA",
        publisher: {
          "@id": `${SITE_URL}/#bakery`,
        },
      },
      bakeryEntity,
      {
        "@type": "ItemList",
        "@id": `${SITE_URL}/#products`,
        name: "تشكيلة بقلاوة وحلويات متجر بادم",
        numberOfItems: productListItems.length,
        itemListElement: productListItems,
      },
    ],
  };

  const sanitizedJsonLd = JSON.stringify(structuredDataGraph).replace(/</g, "\\u003c");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: sanitizedJsonLd,
        }}
      />
      <HomeClient
        initialProducts={initialProducts}
        initialCategories={initialCategories}
        initialBanners={initialBanners}
      />
    </>
  );
}
