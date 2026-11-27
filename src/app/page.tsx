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

const structuredDataGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://www.bademsa.com/#website",
      url: "https://www.bademsa.com/",
      name: "متجر بادم",
      alternateName: "بادم",
      inLanguage: "ar-SA",
      publisher: {
        "@id": "https://www.bademsa.com/#store",
      },
    },
    {
      "@type": "Bakery",
      "@id": "https://www.bademsa.com/#store",
      name: "متجر بادم",
      url: "https://www.bademsa.com/",
      image: "https://www.bademsa.com/icon-192.png",
      telephone: "+966592320106",
      priceRange: "$$",
      address: {
        "@type": "PostalAddress",
        streetAddress: "شارع التخصصي، حي المحمدية",
        addressLocality: "الرياض",
        addressRegion: "منطقة الرياض",
        addressCountry: "SA",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 24.7136,
        longitude: 46.6753,
      },
    },
  ],
};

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

  try {
    const supabase = getSupabaseAdmin();
    const [prodRes, catRes, banRes] = await Promise.all([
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
  } catch (err) {
    console.error("ISR HomePage data fetch error:", err);
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredDataGraph),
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
