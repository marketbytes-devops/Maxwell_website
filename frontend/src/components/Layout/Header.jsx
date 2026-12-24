"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import logoImage from "@/assets/logo/Artboard 1.webp";
import { useCart } from "@/context/CartContext";
import { formatBrandName } from "@/lib/brandUtils";

const SITE_PAGES = [
  { name: "Home", href: "/", keywords: "home main maxsel landing" },
  { name: "About Us", href: "/about", keywords: "about us company story team" },
  { name: "Products", href: "/products", keywords: "products catalog equipment all" },
  { name: "Industries", href: "/industries", keywords: "industries sectors hotels restaurants" },
  { name: "Work", href: "/work", keywords: "work projects portfolio clients" },
  { name: "Contact", href: "/contact", keywords: "contact showroom address phone email" },
  { name: "Enquiry Cart", href: "/cart", keywords: "cart quote enquiry basket" },
];

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { totalCount } = useCart();

  // Global navbar search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState({
    brands: [],
    categories: [],
    products: [],
  });
  const [searchLoading, setSearchLoading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const desktopSearchRef = useRef(null);

  // Close desktop search dropdown on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (desktopSearchRef.current && !desktopSearchRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Debounced global search query
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        setSearchResults({
          brands: data.brands || [],
          categories: data.categories || [],
          products: data.products || [],
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Global search failed:", err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const matchingPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return SITE_PAGES.filter(
      (page) =>
        page.name.toLowerCase().includes(q) || page.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  if (pathname?.startsWith("/admin")) return null;

  const navLinks = [
    { name: "Home", href: "/" },
    { name: "About Us", href: "/about" },
    { name: "Products", href: "/products" },
    { name: "Industries", href: "/industries" },
    { name: "Work", href: "/work" },
    { name: "Contact", href: "/contact" },
  ];

  const handleSearchInputChange = (value) => {
    setSearchQuery(value);
    if (!value.trim()) {
      setSearchResults({ brands: [], categories: [], products: [] });
      setSearchLoading(false);
    }
    setIsSearchOpen(Boolean(value.trim()));
  };

  const closeSearchMenus = () => {
    setIsSearchOpen(false);
    setMobileMenuOpen(false);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    closeSearchMenus();
    router.push(`/products?q=${encodeURIComponent(trimmed)}`);
  };

  const hasAnyResults =
    searchResults.brands.length > 0 ||
    searchResults.categories.length > 0 ||
    searchResults.products.length > 0 ||
    matchingPages.length > 0;

  const renderSearchResults = () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return null;

    return (
      <div className="divide-y divide-gray-100">
        {searchLoading && !hasAnyResults && (
          <div className="px-4 py-5 text-center text-xs text-gray-500">
            Searching across products, brands, and categories...
          </div>
        )}

        {!searchLoading && !hasAnyResults && (
          <div className="px-4 py-5 text-center space-y-1.5">
            <p className="text-xs font-semibold text-gray-700">
              No direct matches found for &ldquo;{trimmed}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => {
                closeSearchMenus();
                router.push(`/products?q=${encodeURIComponent(trimmed)}`);
              }}
              className="text-xs font-semibold text-[#04940B] hover:underline cursor-pointer"
            >
              Search in full Products catalog →
            </button>
          </div>
        )}

        {/* Matching Brands */}
        {searchResults.brands.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Brands
            </p>
            {searchResults.brands.map((b) => (
              <Link
                key={`brand-${b.id}`}
                href={`/products?brand_id=${b.id}`}
                onClick={closeSearchMenus}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-emerald-50 text-xs font-semibold text-gray-800 hover:text-[#04940B] transition"
              >
                <span>{formatBrandName(b.name)}</span>
                <span className="text-[10px] text-gray-400">View Brand →</span>
              </Link>
            ))}
          </div>
        )}

        {/* Matching Categories */}
        {searchResults.categories.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Categories
            </p>
            {searchResults.categories.map((c) => (
              <Link
                key={`cat-${c.id}`}
                href={
                  c.brand_id
                    ? `/products?brand_id=${c.brand_id}&category_id=${c.id}`
                    : `/products?category_id=${c.id}`
                }
                onClick={closeSearchMenus}
                className="block px-2.5 py-2 rounded-lg hover:bg-emerald-50 transition"
              >
                <div className="text-xs font-semibold text-gray-800 hover:text-[#04940B] truncate capitalize">
                  {c.name}
                </div>
                <div className="text-[10px] text-gray-400 truncate">
                  {c.brand_name ? `${formatBrandName(c.brand_name)} • ` : ""}
                  {c.full_path}
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Matching Products */}
        {searchResults.products.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Products
            </p>
            {searchResults.products.map((p) => (
              <Link
                key={`prod-${p.id}`}
                href={`/products/${p.id}`}
                onClick={closeSearchMenus}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-emerald-50 transition group"
              >
                <div className="w-9 h-9 rounded-md bg-gray-50 border border-gray-200/70 flex items-center justify-center flex-shrink-0 overflow-hidden p-0.5">
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.model_no || p.name}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-gray-300">IMG</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-gray-900 group-hover:text-[#04940B] truncate">
                    {p.model_no || p.name}
                  </div>
                  <div className="text-[10px] text-gray-400 truncate">
                    {formatBrandName(p.brand)}
                    {p.category_name ? ` • ${p.category_name}` : ""}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Matching Site Pages */}
        {matchingPages.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Pages
            </p>
            {matchingPages.map((pg) => (
              <Link
                key={pg.href}
                href={pg.href}
                onClick={closeSearchMenus}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-gray-50 text-xs font-medium text-gray-700 hover:text-[#04940B] transition"
              >
                <span>{pg.name}</span>
                <span className="text-[10px] text-gray-400">{pg.href}</span>
              </Link>
            ))}
          </div>
        )}

        {/* Footer: View all matching results in Products */}
        <div className="px-3 py-2 bg-gray-50 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              closeSearchMenus();
              router.push(`/products?q=${encodeURIComponent(trimmed)}`);
            }}
            className="text-xs font-semibold text-[#04940B] hover:underline cursor-pointer"
          >
            See all results for &ldquo;{trimmed}&rdquo; →
          </button>
        </div>
      </div>
    );
  };

  return (
    <header className="w-full bg-white flex justify-center border-b border-gray-100 shadow-xs sticky top-0 z-50">
      <div className="w-full max-w-[1728px] h-[100px] px-6 sm:px-10 lg:px-[44px] flex items-center justify-between">
        {/* Left Side: Logo & Navigation */}
        <div className="flex items-center gap-8 xl:gap-[60px] 2xl:gap-[100px]">
          <Link href="/" className="flex-shrink-0">
            <Image
              src={logoImage}
              alt="Maxsel Agencies Logo"
              width={140}
              height={63}
              className="w-[120px] sm:w-[140px] h-auto object-contain"
              priority
            />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-[24px] xl:gap-[32px] font-poppins mt-2">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(link.href);

              return (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`relative hover:text-[#EC1C24] transition-colors text-[17px] xl:text-[18px] leading-none flex flex-col items-center py-2 ${
                    isActive
                      ? "text-[#EC1C24] font-medium"
                      : "text-[#0F172A] font-normal"
                  }`}
                >
                  <span className="whitespace-nowrap">{link.name}</span>
                  {isActive && (
                    <span className="absolute -bottom-1 w-[32px] h-[2px] bg-[#0F172A] rounded-full"></span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right side: Global Search Box, Cart Icon and Mobile Menu Button */}
        <div className="flex items-center gap-3 sm:gap-5 lg:gap-6">
          {/* Desktop Global Search Box */}
          <div ref={desktopSearchRef} className="hidden sm:block relative">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-[10px] w-[200px] xl:w-[270px] h-[50px] xl:h-[56px] border border-[#E2E8F0] rounded-[8px] px-3.5 bg-white transition focus-within:border-[#04940B]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="flex-shrink-0"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                onFocus={() => {
                  if (searchQuery.trim()) setIsSearchOpen(true);
                }}
                placeholder="Search products, brands..."
                className="w-full outline-none text-[#0F172A] text-sm font-poppins bg-transparent placeholder-[#94A3B8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchInputChange("")}
                  className="text-gray-400 hover:text-gray-600 text-xs font-bold cursor-pointer"
                  aria-label="Clear global search"
                >
                  ✕
                </button>
              )}
            </form>

            {isSearchOpen && searchQuery.trim() && (
              <div className="absolute right-0 top-full mt-2 w-[360px] max-h-[440px] overflow-y-auto bg-white rounded-xl shadow-2xl border border-gray-200 z-50">
                {renderSearchResults()}
              </div>
            )}
          </div>

          {/* Red Cart Icon with Dynamic Counter Badge */}
          <Link
            href="/cart"
            className="relative flex items-center justify-center w-[46px] h-[46px] rounded-full hover:bg-red-50/70 transition-colors group cursor-pointer"
            aria-label={`Enquiry Cart with ${totalCount} items`}
            title="Enquiry Cart"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              className="group-hover:scale-105 transition-transform"
            >
              <path
                d="M2.5 5.5H5.2L7 13.8C7.15 14.5 7.75 15 8.5 15H16.2C16.9 15 17.5 14.5 17.65 13.8L19 7.5H6.2"
                stroke="#E11D48"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line x1="6" y1="8" x2="18.8" y2="8" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="9.5" cy="18.8" r="1.6" fill="#E11D48" />
              <circle cx="15.8" cy="18.8" r="1.6" fill="#E11D48" />
            </svg>

            {totalCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[20px] h-[20px] px-1 bg-[#E11D48] text-white text-[11px] font-bold rounded-full flex items-center justify-center shadow-xs border-2 border-white animate-in zoom-in-75 duration-150 leading-none">
                {totalCount > 99 ? "99+" : totalCount}
              </span>
            )}
          </Link>

          {/* Mobile / Tablet Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="w-[36px] h-[36px] flex flex-col justify-center gap-1.5 cursor-pointer lg:hidden p-1 rounded-md hover:bg-gray-100 transition"
            aria-label="Toggle menu"
          >
            <span className={`block w-full h-[2.5px] bg-black rounded-full transition-transform ${mobileMenuOpen ? "rotate-45 translate-y-[6px]" : ""}`}></span>
            <span className={`block w-[20px] h-[2.5px] bg-black rounded-full ml-auto transition-opacity ${mobileMenuOpen ? "opacity-0" : ""}`}></span>
            <span className={`block w-full h-[2.5px] bg-black rounded-full transition-transform ${mobileMenuOpen ? "-rotate-45 -translate-y-[6px]" : ""}`}></span>
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden absolute top-[100px] left-0 w-full bg-white border-b border-gray-200 shadow-lg px-6 py-5 z-50 animate-in slide-in-from-top-2 max-h-[calc(100vh-100px)] overflow-y-auto space-y-4">
          {/* Mobile Global Search */}
          <div className="space-y-2">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2.5 w-full h-[46px] border border-[#E2E8F0] rounded-lg px-3 bg-gray-50 focus-within:bg-white focus-within:border-[#04940B]"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="flex-shrink-0"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                placeholder="Search products, brands..."
                className="w-full outline-none text-[#0F172A] text-sm font-poppins bg-transparent placeholder-[#94A3B8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchInputChange("")}
                  className="text-gray-400 hover:text-gray-600 text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </form>

            {searchQuery.trim() && (
              <div className="bg-white rounded-xl border border-gray-200 max-h-[280px] overflow-y-auto shadow-xs">
                {renderSearchResults()}
              </div>
            )}
          </div>

          <nav className="flex flex-col gap-4 font-poppins">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(link.href);

              return (
                <Link
                  key={link.name}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`text-[17px] py-1 border-b border-gray-50 flex items-center justify-between ${
                    isActive
                      ? "text-[#EC1C24] font-semibold"
                      : "text-[#0F172A] hover:text-[#EC1C24]"
                  }`}
                >
                  <span>{link.name}</span>
                  {isActive && (
                    <span className="w-2 h-2 rounded-full bg-[#EC1C24]"></span>
                  )}
                </Link>
              );
            })}

            {/* Mobile Menu Enquiry Cart Item */}
            <Link
              href="/cart"
              onClick={() => setMobileMenuOpen(false)}
              className="text-[17px] py-2 border-t border-gray-100 flex items-center justify-between text-[#E11D48] font-medium"
            >
              <span className="flex items-center gap-2">
                <span>Enquiry Cart</span>
              </span>
              {totalCount > 0 && (
                <span className="bg-[#E11D48] text-white text-xs px-2.5 py-0.5 rounded-full font-bold">
                  {totalCount}
                </span>
              )}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
