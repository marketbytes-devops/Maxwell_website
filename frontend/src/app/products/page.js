"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { formatBrandName } from "@/lib/brandUtils";

const PRODUCTS_PER_PAGE = 10;

const naturalCollator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

function getProductModelDisplay(product) {
  const rawModel = (product?.model_no || "").trim();
  if (rawModel) return rawModel;
  const specs = Array.isArray(product?.specifications) ? product.specifications : [];
  const specModel = specs.find((s) =>
    ["model", "model no", "model number"].includes((s?.spec_key || "").trim().toLowerCase())
  )?.spec_value;
  if (specModel && String(specModel).trim()) return String(specModel).trim();
  return (product?.name || "").trim();
}

function getBrandPriority(brandName) {
  const b = (brandName || "").trim().toLowerCase();
  if (b === "western") return 0;
  if (b === "hoshizaki") return 1;
  if (b.includes("trufrost")) return 2;
  return 3;
}

function buildPaginationRange(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push("ellipsis-left");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push("ellipsis-right");
  pages.push(totalPages);
  return pages;
}

const PRICE_RANGES = [
  { id: "0-40", label: "0$ – 40$", min: 0, max: 40 },
  { id: "40-100", label: "40$ – 100$", min: 40, max: 100 },
  { id: "100-150", label: "100$ – 150$", min: 100, max: 150 },
  { id: "150-175", label: "150$ – 175$", min: 150, max: 175 },
  { id: "175-250", label: "175$ – 250$", min: 175, max: 250 },
  { id: "250-350", label: "250$ – 350$", min: 250, max: 350 },
];

// Keep catalog data in module memory across client navigations so Browser Back renders immediately without a blank flash
let _publicCatalogCache = null;

function collectSubcategoryIds(catNode) {
  let ids = [catNode.id];
  if (catNode.children && catNode.children.length > 0) {
    for (const child of catNode.children) {
      ids = ids.concat(collectSubcategoryIds(child));
    }
  }
  return ids;
}

function findCategoryPathById(nodes, targetId) {
  for (const n of nodes) {
    if (n.id === targetId) return [n];
    if (n.children && n.children.length > 0) {
      const subPath = findCategoryPathById(n.children, targetId);
      if (subPath) return [n, ...subPath];
    }
  }
  return null;
}

function ProductsCatalogSkeleton() {
  return (
    <div className="w-full bg-white flex flex-col min-h-screen">
      <div className="w-full py-10 flex justify-center px-4">
        <div className="w-full max-w-[733px] h-[55px] rounded-[35px] bg-gray-100 animate-pulse" />
      </div>
      <div className="w-full h-[220px] md:h-[300px] bg-gray-200 animate-pulse mb-10" />
      <div className="w-full max-w-[1728px] mx-auto px-4 sm:px-6 lg:px-12 xl:px-[80px] pb-24 flex flex-col lg:flex-row gap-8 xl:gap-14">
        <div className="w-full lg:w-[320px] space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-12 rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6 xl:gap-8">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="w-full h-[460px] rounded-[12px] bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductsCatalogSkeleton />}>
      <ProductsCatalogContent />
    </Suspense>
  );
}

function ProductsCatalogContent() {
  const { addToCart } = useCart();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlBrandIdRaw = searchParams.get("brand_id");
  const urlBrandName = searchParams.get("brand") || "";
  const urlCategoryIdRaw = searchParams.get("category_id");
  const urlQuery = searchParams.get("q") || "";
  const urlSort = searchParams.get("sort") || "model-asc";
  const urlPageRaw = searchParams.get("page");
  const searchStr = searchParams.toString();

  // Brands list, category tree, and products (hydrated immediately from cache when returning via Browser Back)
  const [brands, setBrands] = useState(() => _publicCatalogCache?.brands || []);
  const [allCategoriesTree, setAllCategoriesTree] = useState(
    () => _publicCatalogCache?.allCategoriesTree || []
  );
  const [products, setProducts] = useState(() => _publicCatalogCache?.products || []);
  const [loading, setLoading] = useState(() => !_publicCatalogCache);

  const [selectedBrandIdState, setSelectedBrandIdState] = useState(() => {
    const n = Number(urlBrandIdRaw);
    return urlBrandIdRaw && Number.isFinite(n) && n > 0 ? n : null;
  });
  const [activeCategoryIdState, setActiveCategoryIdState] = useState(() => {
    const n = Number(urlCategoryIdRaw);
    return urlCategoryIdRaw && Number.isFinite(n) && n > 0 ? n : null;
  });
  const [sortByState, setSortByState] = useState(urlSort || "model-asc");
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [currentPageState, setCurrentPageState] = useState(() => {
    const p = Number(urlPageRaw);
    return urlPageRaw && Number.isFinite(p) && p >= 1 ? Math.floor(p) : 1;
  });

  // Keep React state in sync whenever Next.js searchParams changes (Back/Forward, breadcrumb Links, Header reset)
  const [prevSearchStr, setPrevSearchStr] = useState(searchStr);
  if (searchStr !== prevSearchStr) {
    setPrevSearchStr(searchStr);
    const nb = Number(urlBrandIdRaw);
    const nc = Number(urlCategoryIdRaw);
    const np = Number(urlPageRaw);
    setSelectedBrandIdState(urlBrandIdRaw && Number.isFinite(nb) && nb > 0 ? nb : null);
    setActiveCategoryIdState(urlCategoryIdRaw && Number.isFinite(nc) && nc > 0 ? nc : null);
    setSearchQuery(urlQuery);
    setSortByState(urlSort || "model-asc");
    setCurrentPageState(urlPageRaw && Number.isFinite(np) && np >= 1 ? Math.floor(np) : 1);
  }

  const [expandedCategories, setExpandedCategories] = useState({});
  const [selectedPrices, setSelectedPrices] = useState([]);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const searchContainerRef = useRef(null);
  const catalogTopRef = useRef(null);

  const activeCategoryId = activeCategoryIdState;

  const activeCategoryChain = useMemo(() => {
    if (!activeCategoryId || allCategoriesTree.length === 0) return null;
    return findCategoryPathById(allCategoriesTree, activeCategoryId);
  }, [activeCategoryId, allCategoriesTree]);

  const selectedBrandId = useMemo(() => {
    if (selectedBrandIdState !== null) {
      return selectedBrandIdState;
    }
    if (urlBrandName && brands.length > 0) {
      const target = urlBrandName.trim().toLowerCase();
      const match =
        brands.find((b) => (b.name || "").trim().toLowerCase() === target) ||
        brands.find((b) => target.includes((b.name || "").trim().toLowerCase()));
      if (match) return match.id;
    }
    if (activeCategoryChain && activeCategoryChain.length > 0 && activeCategoryChain[0].brand_id) {
      return activeCategoryChain[0].brand_id;
    }
    return null;
  }, [selectedBrandIdState, urlBrandName, brands, activeCategoryChain]);

  const sortBy = sortByState || "model-asc";

  const updateUrlFilters = useCallback(
    (overrides = {}) => {
      const hasBrandOverride = Object.prototype.hasOwnProperty.call(overrides, "brandId");
      const nextBrandId = hasBrandOverride ? overrides.brandId : selectedBrandId;
      if (hasBrandOverride) {
        setSelectedBrandIdState(nextBrandId ?? null);
      }

      const hasCategoryOverride = Object.prototype.hasOwnProperty.call(overrides, "categoryId");
      const nextCategoryId = hasCategoryOverride ? overrides.categoryId : activeCategoryId;
      if (hasCategoryOverride) {
        setActiveCategoryIdState(nextCategoryId ?? null);
      }

      const hasQOverride = Object.prototype.hasOwnProperty.call(overrides, "q");
      const nextQ = hasQOverride ? overrides.q : searchQuery;

      const hasSortOverride = Object.prototype.hasOwnProperty.call(overrides, "sort");
      const nextSort = hasSortOverride ? overrides.sort : sortBy;
      if (hasSortOverride) {
        setSortByState(nextSort || "model-asc");
      }

      const hasPageOverride = Object.prototype.hasOwnProperty.call(overrides, "page");
      const isFilterChange =
        hasBrandOverride || hasCategoryOverride || hasQOverride || hasSortOverride;
      const nextPage = hasPageOverride
        ? Math.max(1, Number(overrides.page) || 1)
        : isFilterChange
        ? 1
        : currentPageState;
      setCurrentPageState(nextPage);

      if (typeof window === "undefined") return;
      const nextParams = new URLSearchParams(window.location.search);

      nextParams.delete("brand");
      if (nextBrandId !== null && nextBrandId !== undefined) {
        nextParams.set("brand_id", String(nextBrandId));
      } else {
        nextParams.delete("brand_id");
      }

      if (nextCategoryId !== null && nextCategoryId !== undefined) {
        nextParams.set("category_id", String(nextCategoryId));
      } else {
        nextParams.delete("category_id");
      }

      if (nextQ && nextQ.trim()) {
        nextParams.set("q", nextQ.trim());
      } else {
        nextParams.delete("q");
      }

      if (nextSort && nextSort !== "model-asc") {
        nextParams.set("sort", nextSort);
      } else {
        nextParams.delete("sort");
      }

      if (nextPage > 1) {
        nextParams.set("page", String(nextPage));
      } else {
        nextParams.delete("page");
      }

      const qs = nextParams.toString();
      const targetUrl = qs ? `${pathname}?${qs}` : pathname;
      // Pass null as state per Next.js App Router docs so searchParams/router sync works without reload
      window.history.replaceState(null, "", targetUrl);
    },
    [pathname, selectedBrandId, activeCategoryId, searchQuery, sortBy, currentPageState]
  );

  // 1. Fetch Brands, All Categories Tree, and Products on Mount (and refresh quietly if cached)
  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const timestamp = Date.now();
        const [bRes, cRes, pRes] = await Promise.allSettled([
          fetch(`/api/brands?t=${timestamp}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : Promise.reject(r)
          ),
          fetch(`/api/categories?as_tree=true&t=${timestamp}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : Promise.reject(r)
          ),
          fetch(`/api/products?t=${timestamp}`, { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : Promise.reject(r)
          ),
        ]);

        if (cancelled) return;

        let nextBrands = _publicCatalogCache?.brands || [];
        let nextTree = _publicCatalogCache?.allCategoriesTree || [];
        let nextProducts = _publicCatalogCache?.products || [];

        if (bRes.status === "fulfilled" && bRes.value?.brands) {
          const rawBrands = bRes.value.brands || [];
          nextBrands = [...rawBrands].sort((a, b) => {
            const aName = (a.name || "").toLowerCase();
            const bName = (b.name || "").toLowerCase();
            if (aName === "western") return -1;
            if (bName === "western") return 1;
            return aName.localeCompare(bName);
          });
          setBrands(nextBrands);
        } else if (bRes.status === "rejected") {
          console.warn("Failed to load brands:", bRes.reason);
        }

        if (cRes.status === "fulfilled" && cRes.value?.categories) {
          nextTree = cRes.value.categories || [];
          setAllCategoriesTree(nextTree);
        } else if (cRes.status === "rejected") {
          console.warn("Failed to load categories:", cRes.reason);
        }

        if (pRes.status === "fulfilled" && pRes.value?.products) {
          nextProducts = pRes.value.products || [];
          setProducts(nextProducts);
        } else if (pRes.status === "rejected") {
          console.warn("Failed to load products:", pRes.reason);
        }

        if (nextBrands.length > 0 || nextTree.length > 0 || nextProducts.length > 0) {
          _publicCatalogCache = {
            brands: nextBrands,
            allCategoriesTree: nextTree,
            products: nextProducts,
          };
        }
      } catch (err) {
        console.error("Failed to load catalog data:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  // Map categories grouped by Brand ID
  const categoriesByBrand = useMemo(() => {
    const map = {};
    for (const cat of allCategoriesTree) {
      const bId = cat.brand_id;
      if (!map[bId]) {
        map[bId] = [];
      }
      map[bId].push(cat);
    }
    return map;
  }, [allCategoriesTree]);

  // Auto-expand ancestor path leading to activeCategoryId
  const activeAncestorIds = useMemo(() => {
    if (!activeCategoryChain) return new Set();
    return new Set(activeCategoryChain.map((node) => node.id));
  }, [activeCategoryChain]);

  // Collect all category IDs belonging to the currently selected brand
  const selectedBrandCategoryIdSet = useMemo(() => {
    if (selectedBrandId === null) return null;
    const roots = categoriesByBrand[selectedBrandId] || [];
    const set = new Set();
    for (const root of roots) {
      for (const cid of collectSubcategoryIds(root)) {
        set.add(cid);
      }
    }
    return set;
  }, [selectedBrandId, categoriesByBrand]);

  // Handle clicking a Brand item in the list
  const handleBrandClick = (brandId) => {
    setSearchQuery("");
    setSelectedPrices([]);
    if (selectedBrandId === brandId) {
      updateUrlFilters({ brandId: null, categoryId: null, q: "", page: 1 });
    } else {
      updateUrlFilters({ brandId, categoryId: null, q: "", page: 1 });
    }
    catalogTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Toggle subcategory expansion
  const toggleSubcategoryExpand = (catId, e) => {
    e.stopPropagation();
    setExpandedCategories((prev) => {
      const currentExpanded = prev[catId] ?? activeAncestorIds.has(catId);
      return {
        ...prev,
        [catId]: !currentExpanded,
      };
    });
  };

  // Find targeted category IDs
  const targetCategoryIds = useMemo(() => {
    if (!activeCategoryId) return null;
    if (activeCategoryChain && activeCategoryChain.length > 0) {
      const targetNode = activeCategoryChain[activeCategoryChain.length - 1];
      return collectSubcategoryIds(targetNode);
    }
    return [activeCategoryId];
  }, [activeCategoryId, activeCategoryChain]);

  // Filtered, Deduplicated & Sorted Products
  const filteredProducts = useMemo(() => {
    const matched = products.filter((prod) => {
      // 1. Filter by Brand (supports brand_id, brand name, and categories owned by the brand)
      if (selectedBrandId !== null) {
        const brandObj = brands.find((b) => b.id === selectedBrandId);
        const brandTarget = (brandObj?.name || "").trim().toLowerCase();
        const prodBrandStr = (prod.brand || "").trim().toLowerCase();
        const matchesBrandId = prod.brand_id === selectedBrandId;
        const matchesBrandName =
          brandTarget &&
          (prodBrandStr === brandTarget ||
            (brandTarget && prodBrandStr.includes(brandTarget)));
        const prodCids =
          Array.isArray(prod.category_ids) && prod.category_ids.length > 0
            ? prod.category_ids
            : prod.category_id
            ? [prod.category_id]
            : [];
        const matchesBrandCategory =
          selectedBrandCategoryIdSet &&
          prodCids.some((cid) => selectedBrandCategoryIdSet.has(cid));

        if (!matchesBrandId && !matchesBrandName && !matchesBrandCategory) {
          return false;
        }
      }

      // 2. Filter by Category / Subcategory (supports primary and multi-linked categories)
      if (targetCategoryIds && targetCategoryIds.length > 0) {
        const prodCids =
          Array.isArray(prod.category_ids) && prod.category_ids.length > 0
            ? prod.category_ids
            : prod.category_id
            ? [prod.category_id]
            : [];
        if (!prodCids.some((cid) => targetCategoryIds.includes(cid))) {
          return false;
        }
      }

      // 3. Search keyword filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = prod.name?.toLowerCase().includes(q);
        const matchModel = prod.model_no?.toLowerCase().includes(q);
        const matchCat = prod.category_name?.toLowerCase().includes(q);
        const matchBrand = prod.brand?.toLowerCase().includes(q);
        const matchTags = prod.tags?.toLowerCase().includes(q);
        if (!matchName && !matchModel && !matchCat && !matchBrand && !matchTags) {
          return false;
        }
      }

      // 4. Price filter
      if (selectedPrices.length > 0 && prod.price !== undefined) {
        const matchesAnyRange = selectedPrices.some((rangeId) => {
          const range = PRICE_RANGES.find((r) => r.id === rangeId);
          if (!range) return false;
          return prod.price >= range.min && prod.price <= range.max;
        });
        if (!matchesAnyRange) return false;
      }

      return true;
    });

    // Deduplicate identical models within the same brand so repeated products/images don't repeat side-by-side
    const seenKeys = new Set();
    const deduped = [];
    for (const prod of matched) {
      const bKey = (prod.brand || String(prod.brand_id || "")).trim().toLowerCase();
      const mKey = " " + getProductModelDisplay(prod).toLowerCase().replace(/\s+/g, " ");
      const sig = `${bKey}::${mKey.trim()}`;
      if (!seenKeys.has(sig)) {
        seenKeys.add(sig);
        deduped.push(prod);
      }
    }

    // Sorting: default is natural alphanumeric ascending (small number first) per brand
    if (sortBy === "model-desc" || sortBy === "name-desc") {
      deduped.sort((a, b) =>
        naturalCollator.compare(getProductModelDisplay(b), getProductModelDisplay(a))
      );
    } else if (sortBy === "featured") {
      deduped.sort(
        (a, b) =>
          (b.is_featured ? 1 : 0) - (a.is_featured ? 1 : 0) || (b.id || 0) - (a.id || 0)
      );
    } else {
      // model-asc / name-asc: keep brand grouping cleanly ordered on All Brands, then small-to-large model no
      deduped.sort((a, b) => {
        if (selectedBrandId === null && sortBy !== "name-asc") {
          const brandDiff = getBrandPriority(a.brand) - getBrandPriority(b.brand);
          if (brandDiff !== 0) return brandDiff;
        }
        return naturalCollator.compare(getProductModelDisplay(a), getProductModelDisplay(b));
      });
    }

    return deduped;
  }, [
    products,
    selectedBrandId,
    brands,
    selectedBrandCategoryIdSet,
    targetCategoryIds,
    searchQuery,
    selectedPrices,
    sortBy,
  ]);

  // Pagination: 10 products per page
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const currentPage = Math.min(Math.max(1, currentPageState), totalPages);
  const paginatedProducts = useMemo(() => {
    const startIdx = (currentPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(startIdx, startIdx + PRODUCTS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const paginationItems = useMemo(
    () => buildPaginationRange(currentPage, totalPages),
    [currentPage, totalPages]
  );

  const handlePageChange = (pageNum) => {
    const clamped = Math.min(Math.max(1, pageNum), totalPages);
    updateUrlFilters({ page: clamped });
    catalogTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Click outside to close search dropdown
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setIsSearchDropdownOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsSearchDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Suggestions for live search dropdown
  const searchSuggestions = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    return products
      .filter((p) => {
        const matchName = p.name?.toLowerCase().includes(q);
        const matchModel = p.model_no?.toLowerCase().includes(q);
        const matchCat = p.category_name?.toLowerCase().includes(q);
        const matchBrand = p.brand?.toLowerCase().includes(q);
        const matchTags = p.tags?.toLowerCase().includes(q);
        return matchName || matchModel || matchCat || matchBrand || matchTags;
      })
      .slice(0, 8);
  }, [products, searchQuery]);

  // Handle selecting an item from the search dropdown
  const handleSelectSuggestion = (p) => {
    const qVal = p.model_no || p.name;
    setSearchQuery(qVal);
    const prodCids =
      Array.isArray(p.category_ids) && p.category_ids.length > 0
        ? p.category_ids
        : p.category_id
        ? [p.category_id]
        : [];
    const overrides = { q: qVal };
    if (selectedBrandId !== null && p.brand_id && p.brand_id !== selectedBrandId) {
      overrides.brandId = null;
    }
    if (
      activeCategoryId !== null &&
      prodCids.length > 0 &&
      !prodCids.some((cid) => targetCategoryIds?.includes(cid))
    ) {
      overrides.categoryId = null;
    }
    updateUrlFilters(overrides);
    setIsSearchDropdownOpen(false);
  };

  // Toggle Price Filter
  const togglePrice = (id) => {
    setSelectedPrices((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  // Recursive Category Item Renderer (inside selected brand, supports unlimited depth)
  const renderCategoryNode = (cat, depth = 0) => {
    const isSelected = activeCategoryId === cat.id;
    const hasChildren = cat.children && cat.children.length > 0;
    const isExpanded = expandedCategories[cat.id] ?? activeAncestorIds.has(cat.id);

    return (
      <li key={cat.id} className="border-b border-gray-100/60 pb-1.5 last:border-b-0">
        <div
          onClick={(e) => {
            e.stopPropagation();
            const willSelect = activeCategoryId !== cat.id;
            updateUrlFilters({ categoryId: willSelect ? cat.id : null });
            if (hasChildren && willSelect) {
              setExpandedCategories((prev) => ({ ...prev, [cat.id]: true }));
            }
          }}
          style={depth > 0 ? { paddingLeft: `${Math.min(depth * 8, 24)}px` } : undefined}
          className="w-full flex items-center justify-between text-left group cursor-pointer transition-colors py-1"
        >
          <span
            className={`capitalize transition-colors leading-[125%] flex items-center gap-1.5 ${
              depth === 0 ? "text-[15px]" : depth === 1 ? "text-[14px]" : "text-[13px]"
            } ${
              isSelected
                ? "text-[#04940B] font-semibold"
                : "text-gray-700 group-hover:text-[#04940B]"
            }`}
            style={{ fontFamily: "'Roboto', sans-serif" }}
          >
            {depth > 0 && <span className="text-gray-300 font-mono text-xs flex-shrink-0">↳</span>}
            <span>{cat.name}</span>
          </span>

          {hasChildren && (
            <button
              type="button"
              onClick={(e) => toggleSubcategoryExpand(cat.id, e)}
              className="p-1 text-gray-400 hover:text-[#04940B] transition-transform flex-shrink-0"
              aria-label="Toggle subcategory"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
              >
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
          )}
        </div>

        {/* Subcategories (Level 2, 3, 4+) */}
        {hasChildren && isExpanded && (
          <ul className="mt-1 space-y-1 pl-2 border-l border-gray-200/80 ml-1.5">
            {cat.children.map((child) => renderCategoryNode(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  // Selected brand name display
  const activeBrandName = useMemo(() => {
    if (selectedBrandId === null) return "All Brands";
    const found = brands.find((b) => b.id === selectedBrandId)?.name;
    return formatBrandName(found) || "Brand";
  }, [selectedBrandId, brands]);

  return (
    <div className="w-full bg-white flex flex-col min-h-screen">
      {/* 1. BANNER SECTION */}
      <section className="w-full flex justify-center bg-[#0C1222] overflow-hidden mt-4 mb-8 md:mb-14">
        <div
          className="w-full max-w-[1745px] h-[200px] sm:h-[260px] md:h-[318.65px] relative flex items-center justify-center bg-cover bg-center overflow-hidden px-4"
          style={{
            backgroundImage: `url('/images/products_banner_clean.jpg')`,
            backgroundPosition: "center 55%",
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#0C1222]/80 via-[#0C1222]/55 to-[#0C1222]/75" />
          <div className="relative z-10 text-center max-w-3xl mx-auto">
            <h1
              className="text-white text-2xl sm:text-4xl md:text-[42px] font-bold leading-tight tracking-tight drop-shadow-md"
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              Commercial Kitchen &amp; Refrigeration Equipment
            </h1>
            <p
              className="text-gray-200 text-xs sm:text-sm md:text-base mt-2 font-normal drop-shadow-xs"
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              Explore professional products across leading brands for hospitality, bakery, café, and foodservice operations.
            </p>
          </div>
        </div>
      </section>

      {/* 3. MAIN CATALOG CONTAINER: Left Categories + Right Product Grid */}
      <section ref={catalogTopRef} className="scroll-mt-24 w-full max-w-[1728px] mx-auto px-4 sm:px-6 lg:px-12 xl:px-[80px] pb-24">
        {/* Mobile Filter Toggle */}
        <div className="lg:hidden flex items-center justify-between mb-6 pb-4 border-b border-gray-200">
          <button
            type="button"
            onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-xl text-sm font-medium text-gray-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </svg>
            Product Categories
          </button>
          <span className="text-sm text-gray-500 font-roboto">
            {filteredProducts.length} items
          </span>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 xl:gap-14 items-start">
          {/* ========================================================= */}
          {/* LEFT SIDEBAR: PRODUCT CATEGORY (STICKY ON DESKTOP)        */}
          {/* ========================================================= */}
          <aside
            className={`w-full lg:w-[320px] flex-shrink-0 lg:sticky lg:top-[120px] lg:self-start lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto lg:pr-2 ${
              mobileFilterOpen ? "block" : "hidden lg:block"
            }`}
          >
            {/* PRODUCT CATEGORY HEADING */}
            <div className="mb-5 flex items-center justify-between border-b border-gray-200 pb-3">
              <h2
                className="font-bold text-[22px] uppercase tracking-normal text-[#323334]"
                style={{ fontFamily: "'Roboto', sans-serif" }}
              >
                PRODUCT CATEGORY
              </h2>
              {(selectedBrandId !== null || activeCategoryId !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    updateUrlFilters({ brandId: null, categoryId: null });
                  }}
                  className="text-xs text-[#04940B] hover:underline font-semibold"
                >
                  Reset
                </button>
              )}
            </div>

            {/* BRAND LIST ACCORDION */}
            <div className="space-y-3">
              {/* "All Brands / All Products" Option */}
              <button
                type="button"
                onClick={() => {
                  updateUrlFilters({ brandId: null, categoryId: null });
                }}
                className={`w-full text-left py-2.5 px-3 rounded-xl text-[16px] font-medium transition-all cursor-pointer flex items-center justify-between border ${
                  selectedBrandId === null
                    ? "bg-[#04940B]/10 text-[#04940B] font-semibold border-[#04940B]/30 shadow-2xs"
                    : "text-gray-700 hover:bg-gray-50 border-transparent"
                }`}
                style={{ fontFamily: "'Roboto', sans-serif" }}
              >
                <span>All Brands &amp; Products</span>
                {selectedBrandId === null && (
                  <span className="w-2 h-2 rounded-full bg-[#04940B]"></span>
                )}
              </button>

              {/* Dynamic Brand items: Clicking a Brand opens its Categories */}
              {brands.map((b) => {
                const isBrandSelected = selectedBrandId === b.id;
                const brandCategories = categoriesByBrand[b.id] || [];

                return (
                  <div
                    key={b.id}
                    className={`rounded-xl border transition-all ${
                      isBrandSelected
                        ? "border-[#04940B]/30 bg-emerald-50/20 shadow-2xs"
                        : "border-gray-200/80 bg-white hover:border-gray-300"
                    }`}
                  >
                    {/* Brand Click Header */}
                    <button
                      type="button"
                      onClick={() => handleBrandClick(b.id)}
                      className="w-full p-3 flex items-center justify-between text-left group cursor-pointer transition-colors"
                    >
                      <span
                        className={`text-[18px] transition-colors leading-[100%] font-medium ${
                          isBrandSelected
                            ? "text-[#04940B] font-bold"
                            : "text-[#323334] group-hover:text-[#04940B]"
                        }`}
                        style={{ fontFamily: "'Roboto', sans-serif" }}
                      >
                        {formatBrandName(b.name)}
                      </span>

                      {/* Expand / Collapse Chevron */}
                      <span
                        className={`transition-transform duration-200 text-gray-400 group-hover:text-[#04940B] ${
                          isBrandSelected ? "text-[#04940B] rotate-180" : ""
                        }`}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="6 9 12 15 18 9"></polyline>
                        </svg>
                      </span>
                    </button>

                    {/* Categories under this Brand (Displayed when Brand is clicked) */}
                    {isBrandSelected && (
                      <div className="px-3 pb-3 pt-1 border-t border-gray-100">
                        {brandCategories.length === 0 ? (
                          <p className="text-xs text-gray-400 italic py-2">
                            No categories added under {formatBrandName(b.name)} yet.
                          </p>
                        ) : (
                          <ul className="space-y-1.5 mt-1">
                            {brandCategories.map((cat) => renderCategoryNode(cat, 0))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

           
          </aside>

          {/* ========================================================= */}
          {/* RIGHT GRID: PRODUCT CARDS CATALOG                         */}
          {/* ========================================================= */}
          <main className="flex-1 w-full">
            {/* Top Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-6 mb-6 border-b border-gray-200 gap-4">
              <div>
                <p className="text-gray-500 text-sm font-roboto flex items-center flex-wrap gap-1.5">
                  <span>
                    Showing{" "}
                    <span className="font-semibold text-gray-900">
                      {filteredProducts.length === 0
                        ? 0
                        : `${(currentPage - 1) * PRODUCTS_PER_PAGE + 1}–${Math.min(
                            currentPage * PRODUCTS_PER_PAGE,
                            filteredProducts.length
                          )}`}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-gray-900">
                      {filteredProducts.length}
                    </span>{" "}
                    product{filteredProducts.length === 1 ? "" : "s"}
                  </span>
                  {selectedBrandId !== null && (
                    <span className="text-[#04940B] font-medium">
                      for {activeBrandName}
                    </span>
                  )}
                  {searchQuery && (
                    <span className="inline-flex items-center gap-1 bg-[#04940B]/10 text-[#04940B] text-xs font-medium px-2 py-0.5 rounded-full ml-1">
                      Filter: &ldquo;{searchQuery}&rdquo;
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          updateUrlFilters({ q: "" });
                        }}
                        className="hover:text-red-500 cursor-pointer ml-0.5 text-xs font-bold leading-none"
                        title="Clear filter"
                      >
                        ×
                      </button>
                    </span>
                  )}
                </p>
              </div>

              {/* Controls: Search Bar with Autocomplete Dropdown + Sort By */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {/* Search Bar with Autocomplete Dropdown */}
                <div ref={searchContainerRef} className="relative w-full sm:w-[260px] md:w-[320px]">
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-gray-400 pointer-events-none">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                      </svg>
                    </span>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsSearchDropdownOpen(true);
                      }}
                      onFocus={() => setIsSearchDropdownOpen(true)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          updateUrlFilters({ q: searchQuery });
                          setIsSearchDropdownOpen(false);
                        }
                      }}
                      placeholder="Search products or model..."
                      className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-gray-200 rounded-lg text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#04940B]/25 focus:border-[#04940B] transition-all shadow-2xs"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          updateUrlFilters({ q: "" });
                          setIsSearchDropdownOpen(false);
                        }}
                        className="absolute right-2.5 text-gray-400 hover:text-gray-600 text-xs w-4 h-4 flex items-center justify-center rounded-full hover:bg-gray-100 cursor-pointer transition-colors"
                        title="Clear search"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Autocomplete / Filter Dropdown */}
                  {isSearchDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-full sm:w-[360px] max-h-[380px] overflow-y-auto bg-white rounded-xl shadow-2xl border border-gray-200 z-50 py-1.5 divide-y divide-gray-100 animate-in fade-in slide-in-from-top-1 duration-150">
                      {searchQuery.trim().length > 0 ? (
                        searchSuggestions.length > 0 ? (
                          <>
                            <div className="px-3.5 py-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                              <span>Matching Products ({searchSuggestions.length})</span>
                              <span className="text-[10px] text-gray-400 font-normal">Click to filter</span>
                            </div>
                            <div className="divide-y divide-gray-50">
                              {searchSuggestions.map((p) => (
                                <div
                                  key={p.id}
                                  onClick={() => handleSelectSuggestion(p)}
                                  className="px-3.5 py-2 hover:bg-emerald-50/70 cursor-pointer flex items-center gap-3 transition-colors group"
                                >
                                  <div className="w-10 h-10 rounded-md bg-gray-50 border border-gray-200/60 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                    {p.image_url ? (
                                      <img
                                        src={p.image_url}
                                        alt={p.name}
                                        className="w-full h-full object-contain"
                                        onError={(e) => {
                                          e.currentTarget.src = "/products/velvet_covered_clean.png";
                                        }}
                                      />
                                    ) : (
                                      <span className="text-gray-300 text-xs">📦</span>
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs sm:text-sm font-bold text-gray-900 truncate group-hover:text-[#04940B] transition-colors">
                                        {p.model_no || p.name}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                      {p.brand && (
                                        <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-1.5 py-0.2 rounded">
                                          {formatBrandName(p.brand)}
                                        </span>
                                      )}
                                      {p.category_name && (
                                        <span className="text-[10px] text-gray-400 truncate max-w-[120px]">
                                          {p.category_name}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <Link
                                    href={`/products/${p.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    title="View full details"
                                    className="p-1 text-gray-400 hover:text-[#04940B] hover:bg-white rounded border border-transparent hover:border-gray-200 transition-colors flex-shrink-0"
                                  >
                                    <svg
                                      width="14"
                                      height="14"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                    >
                                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                      <polyline points="15 3 21 3 21 9"></polyline>
                                      <line x1="10" y1="14" x2="21" y2="3"></line>
                                    </svg>
                                  </Link>
                                </div>
                              ))}
                            </div>
                            <div className="px-3.5 pt-2 pb-1 flex items-center justify-between text-xs text-gray-500 bg-gray-50/70">
                              <span className="text-[11px]">Filtering product grid in real-time</span>
                              <button
                                type="button"
                                onClick={() => setIsSearchDropdownOpen(false)}
                                className="text-[#04940B] hover:underline font-medium text-xs cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="px-4 py-6 text-center text-gray-500">
                            <p className="text-xs font-semibold text-gray-700">No matching products found</p>
                            <p className="text-[11px] text-gray-400 mt-1">
                              No product matches &ldquo;{searchQuery}&rdquo;
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery("");
                                updateUrlFilters({ q: "" });
                                setIsSearchDropdownOpen(false);
                              }}
                              className="mt-2 text-xs font-medium text-[#04940B] hover:underline cursor-pointer"
                            >
                              Clear search
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="px-3.5 py-3 text-xs text-gray-500">
                          <p className="font-semibold text-gray-700 mb-0.5">Quick Product Filter</p>
                          <p className="text-[11px] text-gray-400 mb-2.5">
                            Type any model number, product name, brand, or category.
                          </p>
                          {products.length > 0 && (
                            <div>
                              <span className="text-[10px] uppercase font-semibold text-gray-400 tracking-wider">
                                Suggestions:
                              </span>
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {products.slice(0, 6).map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => handleSelectSuggestion(p)}
                                    className="text-[11px] font-medium bg-gray-100 hover:bg-emerald-50 hover:text-[#04940B] text-gray-700 px-2 py-0.5 rounded-full transition-colors cursor-pointer"
                                  >
                                    {p.model_no || p.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Sort By Dropdown */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs sm:text-sm text-gray-500 font-roboto whitespace-nowrap">
                    Sort by:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => updateUrlFilters({ sort: e.target.value })}
                    className="text-xs sm:text-sm font-medium bg-white border border-gray-200 rounded-lg px-2.5 py-2 text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#04940B]/25 focus:border-[#04940B] cursor-pointer shadow-2xs"
                  >
                    <option value="model-asc">Model No (Small to Large)</option>
                    <option value="model-desc">Model No (Large to Small)</option>
                    <option value="featured">Featured / Newest</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Loading State (prevents blank space above footer on cold load) */}
            {loading && products.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6 xl:gap-8 justify-items-center min-h-[520px]">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-full max-w-[389px] h-[499px] bg-gray-100 rounded-[12px] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="w-full py-20 text-center bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                <p className="text-lg font-medium text-gray-700 mb-2 font-roboto">
                  No products found matching your filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedPrices([]);
                    updateUrlFilters({ brandId: null, categoryId: null, q: "" });
                  }}
                  className="text-sm font-semibold text-[#04940B] hover:underline cursor-pointer"
                >
                  Reset all filters
                </button>
              </div>
            ) : null}

            {/* PRODUCT CARDS GRID (10 products per page) */}
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6 xl:gap-8 justify-items-center">
              {paginatedProducts.map((product) => {
                const displayModel = getProductModelDisplay(product);
                return (
                  <div
                    key={product.id}
                    className="w-full max-w-[389px] h-[499px] bg-[#FFFFFF] rounded-[12px] border border-[#BBBBBB] p-4 sm:p-5 flex flex-col justify-between relative shadow-xs hover:shadow-lg transition-all duration-300 overflow-hidden"
                  >
                    {/* Product Image */}
                    <Link
                      href={`/products/${product.id}`}
                      onClick={() => updateUrlFilters({ q: searchQuery })}
                      className="w-full h-[320px] flex items-center justify-center mx-auto overflow-hidden my-auto p-2 cursor-pointer group"
                    >
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={displayModel}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-xs"
                          onError={(e) => {
                            e.currentTarget.src = "/products/velvet_covered_clean.png";
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-50 rounded-lg text-gray-300">
                          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                            <circle cx="8.5" cy="8.5" r="1.5"></circle>
                            <polyline points="21 15 16 10 5 21"></polyline>
                          </svg>
                        </div>
                      )}
                    </Link>

                    {/* Product Name & Action Buttons Container */}
                    <div className="w-full space-y-3 pt-1">
                      <Link
                        href={`/products/${product.id}`}
                        onClick={() => updateUrlFilters({ q: searchQuery })}
                        className="block cursor-pointer group"
                      >
                        <h3
                          className="font-bold text-[20px] sm:text-[22px] text-[#323334] group-hover:text-[#04940B] transition-colors leading-[120%] line-clamp-1"
                          style={{ fontFamily: "'Roboto', sans-serif" }}
                          title={displayModel}
                        >
                          {displayModel}
                        </h3>
                        {product.brand && (
                          <span className="text-xs text-gray-400 font-medium uppercase tracking-wider block mt-1">
                            {formatBrandName(product.brand)}
                          </span>
                        )}
                      </Link>

                      {/* Action Buttons: Add to Cart + Request a Quote */}
                      <div className="w-full grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => addToCart(product, 1)}
                          className="w-full h-[40px] px-2 rounded-[60px] bg-[#04940B] hover:bg-[#037A09] active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="flex-shrink-0"
                          >
                            <circle cx="9" cy="21" r="1"></circle>
                            <circle cx="20" cy="21" r="1"></circle>
                            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                          </svg>
                          <span
                            className="text-[#FFFFFF] text-[12px] sm:text-[13px] font-medium leading-none whitespace-nowrap"
                            style={{ fontFamily: "'Poppins', sans-serif" }}
                          >
                            Add to Cart
                          </span>
                        </button>

                        <Link
                          href={`/products/${product.id}`}
                          onClick={() => updateUrlFilters({ q: searchQuery })}
                          className="w-full h-[40px] px-2 rounded-[60px] border border-[#04940B] text-[#04940B] hover:bg-[#04940B]/5 active:scale-[0.98] transition-all flex items-center justify-center cursor-pointer shadow-xs"
                        >
                          <span
                            className="text-[12px] sm:text-[13px] font-medium leading-none whitespace-nowrap"
                            style={{ fontFamily: "'Poppins', sans-serif" }}
                          >
                            Request a Quote
                          </span>
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PAGINATION CONTROLS */}
            {filteredProducts.length > PRODUCTS_PER_PAGE && (
              <div className="mt-10 pt-6 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-gray-500 font-roboto">
                  Page <span className="font-semibold text-gray-900">{currentPage}</span> of{" "}
                  <span className="font-semibold text-gray-900">{totalPages}</span>
                </p>

                <div className="flex items-center flex-wrap justify-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-[#04940B] hover:text-[#04940B] disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                  >
                    ← Prev
                  </button>

                  {paginationItems.map((item) =>
                    typeof item === "string" ? (
                      <span key={item} className="px-2 text-gray-400 text-sm select-none">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handlePageChange(item)}
                        aria-current={item === currentPage ? "page" : undefined}
                        className={`w-9 h-9 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer border ${
                          item === currentPage
                            ? "bg-[#04940B] text-white border-[#04940B] shadow-xs"
                            : "bg-white text-gray-700 border-gray-200 hover:border-[#04940B] hover:text-[#04940B]"
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-[#04940B] hover:text-[#04940B] disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </section>
    </div>
  );
}
