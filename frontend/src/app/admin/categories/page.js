"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import CategoryReusePanel from "@/components/admin/CategoryReusePanel";

export default function CategoriesPage() {
  const searchParams = useSearchParams();
  const initialBrandId = searchParams.get("brandId");

  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState(
    initialBrandId ? Number(initialBrandId) : null
  );
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // New Category Form state
  const [mainName, setMainName] = useState("");
  const [capacityNote, setCapacityNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Quick subcategory modal/inline state
  const [addingSubUnder, setAddingSubUnder] = useState(null); // Category object
  const [subName, setSubName] = useState("");
  const [subCapacityNote, setSubCapacityNote] = useState("");

  // Expand/collapse state for categories with subcategories
  const [expandedCategoryIds, setExpandedCategoryIds] = useState({});

  const toggleCategoryExpand = (catId) => {
    setExpandedCategoryIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  // Edit state
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editCapacity, setEditCapacity] = useState("");

  // Move Brand Modal state
  const [movingCategory, setMovingCategory] = useState(null);
  const [targetMoveBrandId, setTargetMoveBrandId] = useState("");
  const [movingBrandLoading, setMovingBrandLoading] = useState(false);

  // Reuse / Link Products Modal state
  const [reuseCategory, setReuseCategory] = useState(null);

  const loadBrands = async () => {
    try {
      const res = await fetch("/api/admin/brands");
      if (res.ok) {
        const data = await res.json();
        const list = data.brands || [];
        setBrands(list);
        if (!selectedBrandId && list.length > 0) {
          setSelectedBrandId(list[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadCategories = async (brandId) => {
    if (!brandId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/categories?brand_id=${brandId}&as_tree=true`);
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBrands();
  }, []);

  useEffect(() => {
    if (selectedBrandId) {
      loadCategories(selectedBrandId);
    }
  }, [selectedBrandId]);

  const handleAddMainCategory = async (e) => {
    e.preventDefault();
    if (!mainName.trim() || !selectedBrandId) return;

    setError("");
    setSuccessMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand_id: selectedBrandId,
          name: mainName.trim(),
          capacity_note: capacityNote.trim(),
          parent_id: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || "Failed to add category");

      setMainName("");
      setCapacityNote("");
      setSuccessMsg("Main category added successfully!");
      setTimeout(() => setSuccessMsg(""), 3500);
      await loadCategories(selectedBrandId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSubcategory = async (e) => {
    e.preventDefault();
    if (!subName.trim() || !addingSubUnder) return;

    setError("");
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand_id: addingSubUnder.brand_id,
          parent_id: addingSubUnder.id,
          name: subName.trim(),
          capacity_note: subCapacityNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || "Failed to add subcategory");

      const parentId = addingSubUnder.id;
      const parentName = addingSubUnder.name;
      setAddingSubUnder(null);
      setSubName("");
      setSubCapacityNote("");
      setExpandedCategoryIds((prev) => ({ ...prev, [parentId]: true }));
      setSuccessMsg(`Subcategory added under ${parentName}!`);
      setTimeout(() => setSuccessMsg(""), 3500);
      await loadCategories(selectedBrandId);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleStartEdit = (cat) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditCapacity(cat.capacity_note || "");
  };

  const handleSaveEdit = async (id) => {
    if (!editName.trim()) return;

    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          capacity_note: editCapacity.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to update category");

      setEditingId(null);
      await loadCategories(selectedBrandId);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDelete = async (id, catName) => {
    if (
      !confirm(
        `Delete "${catName}"? Warning: All subcategories and sub-subcategories inside it will also be permanently deleted!`
      )
    )
      return;

    try {
      const res = await fetch(`/api/admin/categories/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete category");
      await loadCategories(selectedBrandId);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleOpenMoveBrand = (cat) => {
    setMovingCategory(cat);
    const availableBrands = brands.filter((b) => Number(b.id) !== Number(cat.brand_id));
    if (availableBrands.length > 0) {
      setTargetMoveBrandId(String(availableBrands[0].id));
    } else {
      setTargetMoveBrandId("");
    }
  };

  const handleExecuteMoveBrand = async (e) => {
    e.preventDefault();
    if (!movingCategory || !targetMoveBrandId) return;

    setMovingBrandLoading(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await fetch(`/api/admin/categories/${movingCategory.id}/move-brand`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_brand_id: Number(targetMoveBrandId) }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to move category");
      }
      setSuccessMsg(data.message || "Moved category successfully!");
      setMovingCategory(null);
      await loadCategories(selectedBrandId);
    } catch (err) {
      alert(err.message);
    } finally {
      setMovingBrandLoading(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!selectedBrandId) return;
    try {
      const res = await fetch(`/api/admin/brands/${selectedBrandId}/seed-defaults`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to seed categories");
      setSuccessMsg(data.message);
      setTimeout(() => setSuccessMsg(""), 3500);
      await loadCategories(selectedBrandId);
    } catch (err) {
      alert(err.message);
    }
  };

  const selectedBrand = useMemo(() => {
    return brands.find((b) => b.id === selectedBrandId);
  }, [brands, selectedBrandId]);

  // Recursive Tree Node Renderer
  const renderCategoryNode = (cat, depth = 1) => {
    const isLevel1 = depth === 1;
    const isLevel2 = depth === 2;
    const isLevel3 = depth === 3;
    const hasChildren = cat.children && cat.children.length > 0;
    const isExpanded = !!expandedCategoryIds[cat.id];

    const levelBadge = isLevel1
      ? "Level 1: Main Category"
      : isLevel2
      ? "Level 2: Subcategory"
      : isLevel3
      ? "Level 3: Sub-subcategory"
      : `Level ${depth}: Subcategory`;

    const badgeColor = isLevel1
      ? "bg-emerald-50 text-[#04940B] border-emerald-200"
      : isLevel2
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : isLevel3
      ? "bg-purple-50 text-purple-700 border-purple-200"
      : "bg-amber-50 text-amber-700 border-amber-200";

    const rowBgClass = isLevel1
      ? "bg-white"
      : isLevel2
      ? "bg-gray-50/50"
      : isLevel3
      ? "bg-gray-100/50"
      : "bg-gray-100/80";

    const indentPx = 16 + (depth - 1) * 24;

    return (
      <div key={cat.id} className="border-b border-gray-100 last:border-b-0">
        <div
          onClick={() => {
            if (hasChildren) {
              toggleCategoryExpand(cat.id);
            }
          }}
          style={{ paddingLeft: `${indentPx}px` }}
          className={`py-3.5 pr-4 sm:pr-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${rowBgClass} ${
            hasChildren ? "cursor-pointer hover:bg-gray-50/80 transition-colors" : ""
          }`}
        >
          {editingId === cat.id ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Category Name"
                className="flex-1 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#04940B]"
              />
              <input
                type="text"
                value={editCapacity}
                onChange={(e) => setEditCapacity(e.target.value)}
                placeholder="Capacity Note (optional)"
                className="w-full sm:w-48 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSaveEdit(cat.id)}
                  className="px-3 py-1.5 bg-[#04940B] text-white text-xs font-semibold rounded-lg hover:bg-[#037A09]"
                >
                  Save
                </button>
                <button
                  onClick={() => setEditingId(null)}
                  className="px-3 py-1.5 bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Chevron icon indicator for expandable categories */}
                {hasChildren ? (
                  <span
                    className={`text-gray-500 transition-transform duration-200 inline-flex items-center justify-center w-5 h-5 rounded hover:bg-gray-200/60 ${
                      isExpanded ? "rotate-90 text-[#04940B]" : ""
                    }`}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                  </span>
                ) : depth > 1 ? (
                  <span className="text-gray-300 font-mono text-xs select-none pl-1">
                    {depth === 2 ? "↳" : "└──"}
                  </span>
                ) : (
                  <span className="w-5"></span>
                )}

                <span className="font-semibold text-gray-900 text-sm">{cat.name}</span>

                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${badgeColor}`}
                >
                  {levelBadge}
                </span>

                {hasChildren && (
                  <span className="text-[11px] text-gray-400 font-normal">
                    ({cat.children.length} {cat.children.length === 1 ? "subcategory" : "subcategories"} {isExpanded ? "• click to hide" : "• click to view"})
                  </span>
                )}

                {cat.capacity_note && (
                  <span className="text-xs text-gray-400 italic">({cat.capacity_note})</span>
                )}
                {cat.product_count > 0 && (
                  <span className="text-[11px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    {cat.product_count} products
                  </span>
                )}
              </div>

              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-2 flex-wrap"
              >
                <button
                  onClick={() => {
                    setAddingSubUnder(cat);
                    setSubName("");
                    setSubCapacityNote("");
                  }}
                  className="text-xs bg-[#04940B]/10 hover:bg-[#04940B]/20 text-[#04940B] font-semibold px-2.5 py-1 rounded-md transition"
                >
                  + Add Subcategory
                </button>
                <button
                  type="button"
                  onClick={() => setReuseCategory(cat)}
                  className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold px-2.5 py-1 rounded-md transition"
                  title="Link existing products from a matching category (no duplicate creation)"
                >
                  📋 Reuse Products
                </button>
                <button
                  onClick={() => handleStartEdit(cat)}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded hover:bg-blue-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenMoveBrand(cat)}
                  className="text-xs text-purple-600 hover:text-purple-800 font-medium px-2 py-1 rounded hover:bg-purple-50 flex items-center gap-1"
                  title="Move this category, all its subcategories, and all its products to another brand"
                >
                  <span>⇄</span> Move Brand
                </button>
                <button
                  onClick={() => handleDelete(cat.id, cat.name)}
                  className="text-xs text-red-600 hover:text-red-800 font-medium px-2 py-1 rounded hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </>
          )}
        </div>

        {/* Inline Add Subcategory Form right below this row */}
        {addingSubUnder?.id === cat.id && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ paddingLeft: `${indentPx + 16}px` }}
            className="py-3.5 pr-4 sm:pr-6 bg-blue-50/70 border-t border-blue-100 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-blue-900 text-xs sm:text-sm">
                Add Subcategory under: <span className="underline">{cat.full_path || cat.name}</span>
              </h4>
              <button
                type="button"
                onClick={() => setAddingSubUnder(null)}
                className="text-xs text-gray-500 hover:text-gray-800 font-medium"
              >
                ✕ Close
              </button>
            </div>
            <form onSubmit={handleAddSubcategory} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                placeholder="Subcategory Name (e.g. Evaporators, Glass Top, Single Door)..."
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                className="flex-1 px-3.5 py-2 bg-white border border-blue-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                autoFocus
              />
              <input
                type="text"
                placeholder="Capacity / Spec Note (optional)..."
                value={subCapacityNote}
                onChange={(e) => setSubCapacityNote(e.target.value)}
                className="w-full sm:w-52 px-3.5 py-2 bg-white border border-blue-200 rounded-xl text-xs"
              />
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-xl text-xs sm:text-sm transition whitespace-nowrap"
              >
                Save Subcategory
              </button>
            </form>
          </div>
        )}

        {/* Children Subcategories: only rendered when expanded/clicked */}
        {hasChildren && isExpanded && (
          <div className="border-t border-gray-100/70">
            {cat.children.map((child) => renderCategoryNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-5xl space-y-6 font-poppins">
      <div>
        <h2 className="text-2xl font-bold text-[#0F172A]">Categories & Subcategories</h2>
        <p className="text-sm text-gray-500 mt-1">
          Manage brand-specific categories, subcategories, and nested subcategories.
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-[#04940B] rounded-xl text-sm font-medium">
          {successMsg}
        </div>
      )}

      {/* Brand Selector Bar */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-gray-600">
            Current Brand:
          </label>
          <select
            value={selectedBrandId || ""}
            onChange={(e) => setSelectedBrandId(Number(e.target.value))}
            className="px-4 py-2 bg-gray-50 border border-gray-300 rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#04940B]"
          >
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.category_count || 0} categories)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {categories.length === 0 && (
            <button
              onClick={handleSeedDefaults}
              className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold px-4 py-2 rounded-xl transition"
            >
              + Populate 13 Default Categories
            </button>
          )}
          <Link
            href="/admin/brands"
            className="text-xs text-gray-600 hover:text-gray-900 font-medium px-3 py-2 rounded-xl border border-gray-200 hover:bg-gray-50"
          >
            Manage Brands
          </Link>
        </div>
      </div>

      {/* Add Main Category Form (Level 1 under current brand) */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-3">
        <h3 className="font-semibold text-gray-800 text-sm">
          + Add New Main Category for {selectedBrand?.name || "Selected Brand"}
        </h3>
        <form onSubmit={handleAddMainCategory} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            placeholder="Main Category Name (e.g. Deep Freezer, Visi Cooler, Combi Oven)..."
            value={mainName}
            onChange={(e) => setMainName(e.target.value)}
            className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#04940B]"
          />
          <input
            type="text"
            placeholder="Capacity Note (optional, e.g. 70 to 720 Liters)..."
            value={capacityNote}
            onChange={(e) => setCapacityNote(e.target.value)}
            className="w-full sm:w-64 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#04940B]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#04940B] hover:bg-[#037A09] text-white font-semibold px-6 py-2.5 rounded-xl text-sm shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {submitting ? "Adding..." : "+ Add Category"}
          </button>
        </form>
      </div>

      {/* Categories Tree Card */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-semibold text-gray-800 text-sm">
            Categories & Subcategories ({selectedBrand?.name || "Brand"})
          </h3>
          <span className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full font-medium">
            {categories.length} Main Categories
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-gray-400">Loading categories...</div>
        ) : categories.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-400 space-y-3">
            <p>No categories found for this brand.</p>
            <button
              onClick={handleSeedDefaults}
              className="text-xs bg-[#04940B] text-white px-4 py-2 rounded-xl font-medium"
            >
              Populate 13 Standard Categories Now
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {categories.map((cat) => renderCategoryNode(cat, 1))}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MOVE CATEGORY TO ANOTHER BRAND MODAL                      */}
      {/* ========================================================= */}
      {movingCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => !movingBrandLoading && setMovingCategory(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <span className="text-purple-600">⇄</span> Move Category to Another Brand
              </h3>
              <button
                type="button"
                disabled={movingBrandLoading}
                onClick={() => setMovingCategory(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteMoveBrand} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Category Selected
                </label>
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-800">
                  {movingCategory.name}
                  {movingCategory.product_count > 0 && (
                    <span className="ml-2 text-xs font-normal text-gray-500">
                      ({movingCategory.product_count} products)
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Select Target Destination Brand <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={targetMoveBrandId}
                  onChange={(e) => setTargetMoveBrandId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                >
                  <option value="">-- Select Target Brand --</option>
                  {brands
                    .filter((b) => Number(b.id) !== Number(movingCategory.brand_id))
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-900 leading-relaxed">
                ℹ️ <strong>What will happen:</strong>
                <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px] text-purple-800">
                  <li>This category and all of its subcategories will be moved under the target brand.</li>
                  <li>All products currently inside these categories will have their brand updated automatically.</li>
                  <li>Images, specifications, and prices remain completely safe and untouched.</li>
                </ul>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={movingBrandLoading}
                  onClick={() => setMovingCategory(null)}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={movingBrandLoading || !targetMoveBrandId}
                  className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 active:scale-95 disabled:opacity-50 rounded-xl shadow-xs transition flex items-center gap-1.5"
                >
                  {movingBrandLoading ? "Moving Category..." : "Confirm & Move Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* REUSE / LINK EXISTING PRODUCTS MODAL                      */}
      {/* ========================================================= */}
      {reuseCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setReuseCategory(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-gray-100">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <span>📋</span> Link Products to &ldquo;{reuseCategory.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setReuseCategory(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <CategoryReusePanel
              targetCategoryId={reuseCategory.id}
              targetCategoryName={reuseCategory.name}
              targetCategoryPath={reuseCategory.full_path || reuseCategory.name}
              compactWhenNoExactMatch={false}
              onLinkedSuccess={async (data) => {
                setSuccessMsg(data.message || "Products linked successfully!");
                setTimeout(() => setSuccessMsg(""), 4000);
                await loadCategories(selectedBrandId);
              }}
            />

            <div className="flex items-center justify-end gap-3 pt-4 mt-4 border-t border-gray-100">
              <Link
                href="/admin/products/add"
                className="text-xs font-semibold text-[#04940B] hover:underline"
              >
                + Add More Exclusive Products
              </Link>
              <button
                type="button"
                onClick={() => setReuseCategory(null)}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
