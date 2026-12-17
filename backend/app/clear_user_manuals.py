"""Safely inspect and clear uploaded brochure/user-manual links for a specific brand.

Defaults to dry-run mode targeting 'trufrost' only so Western brochures and PDF files
remain completely untouched.

Usage inside Docker container:
    python -m app.clear_user_manuals
    python -m app.clear_user_manuals --apply
    python -m app.clear_user_manuals --apply --delete-cleared-pdfs
"""

from __future__ import annotations

import argparse
from pathlib import Path

from sqlalchemy import bindparam, text

from app.config import PRODUCT_UPLOADS_DIR
from app.database import get_engine, init_db


def _safe_pdf_path_for_url(url: str) -> Path | None:
    """Resolve a /uploads/products/*.pdf URL strictly inside PRODUCT_UPLOADS_DIR."""
    clean = (url or "").strip()
    prefix = "/uploads/products/"
    if not clean.startswith(prefix) or not clean.lower().endswith(".pdf"):
        return None
    rel_name = clean[len(prefix) :]
    if not rel_name or "/" in rel_name or "\\" in rel_name or ".." in rel_name:
        return None
    uploads_root = PRODUCT_UPLOADS_DIR.resolve()
    candidate = (uploads_root / rel_name).resolve()
    if candidate.parent != uploads_root:
        return None
    return candidate


def run_cleanup(brand_filter: str, apply: bool, delete_cleared_pdfs: bool) -> int:
    """Inspect and optionally clear brochure_url values for the target brand."""
    init_db()
    engine = get_engine()
    brand_pattern = f"%{brand_filter.strip().lower()}%"

    with engine.connect() as conn:
        brand_counts = conn.execute(
            text(
                """
                SELECT COALESCE(NULLIF(TRIM(b.name), ''), NULLIF(TRIM(p.brand), ''), 'Unknown') AS brand_label,
                       COUNT(*) AS cnt
                FROM products p
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE COALESCE(TRIM(p.brochure_url), '') != ''
                GROUP BY brand_label
                ORDER BY cnt DESC, brand_label ASC
                """
            )
        ).mappings().all()

        print("=== Current Products with User Manual / Brochure URL (All Brands) ===")
        if not brand_counts:
            print("  (none found)")
        else:
            for row in brand_counts:
                print(f"  - {row['brand_label']}: {row['cnt']} product(s)")

        target_rows = conn.execute(
            text(
                """
                SELECT p.id, p.model_no, p.name,
                       COALESCE(NULLIF(TRIM(b.name), ''), TRIM(p.brand), '') AS brand_label,
                       p.brochure_url
                FROM products p
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE LOWER(COALESCE(b.name, p.brand, '')) LIKE :brand_pat
                  AND COALESCE(TRIM(p.brochure_url), '') != ''
                ORDER BY p.id ASC
                """
            ),
            {"brand_pat": brand_pattern},
        ).mappings().all()

        spec_mentions = conn.execute(
            text(
                """
                SELECT ps.product_id, p.model_no, ps.spec_key, ps.spec_value
                FROM product_specifications ps
                INNER JOIN products p ON p.id = ps.product_id
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE LOWER(COALESCE(b.name, p.brand, '')) LIKE :brand_pat
                  AND (
                      LOWER(COALESCE(ps.spec_key, '')) LIKE '%manual%'
                      OR LOWER(COALESCE(ps.spec_key, '')) LIKE '%brochure%'
                      OR LOWER(COALESCE(ps.spec_value, '')) LIKE '%.pdf%'
                  )
                ORDER BY ps.product_id ASC
                """
            ),
            {"brand_pat": brand_pattern},
        ).mappings().all()

    print(f"\n=== Target Brand Filter: '{brand_filter}' ===")
    print(f"Matched products with brochure_url: {len(target_rows)}")
    for item in target_rows[:25]:
        print(f"  [id={item['id']}] {item['model_no']} ({item['brand_label']}) -> {item['brochure_url']}")
    if len(target_rows) > 25:
        print(f"  ... and {len(target_rows) - 25} more.")

    if spec_mentions:
        print(f"\nNote: Found {len(spec_mentions)} specification row(s) mentioning manual/brochure/pdf (left untouched):")
        for sp in spec_mentions[:10]:
            print(f"  [product_id={sp['product_id']}] {sp['model_no']} | {sp['spec_key']}: {sp['spec_value']}")

    if not apply:
        print("\nDry-run complete. Zero database rows or files were modified.")
        print("Re-run with --apply to clear brochure_url for these Trufrost products only.")
        return 0

    if not target_rows:
        print("\nNothing to update.")
        return 0

    target_ids = [int(r["id"]) for r in target_rows]
    cleared_urls = {str(r["brochure_url"]).strip() for r in target_rows if r["brochure_url"]}

    with engine.begin() as conn:
        res = conn.execute(
            text("UPDATE products SET brochure_url = '' WHERE id IN :pids").bindparams(
                bindparam("pids", expanding=True)
            ),
            {"pids": target_ids},
        )
        updated_count = res.rowcount or len(target_ids)

        remaining_refs = set()
        if delete_cleared_pdfs and cleared_urls:
            ref_rows = conn.execute(
                text(
                    """
                    SELECT DISTINCT TRIM(brochure_url) AS ref_url
                    FROM products
                    WHERE COALESCE(TRIM(brochure_url), '') != ''
                    """
                )
            ).fetchall()
            remaining_refs = {r[0] for r in ref_rows if r[0]}

    print(f"\nUpdated {updated_count} product(s): brochure_url cleared to ''. Other brands untouched.")

    if delete_cleared_pdfs:
        deleted_files = 0
        kept_shared = 0
        for url in sorted(cleared_urls):
            if url in remaining_refs:
                kept_shared += 1
                continue
            pdf_path = _safe_pdf_path_for_url(url)
            if pdf_path and pdf_path.is_file():
                pdf_path.unlink()
                deleted_files += 1
        print(
            f"PDF cleanup: deleted {deleted_files} Trufrost-only PDF file(s); "
            f"preserved {kept_shared} file(s) still referenced by other brands."
        )

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Clear brochure_url (user manuals) for Trufrost products while keeping Western intact."
    )
    parser.add_argument(
        "--brand",
        default="trufrost",
        help="Case-insensitive substring of brand name to clear (default: trufrost).",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually update products.brochure_url = '' (omit for dry-run).",
    )
    parser.add_argument(
        "--delete-cleared-pdfs",
        action="store_true",
        help="Also delete orphaned .pdf files from PRODUCT_UPLOADS_DIR that belonged only to cleared rows.",
    )
    args = parser.parse_args()
    return run_cleanup(
        brand_filter=args.brand,
        apply=args.apply,
        delete_cleared_pdfs=args.delete_cleared_pdfs,
    )


if __name__ == "__main__":
    raise SystemExit(main())
