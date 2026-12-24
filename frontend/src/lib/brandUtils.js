/**
 * Normalize brand display names consistently across storefront UI components.
 * Maps DB "trufrost" -> "Trufrost & Butler" while preserving other brand names.
 */
export function formatBrandName(name) {
  const raw = (name || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lower === "trufrost" || lower === "trufrost & butler" || lower === "trufrost and butler") {
    return "Trufrost & Butler";
  }
  return raw;
}

export function getBrandBannerConfig(brandName) {
  const lower = (brandName || "").trim().toLowerCase();

  if (lower.includes("hoshizaki")) {
    return {
      eyebrow: "HOSHIZAKI",
      title: "Precision Ice Machines &",
      highlight: "Stainless Refrigeration",
      accentClass: "text-sky-400",
      eyebrowClass: "text-sky-300",
      bgImage: "/images/brands/banners/hoshizaki_banner.jpg",
      bgOverlay:
        "linear-gradient(95deg, rgba(10, 22, 40, 0.88) 0%, rgba(10, 22, 40, 0.65) 55%, rgba(10, 22, 40, 0.45) 100%)",
    };
  }

  if (lower.includes("trufrost") || lower.includes("butler")) {
    return {
      eyebrow: "TRUFROST & BUTLER",
      title: "Commercial Kitchen, Bakery &",
      highlight: "Display Solutions",
      accentClass: "text-amber-400",
      eyebrowClass: "text-rose-300",
      bgImage: "/images/brands/banners/trufrost_butler_banner.jpg",
      bgOverlay:
        "linear-gradient(95deg, rgba(17, 24, 39, 0.88) 0%, rgba(17, 24, 39, 0.66) 55%, rgba(17, 24, 39, 0.45) 100%)",
    };
  }

  if (lower.includes("western")) {
    return {
      eyebrow: "WESTERN",
      title: "Engineered for Perfection",
      highlight: "Built to Last",
      accentClass: "text-lime-400",
      eyebrowClass: "text-emerald-300",
      bgImage: "/images/brands/banners/western_banner.jpg",
      bgOverlay:
        "linear-gradient(95deg, rgba(12, 24, 16, 0.86) 0%, rgba(12, 24, 16, 0.64) 55%, rgba(12, 24, 16, 0.42) 100%)",
    };
  }

  return {
    eyebrow: formatBrandName(brandName) || "MAXSEL AGENCIES",
    title: "Professional Commercial",
    highlight: "Equipment Solutions",
    accentClass: "text-[#E11D48]",
    eyebrowClass: "text-emerald-300",
    bgImage: "/images/products_banner_clean.jpg",
    bgOverlay:
      "linear-gradient(95deg, rgba(15, 23, 42, 0.86) 0%, rgba(15, 23, 42, 0.65) 55%, rgba(15, 23, 42, 0.45) 100%)",
  };
}
