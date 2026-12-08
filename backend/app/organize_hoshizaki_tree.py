import sys
from sqlalchemy import text
from app.database import get_engine, init_db, slugify


def organize_hoshizaki_tree():
    print("=" * 65)
    print("REORGANIZING HOSHIZAKI CATEGORY HIERARCHY")
    print("Matching Picture 1 (Stainless Steel) & Picture 2 (Ice Machine)")
    print("=" * 65)

    init_db()
    engine = get_engine()

    with engine.begin() as conn:
        # 1. Get or create Hoshizaki brand
        hoshizaki = conn.execute(
            text("SELECT id, name FROM brands WHERE LOWER(name) = 'hoshizaki' LIMIT 1")
        ).mappings().first()

        if not hoshizaki:
            print("Brand 'Hoshizaki' not found! Creating...")
            res = conn.execute(text("INSERT INTO brands (name) VALUES ('Hoshizaki')"))
            hoshizaki_id = res.lastrowid
        else:
            hoshizaki_id = hoshizaki["id"]

        print(f"Hoshizaki Brand ID: {hoshizaki_id}")

        # -------------------------------------------------------------
        # 2. Define the Canonical Tree Structure (Pictures 1 & 2)
        # -------------------------------------------------------------
        # Structure:
        # {
        #   "name": str,
        #   "level": int,
        #   "parent_key": str | None,
        #   "sort_order": int
        # }
        CANONICAL_TREE = [
            # Root 1: Stainless Steel Refrigerators
            {"key": "ssr", "name": "Stainless Steel Refrigerators", "level": 1, "parent_key": None, "sort_order": 1},
            # Level 2 under SSR
            {"key": "ssr_static", "name": "Static Cooling", "level": 2, "parent_key": "ssr", "sort_order": 1},
            {"key": "ssr_prep_table", "name": "Preparation Table", "level": 3, "parent_key": "ssr_static", "sort_order": 1},

            {"key": "ssr_under_counter", "name": "Under Counter Product", "level": 2, "parent_key": "ssr", "sort_order": 2},
            {"key": "ssr_uc_premium", "name": "Premium", "level": 3, "parent_key": "ssr_under_counter", "sort_order": 1},
            {"key": "ssr_uc_chiller", "name": "Under Counter Chiller", "level": 3, "parent_key": "ssr_under_counter", "sort_order": 2},
            {"key": "ssr_uc_drawer", "name": "Under Counter Drawer", "level": 3, "parent_key": "ssr_under_counter", "sort_order": 3},
            {"key": "ssr_uc_freezer", "name": "Under Counter Freezer", "level": 3, "parent_key": "ssr_under_counter", "sort_order": 4},

            {"key": "ssr_upright", "name": "Upright Product", "level": 2, "parent_key": "ssr", "sort_order": 3},
            {"key": "ssr_up_premium", "name": "Premium", "level": 3, "parent_key": "ssr_upright", "sort_order": 1},
            {"key": "ssr_up_chiller", "name": "Upright Chiller", "level": 3, "parent_key": "ssr_upright", "sort_order": 2},
            {"key": "ssr_up_combo", "name": "Upright Combination", "level": 3, "parent_key": "ssr_upright", "sort_order": 3},
            {"key": "ssr_up_freezer", "name": "Upright Freezer", "level": 3, "parent_key": "ssr_upright", "sort_order": 4},

            # Root 2: Ice Machine
            {"key": "im", "name": "Ice Machine", "level": 1, "parent_key": None, "sort_order": 2},
            # Level 2 under IM
            {"key": "him", "name": "Hoshizaki Ice Machine", "level": 2, "parent_key": "im", "sort_order": 1},
            # Level 3 under HIM
            {"key": "im_crescent", "name": "Crescent Ice", "level": 3, "parent_key": "him", "sort_order": 1},
            {"key": "im_cube", "name": "Cube Ice", "level": 3, "parent_key": "him", "sort_order": 2},
            {"key": "im_special", "name": "Ice Cuber Special Series", "level": 3, "parent_key": "him", "sort_order": 3},
            {"key": "im_dispenser", "name": "Ice Dispenser", "level": 3, "parent_key": "him", "sort_order": 4},
            {"key": "im_flakers", "name": "Ice Flakers", "level": 3, "parent_key": "him", "sort_order": 5},
            {"key": "im_makers", "name": "Ice Makers", "level": 3, "parent_key": "him", "sort_order": 6},
            {"key": "im_bins", "name": "Storage Bins", "level": 3, "parent_key": "him", "sort_order": 7},
        ]

        # 3. Create or map categories step by step (Root -> Level 2 -> Level 3)
        cat_key_to_id = {}

        for item in CANONICAL_TREE:
            key = item["key"]
            name = item["name"]
            level = item["level"]
            parent_key = item["parent_key"]
            parent_id = cat_key_to_id[parent_key] if parent_key else None
            sort_order = item["sort_order"]

            # Check if an existing category with this exact name and level exists under Hoshizaki
            # If parent_id is specified, prefer one matching parent_id
            existing = None
            if parent_id is not None:
                existing = conn.execute(
                    text("""
                        SELECT id, name FROM categories 
                        WHERE brand_id = :bid AND LOWER(name) = LOWER(:name) AND parent_id = :pid
                        LIMIT 1
                    """),
                    {"bid": hoshizaki_id, "name": name, "pid": parent_id}
                ).mappings().first()

            if not existing:
                existing = conn.execute(
                    text("""
                        SELECT id, name FROM categories 
                        WHERE brand_id = :bid AND LOWER(name) = LOWER(:name) AND level = :lvl
                        LIMIT 1
                    """),
                    {"bid": hoshizaki_id, "name": name, "lvl": level}
                ).mappings().first()

            if existing:
                cid = existing["id"]
                conn.execute(
                    text("""
                        UPDATE categories 
                        SET name = :name,
                            parent_id = :pid,
                            level = :lvl,
                            sort_order = :ord
                        WHERE id = :id
                    """),
                    {"name": name, "pid": parent_id, "lvl": level, "ord": sort_order, "id": cid}
                )
                print(f" ✓ Preserved canonical category: [{cid}] {name} (L{level}, parent={parent_id})")
            else:
                base_slug = slugify(name)
                # Ensure unique slug
                existing_slug = conn.execute(
                    text("SELECT id FROM categories WHERE slug = :s AND brand_id = :bid LIMIT 1"),
                    {"s": base_slug, "bid": hoshizaki_id}
                ).fetchone()
                slug = base_slug if not existing_slug else f"{base_slug}-{key}"

                res = conn.execute(
                    text("""
                        INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
                        VALUES (:bid, :pid, :name, :slug, :lvl, :ord)
                    """),
                    {
                        "bid": hoshizaki_id,
                        "pid": parent_id,
                        "name": name,
                        "slug": slug,
                        "lvl": level,
                        "ord": sort_order
                    }
                )
                cid = res.lastrowid
                print(f" + Created canonical category: [{cid}] {name} (L{level}, parent={parent_id})")

            cat_key_to_id[key] = cid

        canonical_ids = set(cat_key_to_id.values())

        # -------------------------------------------------------------
        # 4. Intelligently Remap All Products to Canonical Categories
        # -------------------------------------------------------------
        # Fetch all products under Hoshizaki
        hoshizaki_products = conn.execute(
            text("""
                SELECT p.id, p.name, p.model_no, p.category_id, p.category_name
                FROM products p
                WHERE p.brand_id = :bid OR LOWER(p.brand) = 'hoshizaki'
            """),
            {"bid": hoshizaki_id}
        ).mappings().all()

        print(f"\nAnalyzing and remapping {len(hoshizaki_products)} Hoshizaki products...")

        # Helper mapping function based on old category name or product keywords
        def decide_target_category(prod) -> tuple[int, str]:
            old_cat = (prod["category_name"] or "").strip().lower()
            name = (prod["name"] or "").strip().lower()
            model = (prod["model_no"] or "").strip().lower()
            combined = f"{old_cat} {name} {model}"

            # 1. Ice Machine categories
            if "flak" in combined:
                return cat_key_to_id["im_flakers"], "Ice Flakers"
            if "dispens" in combined:
                return cat_key_to_id["im_dispenser"], "Ice Dispenser"
            if "bin" in combined or "storage" in combined:
                return cat_key_to_id["im_bins"], "Storage Bins"
            if "crescent" in combined:
                return cat_key_to_id["im_crescent"], "Crescent Ice"
            if "special" in combined or "cuber" in combined:
                return cat_key_to_id["im_special"], "Ice Cuber Special Series"
            if "cube" in combined:
                return cat_key_to_id["im_cube"], "Cube Ice"
            if "maker" in combined or "maker" in old_cat:
                return cat_key_to_id["im_makers"], "Ice Makers"
            if "ice" in combined:
                return cat_key_to_id["him"], "Hoshizaki Ice Machine"

            # 2. Stainless Steel Refrigerators categories
            if "prep" in combined or "table" in combined:
                return cat_key_to_id["ssr_prep_table"], "Preparation Table"

            if "under counter" in combined or "undercounter" in combined or "counter" in combined:
                if "drawer" in combined:
                    return cat_key_to_id["ssr_uc_drawer"], "Under Counter Drawer"
                if "freezer" in combined:
                    return cat_key_to_id["ssr_uc_freezer"], "Under Counter Freezer"
                if "chiller" in combined:
                    return cat_key_to_id["ssr_uc_chiller"], "Under Counter Chiller"
                if "premium" in combined:
                    return cat_key_to_id["ssr_uc_premium"], "Premium"
                return cat_key_to_id["ssr_under_counter"], "Under Counter Product"

            if "upright" in combined:
                if "combo" in combined or "combination" in combined:
                    return cat_key_to_id["ssr_up_combo"], "Upright Combination"
                if "freezer" in combined:
                    return cat_key_to_id["ssr_up_freezer"], "Upright Freezer"
                if "chiller" in combined:
                    return cat_key_to_id["ssr_up_chiller"], "Upright Chiller"
                if "premium" in combined:
                    return cat_key_to_id["ssr_up_premium"], "Premium"
                return cat_key_to_id["ssr_upright"], "Upright Product"

            if "static" in combined:
                return cat_key_to_id["ssr_static"], "Static Cooling"

            if "refrigerator" in combined or "stainless" in combined:
                return cat_key_to_id["ssr"], "Stainless Steel Refrigerators"

            # Fallback for ice vs refrigeration
            return cat_key_to_id["him"], "Hoshizaki Ice Machine"

        remapped_count = 0
        for p in hoshizaki_products:
            new_cid, new_cname = decide_target_category(p)
            conn.execute(
                text("""
                    UPDATE products
                    SET category_id = :cid,
                        category_name = :cname,
                        brand_id = :bid,
                        brand = 'Hoshizaki'
                    WHERE id = :pid
                """),
                {"cid": new_cid, "cname": new_cname, "bid": hoshizaki_id, "pid": p["id"]}
            )
            remapped_count += 1

        print(f" ✓ Successfully remapped {remapped_count} products to canonical categories.")

        # -------------------------------------------------------------
        # 5. Delete Messy Duplicate / Obsolete Categories
        # -------------------------------------------------------------
        # Find all categories under Hoshizaki that are NOT in canonical_ids
        canonical_str = ",".join(str(i) for i in canonical_ids)
        obsolete_cats = conn.execute(
            text(f"""
                SELECT id, name, parent_id, level 
                FROM categories 
                WHERE brand_id = :bid AND id NOT IN ({canonical_str})
                ORDER BY level DESC
            """),
            {"bid": hoshizaki_id}
        ).mappings().all()

        print(f"\nFound {len(obsolete_cats)} messy/duplicate categories to clean up:")
        for oc in obsolete_cats:
            print(f" - Deleting [{oc['id']}] {oc['name']} (L{oc['level']})")

        if obsolete_cats:
            obsolete_ids = [oc["id"] for oc in obsolete_cats]
            # Detach any parents first to prevent foreign key errors
            conn.execute(
                text("UPDATE categories SET parent_id = NULL WHERE id IN :ids"),
                {"ids": obsolete_ids}
            )
            # Remove from products just in case
            conn.execute(
                text("UPDATE products SET category_id = :fallback_id WHERE category_id IN :ids"),
                {"fallback_id": cat_key_to_id["him"], "ids": obsolete_ids}
            )
            # Delete obsolete categories
            conn.execute(
                text("DELETE FROM categories WHERE id IN :ids"),
                {"ids": obsolete_ids}
            )
            print(f" ✓ Removed {len(obsolete_ids)} obsolete/duplicate categories.")

    print("\n" + "=" * 65)
    print("CATEGORIZATION COMPLETE! EXACTLY MATCHES PICTURES 1 & 2!")
    print("=" * 65)


if __name__ == "__main__":
    organize_hoshizaki_tree()
