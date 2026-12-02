"use client";

import { useEffect, useState, useMemo } from "react";

export default function CategoryReusePanel({
  targetCategoryId,
  targetCategoryName = "",
  targetCategoryPath = "",
  onLinkedSuccess,
  compactWhenNoExactMatch = false,
}) {
  const [sources, setSources] = useState([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [includeOtherBrands, setIncludeOtherBrands] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);

  // Selective product picking state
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
      setErrorMsg("");
      setResultMsg("");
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
          setIsExpanded(false);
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

  // 2. Load product list preview when user opens the product picker or changes source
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
        // Pre-check all items that aren't already in target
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

  const toggleProductCheck = (pid) => {
    setSelectedProductIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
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
        // Refresh preview badges so newly linked items show as Already Linked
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

  if (!loadingSources && sources.length === 0 && compactWhenNoExactMatch) {
    return null;
  }

  const exactMatches = sources.filter((s) => s.match_type === "exact");
  const hasExact = exactMatches.length > 0;

  return (
    <div className="bg-gradient-to-br from-emerald-50/70 via-white to-blue-50/50 border border-emerald-200 rounded-2xl p-5 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="text-lg leading-none mt-0.5">📋</span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-gray-900 text-sm">
                Reuse Existing Products {targetCategoryName ? `for "${targetCategoryName}"` : ""}
              </h4>
              {hasExact && (
                <span className="text-[10px] font-bold uppercase tracking-wider bg-[#04940B] text-white px-2 py-0.5 rounded-full">
                  Matching Category Found
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {targetCategoryPath
                ? `Link products from another category directly into ${targetCategoryPath} — no manual re-entry needed, and you can still add extra category-specific products below.`
                : "Link existing products from another category in 1 click without creating duplicates."}
            </p>
          </div>
        </div>

        {compactWhenNoExactMatch && sources.length > 0 && (
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="text-xs font-semibold text-[#04940B] hover:underline whitespace-nowrap self-start sm:self-center cursor-pointer"
          >
            {isExpanded ? "Hide Reuse Options" : `Browse ${sources.length} Existing Categories`}
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="space-y-3 pt-1">
          {loadingSources ? (
            <p className="text-xs text-gray-500 py-2">Checking existing categories...</p>
          ) : sources.length === 0 ? (
            <div className="text-xs text-gray-500 bg-white/80 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <span>No populated categories found in this brand yet.</span>
              <label className="flex items-center gap-1.5 text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOtherBrands}
                  onChange={(e) => setIncludeOtherBrands(e.target.checked)}
                  className="rounded text-[#04940B]"
                />
                <span>Include other brands</span>
              </label>
            </div>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-end">
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-gray-700">
                      Copy / Link Products From Existing Category:
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-gray-500 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeOtherBrands}
                        onChange={(e) => setIncludeOtherBrands(e.target.checked)}
                        className="rounded text-[#04940B]"
                      />
                      <span>Include other brands</span>
                    </label>
                  </div>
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

              {/* Optional Product Subset Picker (e.g. pick 21 out of 25) */}
              {showProductPicker && selectedSource && (
                <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-800">
                        Select products from {selectedSource.name} ({selectedProductIds.length}/{previewProducts.length} selected)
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
                    <p className="text-xs text-gray-400 py-4 text-center">Loading products...</p>
                  ) : filteredPreviewProducts.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center">No matching products.</p>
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
                                <div className="text-[11px] text-gray-500 truncate">{prod.name}</div>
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
