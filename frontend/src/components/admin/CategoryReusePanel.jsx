"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export default function CategoryReusePanel(props) {
  if (!props.targetCategoryId) return null;
  return <CategoryReusePanelInner key={props.targetCategoryId} {...props} />;
}

function CategoryReusePanelInner({
  targetCategoryId,
  targetCategoryName = "",
  targetCategoryPath = "",
  onLinkedSuccess,
  compactWhenNoExactMatch = false,
}) {
  const [activeTab, setActiveTab] = useState("search"); // "search" | "category"
  const [sources, setSources] = useState([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [includeOtherBrands, setIncludeOtherBrands] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [isExpanded, setIsExpanded] = useState(!compactWhenNoExactMatch);

  // Global alphabetical product search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchTotalMatched, setSearchTotalMatched] = useState(0);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [selectedSearchMap, setSelectedSearchMap] = useState({});

  // Selective category product picking state
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [previewProducts, setPreviewProducts] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState([]);
  const [previewFilter, setPreviewFilter] = useState("");

  // Linking action state
  const [linking, setLinking] = useState(false);
  const [resultMsg, setResultMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // 1. Load populated source categories when targetCategoryId changes
  useEffect(() => {
    if (!targetCategoryId) return;

    let cancelled = false;
    async function loadSources() {
      setLoadingSources(true);
      setShowProductPicker(false);
      setPreviewProducts([]);
      try {
        const res = await fetch(
          `/api/admin/categories/${targetCategoryId}/reusable-sources?include_other_brands=${includeOtherBrands}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        const list = data.sources || [];
        setSources(list);

        if (list.length > 0) {
          setSelectedSourceId(String(list[0].id));
          const hasCloseMatch =
            list[0].match_type === "exact" || list[0].match_type === "similar";
          setIsExpanded(!compactWhenNoExactMatch || hasCloseMatch);
        } else {
          setSelectedSourceId("");
          setIsExpanded(!compactWhenNoExactMatch);
        }
      } catch (err) {
        console.error("Failed to load reusable sources:", err);
      } finally {
        if (!cancelled) setLoadingSources(false);
      }
    }

    loadSources();
    return () => {
      cancelled = true;
    };
  }, [targetCategoryId, includeOtherBrands, compactWhenNoExactMatch]);

  // 2. Global alphabetical product search (debounced)
  const fetchGlobalSearch = useCallback(
    async (query, signal) => {
      if (!targetCategoryId) return;
      setLoadingSearch(true);
      try {
        const params = new URLSearchParams({
          q: query.trim(),
          include_other_brands: String(includeOtherBrands),
          limit: "60",
        });
        const res = await fetch(
          `/api/admin/categories/${targetCategoryId}/search-reusable-products?${params.toString()}`,
          { signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        setSearchResults(data.products || []);
        setSearchTotalMatched(Number(data.total_matched || 0));
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Failed to search reusable products:", err);
        }
      } finally {
        if (!signal?.aborted) setLoadingSearch(false);
      }
    },
    [targetCategoryId, includeOtherBrands]
  );

  useEffect(() => {
    if (!targetCategoryId || !isExpanded || activeTab !== "search") return;

    const controller = new AbortController();
    const delay = searchQuery.trim() ? 200 : 0;
    const timer = setTimeout(() => {
      fetchGlobalSearch(searchQuery, controller.signal);
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [targetCategoryId, isExpanded, activeTab, searchQuery, includeOtherBrands, fetchGlobalSearch]);

  // 3. Load product list preview when user opens the category product picker or changes source
  useEffect(() => {
    if (!showProductPicker || !selectedSourceId || !targetCategoryId) return;

    let cancelled = false;
    async function loadPreview() {
      setLoadingPreview(true);
      try {
        const res = await fetch(
          `/api/admin/categories/${selectedSourceId}/products-preview?target_category_id=${targetCategoryId}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        const items = data.products || [];
        setPreviewProducts(items);
        const notYetLinked = items.filter((p) => !p.already_in_target).map((p) => p.id);
        setSelectedProductIds(notYetLinked.length > 0 ? notYetLinked : items.map((p) => p.id));
      } catch (err) {
        console.error("Failed to preview source products:", err);
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }

    loadPreview();
    return () => {
      cancelled = true;
    };
  }, [showProductPicker, selectedSourceId, targetCategoryId]);

  const selectedSource = useMemo(() => {
    return sources.find((s) => String(s.id) === String(selectedSourceId)) || null;
  }, [sources, selectedSourceId]);

  const filteredPreviewProducts = useMemo(() => {
    const q = previewFilter.trim().toLowerCase();
    if (!q) return previewProducts;
    return previewProducts.filter(
      (p) =>
        (p.model_no || "").toLowerCase().includes(q) ||
        (p.name || "").toLowerCase().includes(q)
    );
  }, [previewProducts, previewFilter]);

  const selectedSearchList = useMemo(
    () => Object.values(selectedSearchMap),
    [selectedSearchMap]
  );

  const toggleSearchProduct = (prod) => {
    if (prod.already_in_target) return;
    setSelectedSearchMap((prev) => {
      const next = { ...prev };
      if (next[prod.id]) {
        delete next[prod.id];
      } else {
        next[prod.id] = prod;
      }
      return next;
    });
  };

  const toggleProductCheck = (pid) => {
    setSelectedProductIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const handleLinkFromSearch = async () => {
    const productIds = selectedSearchList.map((p) => p.id);
    if (!targetCategoryId || productIds.length === 0) {
      setErrorMsg("Please select at least one product to link.");
      return;
    }

    setLinking(true);
    setErrorMsg("");
    setResultMsg("");
    try {
      const res = await fetch(`/api/admin/categories/${targetCategoryId}/link-products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_category_id: null,
          product_ids: productIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to link products");
      }

      setResultMsg(data.message || "Selected products linked successfully!");
      setSelectedSearchMap({});
      await fetchGlobalSearch(searchQuery);
      if (onLinkedSuccess) onLinkedSuccess(data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLinking(false);
    }
  };

  const handleLinkProducts = async (onlySelected = false) => {
    if (!targetCategoryId || !selectedSourceId) return;
    if (onlySelected && selectedProductIds.length === 0) {
      setErrorMsg("Please select at least one product to link.");
      return;
    }

    setLinking(true);
    setErrorMsg("");
    setResultMsg("");
    try {
      const res = await fetch(`/api/admin/categories/${targetCategoryId}/link-products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_category_id: Number(selectedSourceId),
          product_ids: onlySelected ? selectedProductIds : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to link products");
      }

      setResultMsg(data.message || "Products linked successfully!");
      if (showProductPicker) {
        const prevRes = await fetch(
          `/api/admin/categories/${selectedSourceId}/products-preview?target_category_id=${targetCategoryId}`
        );
        if (prevRes.ok) {
          const prevData = await prevRes.json();
          setPreviewProducts(prevData.products || []);
        }
      }
      if (onLinkedSuccess) onLinkedSuccess(data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLinking(false);
    }
  };

  if (!targetCategoryId) return null;

  const exactMatches = sources.filter((s) => s.match_type === "exact");
  const hasExact = exactMatches.length > 0;

  return (
    <div className="bg-gradient-to-br from-emerald-50/70 via-white to-blue-50/50 border border-emerald-200 rounded-2xl p-5 shadow-xs space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="text-lg leading-none mt-0.5">📋</span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-gray-900 text-sm">
                Reuse Existing Products {targetCategoryName ? `for "${targetCategoryName}"` : ""}
              </h4>
              {hasExact && (
                <button
                  type="button"
                  onClick={() => {
                    setIsExpanded(true);
                    setActiveTab("category");
                  }}
                  className="text-[10px] font-bold uppercase tracking-wider bg-[#04940B] hover:bg-[#037A09] text-white px-2.5 py-0.5 rounded-full transition cursor-pointer"
                  title="Switch to Copy From Category tab to link from the matching category"
                >
                  ★ Matching Category Found
                </button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {targetCategoryPath
                ? `Search any existing product alphabetically or copy from another category into ${targetCategoryPath} — or add a brand-new product below.`
                : "Search existing products alphabetically or copy from another category in 1 click without creating duplicates."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="text-xs font-semibold text-[#04940B] hover:underline whitespace-nowrap self-start sm:self-center cursor-pointer"
        >
          {isExpanded ? "Hide Reuse Options" : "Search & Link Existing Products"}
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-3 pt-1">
          {/* Mode Switcher + Brand Scope */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-100 pb-2.5">
            <div className="inline-flex rounded-xl bg-gray-100/90 p-1 gap-1 self-start">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("search");
                  setErrorMsg("");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === "search"
                    ? "bg-white text-[#04940B] shadow-xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                🔍 Search Any Product
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("category");
                  setErrorMsg("");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "category"
                    ? "bg-white text-[#04940B] shadow-xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <span>📁 Copy From Category</span>
                {sources.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-[#04940B] font-bold">
                    {sources.length}
                  </span>
                )}
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeOtherBrands}
                onChange={(e) => setIncludeOtherBrands(e.target.checked)}
                className="rounded text-[#04940B] focus:ring-[#04940B]"
              />
              <span>Include other brands</span>
            </label>
          </div>

          {/* ================================================= */}
          {/* TAB 1: GLOBAL ALPHABETICAL PRODUCT SEARCH         */}
          {/* ================================================= */}
          {activeTab === "search" && (
            <div className="space-y-3">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setErrorMsg("");
                  }}
                  placeholder="Type starting letters, model no, or name (e.g. H, HRW, Prodigy)..."
                  className="w-full pl-9 pr-9 py-2.5 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#04940B]"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">
                  🔍
                </span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-xs font-bold cursor-pointer"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Selected items basket across multiple searches */}
              {selectedSearchList.length > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-emerald-900 mr-1">
                      Selected ({selectedSearchList.length}):
                    </span>
                    {selectedSearchList.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 bg-white border border-emerald-200 text-emerald-900 text-[11px] font-medium px-2 py-0.5 rounded-full"
                      >
                        <span className="truncate max-w-[160px]">
                          {item.model_no || item.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleSearchProduct(item)}
                          className="text-emerald-600 hover:text-red-600 font-bold cursor-pointer"
                          title="Remove from selection"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSelectedSearchMap({})}
                      className="text-[11px] text-gray-500 hover:text-red-600 underline ml-1 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={linking}
                    onClick={handleLinkFromSearch}
                    className="bg-[#04940B] hover:bg-[#037A09] text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap self-end sm:self-center"
                  >
                    {linking
                      ? "Linking..."
                      : `Link ${selectedSearchList.length} Selected Product(s) Here`}
                  </button>
                </div>
              )}

              {/* Search results grid */}
              <div className="bg-white border border-gray-200 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-gray-500 pb-1.5 border-b border-gray-100">
                  <span>
                    {loadingSearch ? (
                      "Searching catalog..."
                    ) : searchQuery.trim() ? (
                      <>
                        Showing <strong>{searchResults.length}</strong> of{" "}
                        <strong>{searchTotalMatched}</strong> match(es) for &ldquo;
                        {searchQuery.trim()}&rdquo;{" "}
                        <span className="text-gray-400">(starts-with prioritized)</span>
                      </>
                    ) : (
                      <>
                        Alphabetical catalog: showing <strong>{searchResults.length}</strong> of{" "}
                        <strong>{searchTotalMatched}</strong> existing product(s) — type letters
                        above to filter
                      </>
                    )}
                  </span>
                </div>

                {loadingSearch && searchResults.length === 0 ? (
                  <p className="text-xs text-gray-400 py-6 text-center">
                    Loading existing products...
                  </p>
                ) : searchResults.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-xs text-gray-600 font-medium">
                      {searchQuery.trim()
                        ? `No existing products found matching "${searchQuery.trim()}".`
                        : "No existing products found in this brand yet."}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Scroll down to add it as a new product in{" "}
                      <strong>{targetCategoryName || "this category"}</strong>.
                    </p>
                    {!includeOtherBrands && (
                      <button
                        type="button"
                        onClick={() => setIncludeOtherBrands(true)}
                        className="text-xs font-semibold text-[#04940B] hover:underline cursor-pointer"
                      >
                        Check other brands too →
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                    {searchResults.map((prod) => {
                      const isLinked = Boolean(prod.already_in_target);
                      const isChecked = isLinked || Boolean(selectedSearchMap[prod.id]);

                      return (
                        <label
                          key={prod.id}
                          className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs transition ${
                            isLinked
                              ? "border-emerald-200 bg-emerald-50/40 opacity-80 cursor-default"
                              : isChecked
                              ? "border-[#04940B] bg-emerald-50/60 cursor-pointer"
                              : "border-gray-200 hover:bg-gray-50 cursor-pointer"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isLinked}
                            onChange={() => toggleSearchProduct(prod)}
                            className="rounded text-[#04940B] focus:ring-[#04940B] disabled:opacity-60"
                          />
                          {prod.image_url ? (
                            <img
                              src={prod.image_url}
                              alt={prod.model_no || prod.name}
                              className="w-9 h-9 object-contain rounded bg-white border border-gray-100 flex-shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded bg-gray-100 border border-gray-200 flex items-center justify-center text-[10px] text-gray-400 flex-shrink-0">
                              IMG
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-gray-800 truncate">
                              {prod.model_no || prod.name}
                            </div>
                            {prod.name && prod.name !== prod.model_no && (
                              <div className="text-[11px] text-gray-500 truncate">{prod.name}</div>
                            )}
                            {(prod.category_path || (includeOtherBrands && prod.brand)) && (
                              <div className="text-[10px] text-gray-400 truncate mt-0.5">
                                {includeOtherBrands && prod.brand ? `[${prod.brand}] ` : ""}
                                {prod.category_path}
                              </div>
                            )}
                          </div>
                          {isLinked && (
                            <span className="text-[10px] bg-emerald-100 text-[#04940B] font-semibold px-1.5 py-0.5 rounded flex-shrink-0">
                              Linked
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* TAB 2: COPY / LINK FROM EXISTING CATEGORY         */}
          {/* ================================================= */}
          {activeTab === "category" && (
            <>
              {loadingSources ? (
                <p className="text-xs text-gray-500 py-2">Checking existing categories...</p>
              ) : sources.length === 0 ? (
                <div className="text-xs text-gray-500 bg-white/80 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2">
                  <span>No populated categories found in this brand yet.</span>
                  {!includeOtherBrands && (
                    <button
                      type="button"
                      onClick={() => setIncludeOtherBrands(true)}
                      className="text-[#04940B] font-semibold hover:underline cursor-pointer"
                    >
                      Include other brands
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-end">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                        Copy / Link Products From Existing Category:
                      </label>
                      <select
                        value={selectedSourceId}
                        onChange={(e) => {
                          setSelectedSourceId(e.target.value);
                          setResultMsg("");
                          setErrorMsg("");
                        }}
                        className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#04940B]"
                      >
                        {sources.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.match_type === "exact"
                              ? "★ EXACT MATCH: "
                              : s.match_type === "similar"
                              ? "• Similar: "
                              : ""}
                            {includeOtherBrands ? `[${s.brand_name}] ` : ""}
                            {s.full_path} ({s.product_count} products)
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedSource && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={linking}
                          onClick={() => handleLinkProducts(false)}
                          className="bg-[#04940B] hover:bg-[#037A09] text-white font-semibold px-4 py-2.5 rounded-xl text-xs shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {linking
                            ? "Linking..."
                            : `Link All ${selectedSource.product_count} Products Here`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowProductPicker((v) => !v)}
                          className="bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 font-semibold px-3.5 py-2.5 rounded-xl text-xs transition cursor-pointer whitespace-nowrap"
                        >
                          {showProductPicker ? "Hide Product List" : "Select Specific Products..."}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Optional Product Subset Picker */}
                  {showProductPicker && selectedSource && (
                    <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-100">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-gray-800">
                            Select products from {selectedSource.name} ({selectedProductIds.length}/
                            {previewProducts.length} selected)
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds(previewProducts.map((p) => p.id))}
                            className="text-[11px] text-[#04940B] hover:underline font-medium cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-gray-300">|</span>
                          <button
                            type="button"
                            onClick={() => setSelectedProductIds([])}
                            className="text-[11px] text-gray-500 hover:underline font-medium cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder="Filter model or name..."
                          value={previewFilter}
                          onChange={(e) => setPreviewFilter(e.target.value)}
                          className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#04940B]"
                        />
                      </div>

                      {loadingPreview ? (
                        <p className="text-xs text-gray-400 py-4 text-center">
                          Loading products...
                        </p>
                      ) : filteredPreviewProducts.length === 0 ? (
                        <p className="text-xs text-gray-400 py-4 text-center">
                          No matching products.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                          {filteredPreviewProducts.map((prod) => {
                            const isChecked = selectedProductIds.includes(prod.id);
                            return (
                              <label
                                key={prod.id}
                                className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition ${
                                  isChecked
                                    ? "border-emerald-300 bg-emerald-50/40"
                                    : "border-gray-200 hover:bg-gray-50"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleProductCheck(prod.id)}
                                  className="rounded text-[#04940B] focus:ring-[#04940B]"
                                />
                                {prod.image_url && (
                                  <img
                                    src={prod.image_url}
                                    alt={prod.model_no}
                                    className="w-8 h-8 object-contain rounded bg-white border border-gray-100 flex-shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-gray-800 truncate">
                                    {prod.model_no || prod.name}
                                  </div>
                                  {prod.name && prod.name !== prod.model_no && (
                                    <div className="text-[11px] text-gray-500 truncate">
                                      {prod.name}
                                    </div>
                                  )}
                                </div>
                                {prod.already_in_target && (
                                  <span className="text-[10px] bg-emerald-100 text-[#04940B] font-semibold px-1.5 py-0.5 rounded flex-shrink-0">
                                    Linked
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          disabled={linking || selectedProductIds.length === 0}
                          onClick={() => handleLinkProducts(true)}
                          className="bg-[#04940B] hover:bg-[#037A09] text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          {linking
                            ? "Linking..."
                            : `Link ${selectedProductIds.length} Selected Product(s)`}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {errorMsg && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {resultMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-[#04940B] rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
              <span>✓ {resultMsg}</span>
              <span className="text-[11px] font-normal text-emerald-700">
                Need extra products only for this category? Add them below!
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
