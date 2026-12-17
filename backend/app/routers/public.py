from typing import Any
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.category_utils import (
    attach_product_details,
    build_category_tree,
    get_descendant_category_ids,
)
from app.database import get_engine, init_db

router = APIRouter(prefix="/api", tags=["public"])


class EnquiryItemInput(BaseModel):
    id: int | str | None = None
    name: str = "Unknown Product"
    model_no: str = ""
    category_name: str = ""
    price: float = 0.0
    quantity: int = 1


class EnquiryCreate(BaseModel):
    fullName: str
    phoneNumber: str
    email: str
    productCategory: str = ""
    requirements: str = ""
    items: list[EnquiryItemInput] = Field(default_factory=list)


def _escape_like(value: str) -> str:
    """Escape SQL LIKE wildcards using '|' as the escape character."""
    return value.replace("|", "||").replace("%", "|%").replace("_", "|_")


@router.get("/search")
def global_site_search(
    q: str = Query(default=""),
    limit: int = Query(default=8, ge=1, le=20),
):
    """Fast lightweight search across brands, categories, and products for navbar autocomplete."""
    query_text = " ".join((q or "").strip().lower().split())
    if not query_text:
        return {"success": True, "brands": [], "categories": [], "products": []}

    init_db()
    escaped = _escape_like(query_text)
    params = {
        "prefix": f"{escaped}%",
        "contains": f"%{escaped}%",
        "limit": limit,
    }

    engine = get_engine()
    with engine.connect() as conn:
        brand_rows = conn.execute(
            text(
                """
                SELECT id, name
                FROM brands
                WHERE LOWER(name) LIKE :contains ESCAPE '|'
                ORDER BY
                    CASE WHEN LOWER(name) LIKE :prefix ESCAPE '|' THEN 0 ELSE 1 END,
                    name ASC
                LIMIT 5
                """
            ),
            params,
        ).mappings().all()

        all_cat_rows = conn.execute(
            text("SELECT id, parent_id, name FROM categories")
        ).mappings().all()
        cat_by_id = {r["id"]: dict(r) for r in all_cat_rows}

        def _build_cat_path(cid: int) -> str:
            parts = []
            curr = cat_by_id.get(cid)
            visited = set()
            while curr and curr["id"] not in visited:
                visited.add(curr["id"])
                parts.append(curr["name"])
                curr = cat_by_id.get(curr["parent_id"]) if curr.get("parent_id") else None
            parts.reverse()
            return " > ".join(parts)

        cat_rows = conn.execute(
            text(
                """
                SELECT c.id, c.brand_id, c.name, COALESCE(b.name, '') AS brand_name
                FROM categories c
                LEFT JOIN brands b ON b.id = c.brand_id
                WHERE LOWER(c.name) LIKE :contains ESCAPE '|'
                ORDER BY
                    CASE WHEN LOWER(c.name) LIKE :prefix ESCAPE '|' THEN 0 ELSE 1 END,
                    c.level ASC,
                    c.name ASC
                LIMIT 6
                """
            ),
            params,
        ).mappings().all()

        categories = [
            {
                "id": c["id"],
                "brand_id": c["brand_id"],
                "brand_name": c["brand_name"],
                "name": c["name"],
                "full_path": _build_cat_path(c["id"]),
            }
            for c in cat_rows
        ]

        product_rows = conn.execute(
            text(
                """
                SELECT p.id, p.model_no, p.name,
                       COALESCE(b.name, p.brand, '') AS brand,
                       p.brand_id, p.category_id, p.category_name, p.image_url
                FROM products p
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE LOWER(COALESCE(p.model_no, '')) LIKE :contains ESCAPE '|'
                   OR LOWER(COALESCE(p.name, '')) LIKE :contains ESCAPE '|'
                   OR LOWER(COALESCE(p.tags, '')) LIKE :contains ESCAPE '|'
                   OR LOWER(COALESCE(b.name, p.brand, '')) LIKE :contains ESCAPE '|'
                ORDER BY
                    CASE
                        WHEN LOWER(COALESCE(p.model_no, '')) LIKE :prefix ESCAPE '|' THEN 0
                        WHEN LOWER(COALESCE(p.name, '')) LIKE :prefix ESCAPE '|' THEN 1
                        ELSE 2
                    END,
                    LOWER(COALESCE(NULLIF(TRIM(p.model_no), ''), p.name, '')) ASC,
                    p.id ASC
                LIMIT :limit
                """
            ),
            params,
        ).mappings().all()

    return {
        "success": True,
        "brands": [dict(b) for b in brand_rows],
        "categories": categories,
        "products": [
            {
                "id": p["id"],
                "model_no": p["model_no"] or "",
                "name": p["name"] or "",
                "brand": p["brand"] or "",
                "brand_id": p["brand_id"],
                "category_id": p["category_id"],
                "category_name": p["category_name"] or "",
                "image_url": p["image_url"] or "",
            }
            for p in product_rows
        ],
    }


@router.get("/brands")
def get_public_brands():
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        rows = conn.execute(
            text("SELECT id, name FROM brands ORDER BY name ASC")
        ).mappings().all()
    return {"success": True, "brands": [dict(r) for r in rows]}


@router.get("/categories")
def get_public_categories(
    brand_id: int | None = Query(default=None),
    as_tree: bool = Query(default=False),
):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        sql = """
            SELECT c.id, c.brand_id, c.parent_id, c.name, c.slug, c.level,
                   c.capacity_note, c.is_new, c.sort_order,
                   b.name AS brand_name,
                   (SELECT COUNT(DISTINCT x.pid) FROM (
                       SELECT p.id AS pid FROM products p WHERE p.category_id = c.id
                       UNION
                       SELECT pc.product_id AS pid FROM product_categories pc WHERE pc.category_id = c.id
                   ) x) AS product_count
            FROM categories c
            LEFT JOIN brands b ON c.brand_id = b.id
            WHERE 1=1
        """
        params: dict[str, Any] = {}
        if brand_id:
            sql += " AND c.brand_id = :brand_id"
            params["brand_id"] = brand_id

        sql += " ORDER BY c.brand_id ASC, c.level ASC, c.sort_order ASC, c.name ASC"
        rows = conn.execute(text(sql), params).mappings().all()
        cat_list = [dict(r) for r in rows]

        if as_tree:
            tree = build_category_tree(cat_list)
            return {"success": True, "categories": tree}

        # Build full_path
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

    return {"success": True, "categories": cat_list}


@router.get("/products")
def get_public_products(
    category: str | None = Query(default=None),
    category_id: int | None = Query(default=None),
    brand_id: int | None = Query(default=None),
    brand: str | None = Query(default=None),
    search: str | None = Query(default=None),
):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        sql = """
            SELECT p.id, p.model_no, p.name, p.brand_id, p.brand, p.category_id, p.category_name,
                   p.description, p.tags, p.image_url, p.brochure_url, p.is_featured, p.created_at
            FROM products p
            WHERE 1=1
        """
        params: dict[str, Any] = {}

        if brand_id:
            sql += " AND p.brand_id = :brand_id"
            params["brand_id"] = brand_id
        elif brand and brand.strip() and brand.lower() != "all":
            sql += " AND LOWER(p.brand) = :brand"
            params["brand"] = brand.strip().lower()

        if category_id:
            # Match this category and ALL subcategories recursively (primary or linked)
            cat_ids = get_descendant_category_ids(conn, category_id)
            if cat_ids:
                in_clause = ",".join(str(cid) for cid in cat_ids)
                sql += (
                    f" AND (p.category_id IN ({in_clause})"
                    f" OR EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id IN ({in_clause})))"
                )
        elif category and category.strip() and category.lower() != "all":
            # Match by name or slug
            cat_match = conn.execute(
                text("SELECT id FROM categories WHERE LOWER(name) = :cat OR LOWER(slug) = :cat"),
                {"cat": category.strip().lower()},
            ).fetchall()
            if cat_match:
                all_ids = []
                for (cid,) in cat_match:
                    all_ids.extend(get_descendant_category_ids(conn, cid))
                in_clause = ",".join(str(cid) for cid in set(all_ids))
                sql += (
                    f" AND (p.category_id IN ({in_clause})"
                    f" OR EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id IN ({in_clause}))"
                    f" OR LOWER(p.category_name) = :cat)"
                )
                params["cat"] = category.strip().lower()
            else:
                sql += " AND LOWER(p.category_name) = :cat"
                params["cat"] = category.strip().lower()

        if search and search.strip():
            sql += " AND (LOWER(p.model_no) LIKE :q OR LOWER(p.name) LIKE :q OR LOWER(p.tags) LIKE :q OR LOWER(p.brand) LIKE :q)"
            params["q"] = f"%{search.strip().lower()}%"

        sql += " ORDER BY p.is_featured DESC, p.id DESC"
        rows = conn.execute(text(sql), params).mappings().all()
        products = attach_product_details(conn, [dict(r) for r in rows])

    return {"success": True, "products": products, "total": len(products)}


@router.get("/products/{identifier}")
def get_public_product_detail(identifier: str):
    init_db()
    engine = get_engine()
    with engine.connect() as conn:
        row = None
        if identifier.isdigit():
            row = conn.execute(
                text("SELECT * FROM products WHERE id = :id LIMIT 1"),
                {"id": int(identifier)},
            ).mappings().first()

        if not row:
            row = conn.execute(
                text("SELECT * FROM products WHERE model_no = :m LIMIT 1"),
                {"m": identifier},
            ).mappings().first()

        if not row:
            raise HTTPException(status_code=404, detail="Product not found")

        products = attach_product_details(conn, [dict(row)])
        product = products[0]

    return {"success": True, "product": product}


@router.post("/enquiries")
def create_enquiry(payload: EnquiryCreate):
    name = payload.fullName.strip()
    phone = payload.phoneNumber.strip()
    email = payload.email.strip()

    if not name or not phone or not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Name, phone number, and email are required.",
        )

    init_db()
    total_items = sum(it.quantity for it in payload.items) if payload.items else 0

    engine = get_engine()
    with engine.begin() as conn:
        res = conn.execute(
            text(
                """
                INSERT INTO enquiries (full_name, phone_number, email, product_category, requirements, total_items)
                VALUES (:full_name, :phone, :email, :cat, :req, :total)
                """
            ),
            {
                "full_name": name,
                "phone": phone,
                "email": email,
                "cat": payload.productCategory or "",
                "req": payload.requirements or "",
                "total": total_items,
            },
        )
        enquiry_id = res.lastrowid

        for item in payload.items:
            conn.execute(
                text(
                    """
                    INSERT INTO enquiry_items (enquiry_id, product_id, product_name, model_no, category_name, price, quantity)
                    VALUES (:eid, :pid, :name, :model, :cat, :price, :qty)
                    """
                ),
                {
                    "eid": enquiry_id,
                    "pid": int(item.id) if str(item.id).isdigit() else None,
                    "name": item.name,
                    "model": item.model_no,
                    "cat": item.category_name,
                    "price": item.price,
                    "qty": item.quantity,
                },
            )

    return {
        "success": True,
        "message": "Enquiry received successfully",
        "enquiryId": enquiry_id,
    }

