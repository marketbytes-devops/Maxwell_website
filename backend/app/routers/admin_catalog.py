import json
import logging
from typing import Any

logger = logging.getLogger("maxsel.admin_catalog")
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import bindparam, text
from sqlalchemy.exc import IntegrityError

from app.auth import get_current_admin
from app.category_utils import (
    attach_product_details,
    build_category_tree,
    get_category_breadcrumb,
    get_descendant_category_ids,
)
from app.database import (
    DEFAULT_13_CATEGORIES,
    get_engine,
    init_db,
    seed_default_categories_for_brand,
    slugify,
)

router = APIRouter(prefix="/api/admin", tags=["admin-catalog"])


# -------------------------------------------------------------
# Pydantic Schemas
# -------------------------------------------------------------
class BrandCreate(BaseModel):
    name: str
    seed_defaults: bool = False


class BrandUpdate(BaseModel):
    name: str


class CategoryCreate(BaseModel):
    brand_id: int
    name: str
    parent_id: int | None = None
    capacity_note: str = ""
    is_new: bool = False
    sort_order: int = 0


class CategoryUpdate(BaseModel):
    name: str
    capacity_note: str | None = None
    is_new: bool | None = None
    sort_order: int | None = None
    parent_id: int | None = None


class CategoryMoveBrand(BaseModel):
    target_brand_id: int


class CategoryLinkProductsRequest(BaseModel):
    source_category_id: int | None = None
    product_ids: list[int] | None = None


class ProductSpecItem(BaseModel):
    key: str
    value: str
    display_order: int = 0


class ProductImageItem(BaseModel):
    url: str
    is_primary: bool = False
    display_order: int = 0


class ProductCreate(BaseModel):
    model_no: str | None = None
    name: str | None = None
    brand_id: int | None = None
    brand: str | None = None
    category_id: int | None = None
    category_name: str | None = None
    extra_category_ids: list[int] = Field(default_factory=list)
    description: str | None = ""
    tags: str | None = ""
    image_url: str | None = ""
    brochure_url: str | None = ""
    is_featured: bool = False
    images: list[str | ProductImageItem | dict[str, Any]] = Field(default_factory=list)
    specifications: list[dict[str, Any] | ProductSpecItem] = Field(default_factory=list)


class ProductUpdate(BaseModel):
    model_no: str | None = None
    name: str | None = None
    brand_id: int | None = None
    brand: str | None = None
    category_id: int | None = None
    category_name: str | None = None
    category_ids: list[int] | None = None
    description: str | None = ""
    tags: str | None = ""
    image_url: str | None = ""
    brochure_url: str | None = ""
    is_featured: bool = False
    images: list[str | ProductImageItem | dict[str, Any]] = Field(default_factory=list)
    specifications: list[dict[str, Any] | ProductSpecItem] = Field(default_factory=list)


class BatchProductCreate(BaseModel):
    brand_id: int
    brand: str | None = None
    category_id: int
    category_name: str | None = None
    products: list[ProductCreate]


# -------------------------------------------------------------
# Dashboard Stats
# -------------------------------------------------------------
@router.get("/dashboard")
def get_dashboard_data(_admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        total_products = conn.execute(text("SELECT COUNT(*) FROM products")).scalar() or 0
        total_categories = conn.execute(text("SELECT COUNT(*) FROM categories")).scalar() or 0
        total_brands = conn.execute(text("SELECT COUNT(*) FROM brands")).scalar() or 0
        featured_products = conn.execute(
            text("SELECT COUNT(*) FROM products WHERE is_featured = 1")
        ).scalar() or 0

        categories_summary = conn.execute(
            text(
                """
                SELECT 
                    c.id, c.name, c.slug, c.level, c.brand_id, b.name AS brand_name,
                    COUNT(p.id) AS product_count
                FROM categories c
                LEFT JOIN brands b ON c.brand_id = b.id
                LEFT JOIN products p ON c.id = p.category_id OR c.name = p.category_name
                GROUP BY c.id, c.name, c.slug, c.level, c.brand_id, b.name
                ORDER BY product_count DESC, c.name ASC
                LIMIT 15
                """
            )
        ).mappings().all()

        recent_rows = conn.execute(
            text(
                """
                SELECT id, model_no, name, brand_id, brand, category_id, category_name,
                       tags, image_url, brochure_url, is_featured, created_at
                FROM products
                ORDER BY id DESC
                LIMIT 15
                """
            )
        ).mappings().all()
        recent_products = attach_product_details(conn, [dict(r) for r in recent_rows])

    return {
        "success": True,
        "stats": {
            "totalProducts": total_products,
            "totalCategories": total_categories,
            "totalBrands": total_brands,
            "featuredProducts": featured_products,
        },
        "categories": [dict(c) for c in categories_summary],
        "recentProducts": recent_products,
    }


# -------------------------------------------------------------
# Brands Management
# -------------------------------------------------------------
@router.get("/brands")
def get_admin_brands(_admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                """
                SELECT b.id, b.name, b.created_at,
                       COUNT(c.id) AS category_count,
                       (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id OR p.brand = b.name) AS product_count
                FROM brands b
                LEFT JOIN categories c ON b.id = c.brand_id
                GROUP BY b.id, b.name, b.created_at
                ORDER BY b.name ASC
                """
            )
        ).mappings().all()
    return {"success": True, "brands": [dict(r) for r in rows]}


@router.post("/brands")
def create_brand(payload: BrandCreate, _admin: dict = Depends(get_current_admin)):
    init_db()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Brand name is required")

    engine = get_engine()
    with engine.begin() as conn:
        existing = conn.execute(
            text("SELECT id FROM brands WHERE name = :name LIMIT 1"), {"name": name}
        ).fetchone()
        if existing:
            raise HTTPException(status_code=400, detail=f"Brand '{name}' already exists")

        result = conn.execute(text("INSERT INTO brands (name) VALUES (:name)"), {"name": name})
        brand_id = result.lastrowid

        seeded_count = 0
        if payload.seed_defaults:
            seeded_count = seed_default_categories_for_brand(conn, brand_id)

    return {
        "success": True,
        "brand": {"id": brand_id, "name": name, "seeded_categories": seeded_count},
    }


@router.put("/brands/{brand_id}")
def update_brand(brand_id: int, payload: BrandUpdate, _admin: dict = Depends(get_current_admin)):
    init_db()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Brand name is required")

    engine = get_engine()
    with engine.begin() as conn:
        brand = conn.execute(text("SELECT id, name FROM brands WHERE id = :id"), {"id": brand_id}).fetchone()
        if not brand:
            raise HTTPException(status_code=404, detail="Brand not found")

        old_name = brand[1]
        conn.execute(text("UPDATE brands SET name = :name WHERE id = :id"), {"name": name, "id": brand_id})
        # Keep denormalized brand name synced on products
        conn.execute(
            text("UPDATE products SET brand = :name WHERE brand_id = :id OR brand = :old_name"),
            {"name": name, "id": brand_id, "old_name": old_name},
        )

    return {"success": True, "message": "Brand updated successfully"}


@router.delete("/brands/{brand_id}")
def delete_brand(brand_id: int, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        brand = conn.execute(text("SELECT id, name FROM brands WHERE id = :id"), {"id": brand_id}).fetchone()
        if not brand:
            raise HTTPException(status_code=404, detail="Brand not found")

        # Cascade deletes categories and unlinks or deletes products
        conn.execute(text("DELETE FROM brands WHERE id = :id"), {"id": brand_id})
    return {"success": True, "message": "Brand and its categories deleted"}


@router.post("/brands/{brand_id}/seed-defaults")
def seed_brand_defaults(brand_id: int, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        brand = conn.execute(text("SELECT id, name FROM brands WHERE id = :id"), {"id": brand_id}).fetchone()
        if not brand:
            raise HTTPException(status_code=404, detail="Brand not found")
        count = seed_default_categories_for_brand(conn, brand_id)

    return {"success": True, "message": f"Seeded {count} categories for {brand[1]}", "count": count}


# -------------------------------------------------------------
# Categories Management (Brand -> Category -> Subcategory -> Sub-sub)
# -------------------------------------------------------------
@router.get("/categories")
def get_admin_categories(
    brand_id: int | None = Query(default=None),
    parent_id: int | None = Query(default=None),
    as_tree: bool = Query(default=False),
    _admin: dict = Depends(get_current_admin),
):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        query_sql = """
            SELECT c.id, c.brand_id, c.parent_id, c.name, c.slug, c.level,
                   c.capacity_note, c.is_new, c.sort_order, c.created_at,
                   b.name AS brand_name,
                   p.name AS parent_name,
                   (SELECT COUNT(DISTINCT x.pid) FROM (
                       SELECT pr.id AS pid FROM products pr WHERE pr.category_id = c.id
                       UNION
                       SELECT pc.product_id AS pid FROM product_categories pc WHERE pc.category_id = c.id
                   ) x) AS product_count
            FROM categories c
            LEFT JOIN brands b ON c.brand_id = b.id
            LEFT JOIN categories p ON c.parent_id = p.id
            WHERE 1=1
        """
        params: dict[str, Any] = {}
        if brand_id:
            query_sql += " AND c.brand_id = :brand_id"
            params["brand_id"] = brand_id
        if parent_id is not None:
            query_sql += " AND c.parent_id = :parent_id"
            params["parent_id"] = parent_id

        query_sql += " ORDER BY c.brand_id ASC, c.level ASC, c.sort_order ASC, c.name ASC"
        rows = conn.execute(text(query_sql), params).mappings().all()
        cat_list = [dict(r) for r in rows]

        if as_tree:
            tree = build_category_tree(cat_list)
            return {"success": True, "categories": tree, "total": len(cat_list)}

        # Annotate full path
        cat_by_id = {c["id"]: c for c in cat_list}
        for c in cat_list:
            chain = [c["name"]]
            curr_pid = c.get("parent_id")
            visited = set()
            while curr_pid and curr_pid in cat_by_id and curr_pid not in visited:
                visited.add(curr_pid)
                chain.append(cat_by_id[curr_pid]["name"])
                curr_pid = cat_by_id[curr_pid].get("parent_id")
            chain.reverse()
            c["full_path"] = " > ".join(chain)

    return {"success": True, "categories": cat_list, "total": len(cat_list)}


@router.post("/categories")
def create_category(payload: CategoryCreate, _admin: dict = Depends(get_current_admin)):
    init_db()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Category name is required")

    engine = get_engine()
    with engine.begin() as conn:
        brand = conn.execute(text("SELECT id FROM brands WHERE id = :id"), {"id": payload.brand_id}).fetchone()
        if not brand:
            raise HTTPException(status_code=400, detail="Specified brand does not exist")

        level = 1
        if payload.parent_id:
            parent = conn.execute(
                text("SELECT id, brand_id, level FROM categories WHERE id = :id"),
                {"id": payload.parent_id},
            ).mappings().first()
            if not parent:
                raise HTTPException(status_code=400, detail="Parent category does not exist")
            if parent["brand_id"] != payload.brand_id:
                raise HTTPException(status_code=400, detail="Parent category belongs to a different brand")
            level = parent["level"] + 1

        base_slug = slugify(name)
        slug = base_slug
        counter = 1
        while True:
            existing_slug = conn.execute(
                text(
                    """
                    SELECT id FROM categories
                    WHERE brand_id = :brand_id AND parent_id IS :parent_id AND slug = :slug
                    """
                    if payload.parent_id is None
                    else
                    """
                    SELECT id FROM categories
                    WHERE brand_id = :brand_id AND parent_id = :parent_id AND slug = :slug
                    """
                ),
                {"brand_id": payload.brand_id, "parent_id": payload.parent_id, "slug": slug},
            ).fetchone()
            if not existing_slug:
                break
            counter += 1
            slug = f"{base_slug}-{counter}"

        result = conn.execute(
            text(
                """
                INSERT INTO categories (brand_id, parent_id, name, slug, level, capacity_note, is_new, sort_order)
                VALUES (:brand_id, :parent_id, :name, :slug, :level, :capacity_note, :is_new, :sort_order)
                """
            ),
            {
                "brand_id": payload.brand_id,
                "parent_id": payload.parent_id,
                "name": name,
                "slug": slug,
                "level": level,
                "capacity_note": payload.capacity_note or "",
                "is_new": 1 if payload.is_new else 0,
                "sort_order": payload.sort_order,
            },
        )
        cat_id = result.lastrowid

    return {
        "success": True,
        "category": {
            "id": cat_id,
            "brand_id": payload.brand_id,
            "parent_id": payload.parent_id,
            "name": name,
            "slug": slug,
            "level": level,
        },
    }


@router.put("/categories/{category_id}")
def update_category(category_id: int, payload: CategoryUpdate, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        cat = conn.execute(
            text("SELECT id, brand_id, parent_id, name, level FROM categories WHERE id = :id"),
            {"id": category_id},
        ).mappings().first()
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")

        name = payload.name.strip() if payload.name else cat["name"]
        new_parent_id = payload.parent_id if payload.parent_id is not None else cat["parent_id"]

        level = cat["level"]
        if new_parent_id != cat["parent_id"]:
            if new_parent_id is None:
                level = 1
            else:
                if new_parent_id == category_id:
                    raise HTTPException(status_code=400, detail="Category cannot be its own parent")
                descendants = get_descendant_category_ids(conn, category_id)
                if new_parent_id in descendants:
                    raise HTTPException(status_code=400, detail="Category cannot be moved under its own subcategory")
                parent = conn.execute(
                    text("SELECT id, level, brand_id FROM categories WHERE id = :id"),
                    {"id": new_parent_id},
                ).mappings().first()
                if not parent:
                    raise HTTPException(status_code=400, detail="New parent category does not exist")
                level = parent["level"] + 1

        level_delta = level - cat["level"]

        slug = slugify(name)
        conn.execute(
            text(
                """
                UPDATE categories
                SET name = :name,
                    slug = :slug,
                    parent_id = :parent_id,
                    level = :level,
                    capacity_note = COALESCE(:capacity_note, capacity_note),
                    is_new = COALESCE(:is_new, is_new),
                    sort_order = COALESCE(:sort_order, sort_order)
                WHERE id = :id
                """
            ),
            {
                "id": category_id,
                "name": name,
                "slug": slug,
                "parent_id": new_parent_id,
                "level": level,
                "capacity_note": payload.capacity_note,
                "is_new": 1 if payload.is_new else 0 if payload.is_new is not None else None,
                "sort_order": payload.sort_order,
            },
        )
        if level_delta != 0:
            descendant_ids = [cid for cid in get_descendant_category_ids(conn, category_id) if cid != category_id]
            if descendant_ids:
                id_list_str = ",".join(str(cid) for cid in descendant_ids)
                conn.execute(
                    text(f"UPDATE categories SET level = GREATEST(1, level + :delta) WHERE id IN ({id_list_str})"),
                    {"delta": level_delta},
                )
        conn.execute(
            text("UPDATE products SET category_name = :name WHERE category_id = :id"),
            {"name": name, "id": category_id},
        )

    return {"success": True, "message": "Category updated"}


@router.post("/categories/{category_id}/move-brand")
def move_category_brand(
    category_id: int,
    payload: CategoryMoveBrand,
    _admin: dict = Depends(get_current_admin),
):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        cat = conn.execute(
            text("SELECT id, brand_id, parent_id, name, level FROM categories WHERE id = :id"),
            {"id": category_id},
        ).mappings().first()
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")

        target_brand = conn.execute(
            text("SELECT id, name FROM brands WHERE id = :id"),
            {"id": payload.target_brand_id},
        ).mappings().first()
        if not target_brand:
            raise HTTPException(status_code=400, detail="Target brand does not exist")

        target_brand_id = target_brand["id"]
        target_brand_name = target_brand["name"]

        # Gather category and all descendant subcategory IDs
        descendant_ids = get_descendant_category_ids(conn, category_id)
        id_list_str = ",".join(str(cid) for cid in descendant_ids)

        # Detach root if it had a parent under another brand
        if cat["parent_id"]:
            conn.execute(
                text("UPDATE categories SET parent_id = NULL, level = 1 WHERE id = :id"),
                {"id": category_id},
            )

        # Update all categories in this branch to target brand
        cat_res = conn.execute(
            text(f"UPDATE categories SET brand_id = :bid WHERE id IN ({id_list_str})"),
            {"bid": target_brand_id},
        )

        # Update all products in these categories to target brand
        prod_res = conn.execute(
            text(f"""
                UPDATE products 
                SET brand_id = :bid, brand = :bname 
                WHERE category_id IN ({id_list_str})
            """),
            {"bid": target_brand_id, "bname": target_brand_name},
        )

        return {
            "success": True,
            "message": f"Successfully moved '{cat['name']}' and its subcategories to {target_brand_name}",
            "categories_moved": cat_res.rowcount,
            "products_moved": prod_res.rowcount,
            "target_brand": target_brand_name,
        }


@router.delete("/categories/{category_id}")
def delete_category(category_id: int, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        cat = conn.execute(text("SELECT id FROM categories WHERE id = :id"), {"id": category_id}).fetchone()
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")

        # Cascade deletes descendant subcategories
        conn.execute(text("DELETE FROM categories WHERE id = :id"), {"id": category_id})
    return {"success": True, "message": "Category and all child subcategories deleted"}


def _normalize_cat_name(name: str) -> str:
    """Normalize category names so singular/plural variants (e.g. 'Cold Machine' / 'Cold Machines') match."""
    s = " ".join((name or "").strip().lower().split())
    if s.endswith("s") and len(s) > 3:
        return s[:-1]
    return s


def _escape_like(value: str) -> str:
    """Escape LIKE wildcard characters using '|' as the escape character."""
    return value.replace("|", "||").replace("%", "|%").replace("_", "|_")


def _build_category_path_lookup(conn) -> dict[int, str]:
    """Return a map of category_id -> full breadcrumb path across all categories."""
    rows = conn.execute(text("SELECT id, parent_id, name FROM categories")).mappings().all()
    by_id = {r["id"]: dict(r) for r in rows}
    paths: dict[int, str] = {}

    for cid in by_id:
        parts = []
        curr = by_id.get(cid)
        visited = set()
        while curr and curr["id"] not in visited:
            visited.add(curr["id"])
            parts.append(curr["name"])
            curr = by_id.get(curr["parent_id"]) if curr.get("parent_id") else None
        parts.reverse()
        paths[cid] = " > ".join(parts)

    return paths


def _get_target_existing_product_ids(conn, target_category_id: int) -> set[int]:
    """Return product IDs already present in target_category_id (primary or linked)."""
    rows = conn.execute(
        text(
            """
            SELECT id AS pid FROM products WHERE category_id = :tcid
            UNION
            SELECT product_id AS pid FROM product_categories WHERE category_id = :tcid
            """
        ),
        {"tcid": target_category_id},
    ).fetchall()
    return {r[0] for r in rows}


@router.get("/categories/{category_id}/reusable-sources")
def get_reusable_source_categories(
    category_id: int,
    include_other_brands: bool = Query(default=False),
    _admin: dict = Depends(get_current_admin),
):
    """Return populated categories ranked by name similarity so products can be linked in 1 click."""
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        target = conn.execute(
            text("SELECT id, brand_id, name FROM categories WHERE id = :id"),
            {"id": category_id},
        ).mappings().first()
        if not target:
            raise HTTPException(status_code=404, detail="Target category not found")

        all_cats = conn.execute(
            text(
                """
                SELECT c.id, c.brand_id, c.parent_id, c.name, c.level, b.name AS brand_name,
                       (SELECT COUNT(DISTINCT x.pid) FROM (
                           SELECT pr.id AS pid FROM products pr WHERE pr.category_id = c.id
                           UNION
                           SELECT pc.product_id AS pid FROM product_categories pc WHERE pc.category_id = c.id
                       ) x) AS product_count
                FROM categories c
                LEFT JOIN brands b ON c.brand_id = b.id
                ORDER BY c.brand_id ASC, c.level ASC, c.sort_order ASC, c.name ASC
                """
            )
        ).mappings().all()

        path_by_id = _build_category_path_lookup(conn)

        target_norm = _normalize_cat_name(target["name"])
        target_words = {w for w in target_norm.split() if len(w) >= 3}

        sources = []
        for c in all_cats:
            if c["id"] == category_id or (c["product_count"] or 0) == 0:
                continue
            if not include_other_brands and c["brand_id"] != target["brand_id"]:
                continue

            cand_norm = _normalize_cat_name(c["name"])
            cand_words = {w for w in cand_norm.split() if len(w) >= 3}

            if cand_norm == target_norm:
                match_type = "exact"
                rank = 0
            elif target_norm in cand_norm or cand_norm in target_norm or (target_words and target_words & cand_words):
                match_type = "similar"
                rank = 1
            else:
                match_type = "other"
                rank = 2

            same_brand_rank = 0 if c["brand_id"] == target["brand_id"] else 1
            sources.append({
                "id": c["id"],
                "brand_id": c["brand_id"],
                "brand_name": c["brand_name"] or "",
                "name": c["name"],
                "full_path": path_by_id.get(c["id"], c["name"]),
                "product_count": int(c["product_count"] or 0),
                "match_type": match_type,
                "_sort": (rank, same_brand_rank, -(c["product_count"] or 0), c["name"].lower()),
            })

        sources.sort(key=lambda item: item["_sort"])
        for s in sources:
            s.pop("_sort", None)

    return {
        "success": True,
        "target": {"id": target["id"], "name": target["name"], "brand_id": target["brand_id"]},
        "sources": sources,
    }


@router.get("/categories/{category_id}/search-reusable-products")
def search_reusable_products(
    category_id: int,
    q: str = Query(default=""),
    include_other_brands: bool = Query(default=False),
    limit: int = Query(default=60, ge=1, le=100),
    _admin: dict = Depends(get_current_admin),
):
    """Search across all existing products by starting letters, model no, or name to link into category_id."""
    init_db()
    query_text = " ".join((q or "").strip().lower().split())
    engine = get_engine()
    with engine.connect() as conn:
        target = conn.execute(
            text("SELECT id, brand_id, name FROM categories WHERE id = :id"),
            {"id": category_id},
        ).mappings().first()
        if not target:
            raise HTTPException(status_code=404, detail="Target category not found")

        path_by_id = _build_category_path_lookup(conn)
        existing_in_target = _get_target_existing_product_ids(conn, category_id)

        where_clauses = ["1=1"]
        params: dict[str, Any] = {
            "target_brand_id": target["brand_id"],
            "limit": limit,
        }
        if not include_other_brands and target["brand_id"] is not None:
            where_clauses.append("p.brand_id = :target_brand_id")

        order_prefix_expr = "0"
        if query_text:
            escaped = _escape_like(query_text)
            params["prefix"] = f"{escaped}%"
            params["contains"] = f"%{escaped}%"
            where_clauses.append(
                """(
                    LOWER(COALESCE(p.model_no, '')) LIKE :contains ESCAPE '|'
                    OR LOWER(COALESCE(p.name, '')) LIKE :contains ESCAPE '|'
                    OR LOWER(COALESCE(p.tags, '')) LIKE :contains ESCAPE '|'
                )"""
            )
            order_prefix_expr = """
                CASE
                    WHEN LOWER(COALESCE(p.model_no, '')) LIKE :prefix ESCAPE '|' THEN 0
                    WHEN LOWER(COALESCE(p.name, '')) LIKE :prefix ESCAPE '|' THEN 1
                    ELSE 2
                END
            """

        where_sql = " AND ".join(where_clauses)
        same_brand_expr = "CASE WHEN p.brand_id = :target_brand_id THEN 0 ELSE 1 END"

        total_matched = conn.execute(
            text(f"SELECT COUNT(*) FROM products p WHERE {where_sql}"),
            params,
        ).scalar() or 0

        rows = conn.execute(
            text(
                f"""
                SELECT p.id, p.model_no, p.name, p.brand, p.brand_id, p.category_id, p.image_url,
                       COALESCE(b.name, p.brand, '') AS brand_name
                FROM products p
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE {where_sql}
                ORDER BY
                    {order_prefix_expr},
                    {same_brand_expr},
                    LOWER(COALESCE(NULLIF(TRIM(p.model_no), ''), p.name, '')) ASC,
                    p.id ASC
                LIMIT :limit
                """
            ),
            params,
        ).mappings().all()

        products = [
            {
                "id": r["id"],
                "model_no": r["model_no"] or "",
                "name": r["name"] or "",
                "brand": r["brand_name"] or r["brand"] or "",
                "brand_id": r["brand_id"],
                "category_id": r["category_id"],
                "category_path": path_by_id.get(r["category_id"], "") if r["category_id"] else "",
                "image_url": r["image_url"] or "",
                "already_in_target": r["id"] in existing_in_target,
            }
            for r in rows
        ]

    return {
        "success": True,
        "products": products,
        "total_matched": int(total_matched),
        "returned": len(products),
    }


@router.get("/categories/{category_id}/products-preview")
def get_category_products_preview(
    category_id: int,
    target_category_id: int | None = Query(default=None),
    _admin: dict = Depends(get_current_admin),
):
    """List products belonging to a category for selective reuse into another category."""
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                """
                SELECT DISTINCT p.id, p.model_no, p.name, p.brand, p.image_url
                FROM products p
                LEFT JOIN product_categories pc ON pc.product_id = p.id
                WHERE p.category_id = :cid OR pc.category_id = :cid
                ORDER BY p.id ASC
                """
            ),
            {"cid": category_id},
        ).mappings().all()

        existing_in_target = (
            _get_target_existing_product_ids(conn, target_category_id)
            if target_category_id
            else set()
        )

        products = [
            {
                "id": r["id"],
                "model_no": r["model_no"],
                "name": r["name"],
                "brand": r["brand"],
                "image_url": r["image_url"] or "",
                "already_in_target": r["id"] in existing_in_target,
            }
            for r in rows
        ]

    return {"success": True, "products": products, "total": len(products)}


@router.post("/categories/{target_category_id}/link-products")
def link_products_to_category(
    target_category_id: int,
    payload: CategoryLinkProductsRequest,
    _admin: dict = Depends(get_current_admin),
):
    """Link existing products (from a source category or explicit product_ids) into target_category_id."""
    init_db()
    if payload.source_category_id is not None and target_category_id == payload.source_category_id:
        raise HTTPException(status_code=400, detail="Source and target categories must be different")

    engine = get_engine()
    with engine.begin() as conn:
        target = conn.execute(
            text("SELECT id, name FROM categories WHERE id = :id"),
            {"id": target_category_id},
        ).mappings().first()
        if not target:
            raise HTTPException(status_code=404, detail="Target category not found")

        source = None
        if payload.source_category_id is not None:
            source = conn.execute(
                text("SELECT id, name FROM categories WHERE id = :id"),
                {"id": payload.source_category_id},
            ).mappings().first()
            if not source:
                raise HTTPException(status_code=404, detail="Source category not found")

            source_rows = conn.execute(
                text(
                    """
                    SELECT DISTINCT p.id
                    FROM products p
                    LEFT JOIN product_categories pc ON pc.product_id = p.id
                    WHERE p.category_id = :scid OR pc.category_id = :scid
                    """
                ),
                {"scid": payload.source_category_id},
            ).fetchall()
            source_ids = [r[0] for r in source_rows]

            if payload.product_ids is not None:
                requested_set = {int(pid) for pid in payload.product_ids}
                chosen_ids = [pid for pid in source_ids if pid in requested_set]
            else:
                chosen_ids = source_ids

            if not chosen_ids:
                raise HTTPException(status_code=400, detail="No products selected or found in source category")
        else:
            requested_ids = list(dict.fromkeys(int(pid) for pid in (payload.product_ids or [])))
            if not requested_ids:
                raise HTTPException(status_code=400, detail="Please select at least one product to link")

            valid_rows = conn.execute(
                text("SELECT id FROM products WHERE id IN :pids").bindparams(
                    bindparam("pids", expanding=True)
                ),
                {"pids": requested_ids},
            ).fetchall()
            valid_set = {r[0] for r in valid_rows}
            chosen_ids = [pid for pid in requested_ids if pid in valid_set]
            if not chosen_ids:
                raise HTTPException(status_code=404, detail="None of the selected products were found")

        existing_set = _get_target_existing_product_ids(conn, target_category_id)

        linked_count = 0
        already_present_count = 0
        for pid in chosen_ids:
            # Ensure product also keeps its own primary category in product_categories
            conn.execute(
                text(
                    """
                    INSERT IGNORE INTO product_categories (product_id, category_id)
                    SELECT id, category_id FROM products WHERE id = :pid AND category_id IS NOT NULL
                    """
                ),
                {"pid": pid},
            )
            if pid in existing_set:
                already_present_count += 1
                continue
            conn.execute(
                text("INSERT IGNORE INTO product_categories (product_id, category_id) VALUES (:pid, :tcid)"),
                {"pid": pid, "tcid": target_category_id},
            )
            existing_set.add(pid)
            linked_count += 1

    if source is not None:
        base_msg = f"Linked {linked_count} product(s) from '{source['name']}' into '{target['name']}'"
    else:
        base_msg = f"Linked {linked_count} selected product(s) into '{target['name']}'"

    return {
        "success": True,
        "linked_count": linked_count,
        "already_present_count": already_present_count,
        "target_category_name": target["name"],
        "source_category_name": source["name"] if source is not None else "",
        "message": base_msg
        + (f" ({already_present_count} already linked)" if already_present_count else ""),
    }


@router.delete("/categories/{category_id}/products/{product_id}")
def unlink_product_from_category(
    category_id: int,
    product_id: int,
    _admin: dict = Depends(get_current_admin),
):
    """Remove a product from one category while preserving it in its other linked categories."""
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        prod = conn.execute(
            text("SELECT id, category_id FROM products WHERE id = :pid"),
            {"pid": product_id},
        ).mappings().first()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")

        other_links = conn.execute(
            text(
                """
                SELECT pc.category_id, c.name
                FROM product_categories pc
                JOIN categories c ON c.id = pc.category_id
                WHERE pc.product_id = :pid AND pc.category_id != :cid
                ORDER BY pc.created_at ASC
                """
            ),
            {"pid": product_id, "cid": category_id},
        ).mappings().all()

        if prod["category_id"] == category_id and not other_links:
            raise HTTPException(
                status_code=400,
                detail="This product is only in this one category. Use Delete Product to remove it permanently.",
            )

        conn.execute(
            text("DELETE FROM product_categories WHERE product_id = :pid AND category_id = :cid"),
            {"pid": product_id, "cid": category_id},
        )

        if prod["category_id"] == category_id and other_links:
            new_primary = other_links[0]
            conn.execute(
                text("UPDATE products SET category_id = :ncid, category_name = :nname WHERE id = :pid"),
                {"ncid": new_primary["category_id"], "nname": new_primary["name"], "pid": product_id},
            )

    return {"success": True, "message": "Product unlinked from this category"}


# -------------------------------------------------------------
# Products Management
# -------------------------------------------------------------
@router.get("/products")
def get_admin_products(
    brand_id: int | None = Query(default=None),
    category_id: int | None = Query(default=None),
    search: str | None = Query(default=None),
    model_no: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=15, ge=1, le=200),
    _admin: dict = Depends(get_current_admin),
):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        where_clauses = ["1=1"]
        params: dict[str, Any] = {}

        if brand_id:
            where_clauses.append("p.brand_id = :brand_id")
            params["brand_id"] = brand_id

        if category_id:
            cat_ids = get_descendant_category_ids(conn, category_id)
            if cat_ids:
                in_clause = ",".join(str(cid) for cid in cat_ids)
                where_clauses.append(
                    f"(p.category_id IN ({in_clause})"
                    f" OR EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id IN ({in_clause})))"
                )

        if model_no and model_no.strip():
            where_clauses.append("p.model_no LIKE :model_no")
            params["model_no"] = f"%{model_no.strip()}%"

        if search and search.strip():
            where_clauses.append(
                "(p.model_no LIKE :search OR p.name LIKE :search OR p.tags LIKE :search OR p.brand LIKE :search OR p.category_name LIKE :search"
                " OR EXISTS (SELECT 1 FROM product_categories pc JOIN categories cat ON cat.id = pc.category_id WHERE pc.product_id = p.id AND cat.name LIKE :search))"
            )
            params["search"] = f"%{search.strip()}%"

        where_sql = " AND ".join(where_clauses)

        # Count total matching rows
        count_sql = f"SELECT COUNT(*) FROM products p WHERE {where_sql}"
        total_count = conn.execute(text(count_sql), params).scalar() or 0

        # Paginated query
        import math
        total_pages = math.ceil(total_count / limit) if total_count > 0 else 1
        offset = (page - 1) * limit

        sql = f"""
            SELECT p.id, p.model_no, p.name, p.brand_id, p.brand, p.category_id, p.category_name,
                   p.description, p.tags, p.image_url, p.brochure_url, p.is_featured, p.created_at
            FROM products p
            WHERE {where_sql}
            ORDER BY p.id DESC
            LIMIT :limit OFFSET :offset
        """
        paginated_params = {**params, "limit": limit, "offset": offset}
        rows = conn.execute(text(sql), paginated_params).mappings().all()
        products = attach_product_details(conn, [dict(r) for r in rows])

    return {
        "success": True,
        "products": products,
        "total": total_count,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
    }


def _insert_product_specifications(conn, product_id: int, specifications: list) -> None:
    """Insert normalized product specifications cleanly while guarding column lengths."""
    for idx, spec in enumerate(specifications, start=1):
        if isinstance(spec, dict):
            k = (spec.get("key") or spec.get("spec_key") or "").strip()
            v = (spec.get("value") or spec.get("spec_value") or "").strip()
        elif isinstance(spec, ProductSpecItem):
            k = spec.key.strip()
            v = spec.value.strip()
        else:
            k, v = "", ""

        if k and v:
            conn.execute(
                text(
                    """
                    INSERT INTO product_specifications (product_id, spec_key, spec_value, display_order)
                    VALUES (:pid, :key, :val, :ord)
                    """
                ),
                {"pid": product_id, "key": k[:255], "val": v, "ord": idx},
            )


@router.post("/products")
def create_product(payload: ProductCreate, _admin: dict = Depends(get_current_admin)):
    init_db()
    model_no = (payload.model_no.strip() if payload.model_no else f"PROD-{slugify(payload.name or 'item')[:6].upper()}")[:100]
    name = (payload.name or model_no).strip()[:255]

    engine = get_engine()
    try:
        with engine.begin() as conn:
            brand_name = payload.brand
            brand_id = payload.brand_id
            if brand_id and not brand_name:
                b_row = conn.execute(text("SELECT name FROM brands WHERE id = :id"), {"id": brand_id}).fetchone()
                if b_row:
                    brand_name = b_row[0]

            category_name = payload.category_name
            category_id = payload.category_id
            if category_id and not category_name:
                c_row = conn.execute(text("SELECT name, brand_id FROM categories WHERE id = :id"), {"id": category_id}).fetchone()
                if c_row:
                    category_name = c_row[0]
                    if not brand_id and c_row[1]:
                        brand_id = c_row[1]

            # Check duplicate model within the same brand and category (primary or linked)
            existing = conn.execute(
                text(
                    """
                    SELECT p.id FROM products p
                    LEFT JOIN product_categories pc ON pc.product_id = p.id
                    WHERE p.model_no = :model_no 
                      AND (
                          p.category_id = :category_id
                          OR (p.category_id IS NULL AND :category_id IS NULL)
                          OR pc.category_id = :category_id
                      )
                      AND (p.brand_id = :brand_id OR (p.brand_id IS NULL AND :brand_id IS NULL))
                    LIMIT 1
                    """
                ),
                {"model_no": model_no, "category_id": category_id, "brand_id": brand_id},
            ).fetchone()
            if existing:
                cat_display = category_name or "this category"
                raise HTTPException(
                    status_code=400,
                    detail=f"Product with model number '{model_no}' already exists in '{cat_display}'. If this model belongs to a different category or subcategory, please select that category.",
                )

            # Determine primary image URL
            primary_image = payload.image_url or ""
            normalized_images: list[dict] = []
            for idx, img in enumerate(payload.images):
                if isinstance(img, str):
                    url_str = img.strip()
                    if url_str:
                        is_p = (idx == 0 and not primary_image) or (url_str == primary_image)
                        normalized_images.append({"url": url_str, "is_primary": is_p, "display_order": idx + 1})
                elif isinstance(img, dict):
                    url_str = img.get("url", "").strip()
                    if url_str:
                        normalized_images.append({
                            "url": url_str,
                            "is_primary": bool(img.get("is_primary")),
                            "display_order": int(img.get("display_order") or idx + 1),
                        })
                elif isinstance(img, ProductImageItem):
                    url_str = img.url.strip()
                    if url_str:
                        normalized_images.append({
                            "url": url_str,
                            "is_primary": img.is_primary,
                            "display_order": img.display_order or idx + 1,
                        })

            if not primary_image and normalized_images:
                primary_image = normalized_images[0]["url"]
                normalized_images[0]["is_primary"] = True

            result = conn.execute(
                text(
                    """
                    INSERT INTO products (
                        model_no, name, brand_id, brand, category_id, category_name,
                        description, tags, image_url, brochure_url, is_featured
                    )
                    VALUES (
                        :model_no, :name, :brand_id, :brand, :category_id, :category_name,
                        :description, :tags, :image_url, :brochure_url, :is_featured
                    )
                    """
                ),
                {
                    "model_no": model_no,
                    "name": name,
                    "brand_id": brand_id,
                    "brand": brand_name or "Maxsel",
                    "category_id": category_id,
                    "category_name": category_name or "General",
                    "description": payload.description or "",
                    "tags": payload.tags or "",
                    "image_url": primary_image,
                    "brochure_url": payload.brochure_url or "",
                    "is_featured": 1 if payload.is_featured else 0,
                },
            )
            product_id = result.lastrowid

            # Record primary and any extra category links
            cat_ids_to_link = []
            if category_id:
                cat_ids_to_link.append(int(category_id))
            for extra_cid in payload.extra_category_ids:
                if extra_cid and int(extra_cid) not in cat_ids_to_link:
                    cat_ids_to_link.append(int(extra_cid))
            for cid_link in cat_ids_to_link:
                conn.execute(
                    text("INSERT IGNORE INTO product_categories (product_id, category_id) VALUES (:pid, :cid)"),
                    {"pid": product_id, "cid": cid_link},
                )

            # Insert images
            for im in normalized_images:
                conn.execute(
                    text(
                        """
                        INSERT INTO product_images (product_id, image_url, is_primary, display_order)
                        VALUES (:pid, :url, :is_p, :ord)
                        """
                    ),
                    {
                        "pid": product_id,
                        "url": im["url"],
                        "is_p": 1 if im["is_primary"] else 0,
                        "ord": im["display_order"],
                    },
                )

            # Insert specifications
            _insert_product_specifications(conn, product_id, payload.specifications)

        return {"success": True, "product_id": product_id, "model_no": model_no}
    except HTTPException:
        raise
    except IntegrityError as exc:
        err_str = str(exc)
        if "Duplicate entry" in err_str and "model_no" in err_str:
            # Drop leftover unique index if present on database
            try:
                with engine.begin() as drop_conn:
                    drop_conn.execute(text("ALTER TABLE products DROP INDEX `model_no`"))
            except Exception:
                pass
            raise HTTPException(
                status_code=400,
                detail=f"Model number '{model_no}' already exists in this database. Unique index dropped - please click save again.",
            )
        raise HTTPException(status_code=400, detail=f"Database constraint error: {err_str}")
    except Exception as exc:
        logger.exception("create_product failed for model_no=%s category_id=%s", model_no, payload.category_id)
        raise HTTPException(status_code=500, detail=f"Failed to create product: {str(exc)}")


@router.get("/products/{product_id}")
def get_admin_product_by_id(product_id: int, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        row = conn.execute(
            text(
                """
                SELECT p.id, p.model_no, p.name, p.brand_id, p.brand, p.category_id, p.category_name,
                       p.description, p.tags, p.image_url, p.brochure_url, p.is_featured, p.created_at
                FROM products p
                WHERE p.id = :id
                """
            ),
            {"id": product_id},
        ).mappings().fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Product not found")

        products = attach_product_details(conn, [dict(row)])
        return {"success": True, "product": products[0]}


@router.put("/products/{product_id}")
def update_product(product_id: int, payload: ProductUpdate, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        existing = conn.execute(
            text("SELECT id FROM products WHERE id = :id"), {"id": product_id}
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Product not found")

        brand_name = payload.brand
        brand_id = payload.brand_id
        if brand_id and not brand_name:
            b_row = conn.execute(text("SELECT name FROM brands WHERE id = :id"), {"id": brand_id}).fetchone()
            if b_row:
                brand_name = b_row[0]

        category_name = payload.category_name
        category_id = payload.category_id
        if category_id and not category_name:
            c_row = conn.execute(text("SELECT name, brand_id FROM categories WHERE id = :id"), {"id": category_id}).fetchone()
            if c_row:
                category_name = c_row[0]
                if not brand_id and c_row[1]:
                    brand_id = c_row[1]

        model_no = (payload.model_no.strip()[:100]) if payload.model_no else ""
        if model_no:
            dup = conn.execute(
                text(
                    """
                    SELECT id FROM products 
                    WHERE model_no = :model_no 
                      AND (category_id = :category_id OR (category_id IS NULL AND :category_id IS NULL))
                      AND (brand_id = :brand_id OR (brand_id IS NULL AND :brand_id IS NULL))
                      AND id != :id
                    LIMIT 1
                    """
                ),
                {"model_no": model_no, "category_id": category_id, "brand_id": brand_id, "id": product_id},
            ).fetchone()
            if dup:
                cat_display = category_name or "this category"
                raise HTTPException(
                    status_code=400,
                    detail=f"Product with model number '{model_no}' already exists in '{cat_display}'.",
                )

        primary_image = payload.image_url or ""
        normalized_images: list[dict] = []
        for idx, img in enumerate(payload.images):
            if isinstance(img, str):
                url_str = img.strip()
                if url_str:
                    is_p = (idx == 0 and not primary_image) or (url_str == primary_image)
                    normalized_images.append({"url": url_str, "is_primary": is_p, "display_order": idx + 1})
            elif isinstance(img, dict):
                url_str = img.get("url", "").strip()
                if url_str:
                    normalized_images.append({
                        "url": url_str,
                        "is_primary": bool(img.get("is_primary")),
                        "display_order": int(img.get("display_order") or idx + 1),
                    })
            elif isinstance(img, ProductImageItem):
                url_str = img.url.strip()
                if url_str:
                    normalized_images.append({
                        "url": url_str,
                        "is_primary": img.is_primary,
                        "display_order": img.display_order or idx + 1,
                    })

        if not primary_image and normalized_images:
            primary_image = normalized_images[0]["url"]
            normalized_images[0]["is_primary"] = True

        name = (payload.name or model_no).strip()[:255]

        conn.execute(
            text(
                """
                UPDATE products
                SET model_no = :model_no,
                    name = :name,
                    brand_id = :brand_id,
                    brand = :brand,
                    category_id = :category_id,
                    category_name = :category_name,
                    description = :description,
                    tags = :tags,
                    image_url = :image_url,
                    brochure_url = :brochure_url,
                    is_featured = :is_featured
                WHERE id = :id
                """
            ),
            {
                "id": product_id,
                "model_no": model_no,
                "name": name,
                "brand_id": brand_id,
                "brand": brand_name or "Maxsel",
                "category_id": category_id,
                "category_name": category_name or "General",
                "description": payload.description or "",
                "tags": payload.tags or "",
                "image_url": primary_image,
                "brochure_url": payload.brochure_url or "",
                "is_featured": 1 if payload.is_featured else 0,
            },
        )

        # Sync category links in product_categories
        if payload.category_ids is not None:
            desired_cids = []
            if category_id:
                desired_cids.append(int(category_id))
            for cid_item in payload.category_ids:
                if cid_item and int(cid_item) not in desired_cids:
                    desired_cids.append(int(cid_item))
            conn.execute(text("DELETE FROM product_categories WHERE product_id = :pid"), {"pid": product_id})
            for cid_link in desired_cids:
                conn.execute(
                    text("INSERT IGNORE INTO product_categories (product_id, category_id) VALUES (:pid, :cid)"),
                    {"pid": product_id, "cid": cid_link},
                )
        elif category_id:
            conn.execute(
                text("INSERT IGNORE INTO product_categories (product_id, category_id) VALUES (:pid, :cid)"),
                {"pid": product_id, "cid": int(category_id)},
            )

        # Replace images
        conn.execute(text("DELETE FROM product_images WHERE product_id = :pid"), {"pid": product_id})
        for im in normalized_images:
            conn.execute(
                text(
                    """
                    INSERT INTO product_images (product_id, image_url, is_primary, display_order)
                    VALUES (:pid, :url, :is_p, :ord)
                    """
                ),
                {
                    "pid": product_id,
                    "url": im["url"],
                    "is_p": 1 if im["is_primary"] else 0,
                    "ord": im["display_order"],
                },
            )

        # Replace specifications
        conn.execute(text("DELETE FROM product_specifications WHERE product_id = :pid"), {"pid": product_id})
        _insert_product_specifications(conn, product_id, payload.specifications)

    return {"success": True, "message": "Product updated successfully"}


@router.post("/products/batch")
def create_products_batch(payload: BatchProductCreate, _admin: dict = Depends(get_current_admin)):
    init_db()
    if not payload.products:
        raise HTTPException(status_code=400, detail="No products provided")

    created_ids = []
    try:
        for item in payload.products:
            # Inherit batch brand and category if missing
            if not item.brand_id:
                item.brand_id = payload.brand_id
            if not item.brand and payload.brand:
                item.brand = payload.brand
            if not item.category_id:
                item.category_id = payload.category_id
            if not item.category_name and payload.category_name:
                item.category_name = payload.category_name

            res = create_product(item, _admin=_admin)
            created_ids.append(res["product_id"])

        return {"success": True, "created_count": len(created_ids), "product_ids": created_ids}
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("create_products_batch failed for category_id=%s", payload.category_id)
        raise HTTPException(status_code=500, detail=f"Batch product creation failed: {str(exc)}")


@router.delete("/products/{product_id}")
def delete_product(product_id: int, _admin: dict = Depends(get_current_admin)):
    init_db()
    engine = get_engine()
    with engine.begin() as conn:
        prod = conn.execute(text("SELECT id, name FROM products WHERE id = :id"), {"id": product_id}).fetchone()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")

        conn.execute(text("DELETE FROM products WHERE id = :id"), {"id": product_id})
    return {"success": True, "message": f"Product {prod[1]} deleted"}

