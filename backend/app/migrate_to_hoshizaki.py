import sys
from sqlalchemy import text
from app.database import get_engine, init_db
from app.category_utils import get_descendant_category_ids


def migrate_western_to_hoshizaki():
    print("=" * 60)
    print("MIGRATION: Moving Stainless Steel Refrigerators & Ice Machines to Hoshizaki")
    print("=" * 60)

    init_db()
    engine = get_engine()

    with engine.begin() as conn:
        # 1. Fetch Hoshizaki and Western brand IDs
        hoshizaki = conn.execute(
            text("SELECT id, name FROM brands WHERE LOWER(name) = 'hoshizaki' LIMIT 1")
        ).mappings().first()

        if not hoshizaki:
            print("Creating brand 'Hoshizaki' since it does not exist yet...")
            res = conn.execute(text("INSERT INTO brands (name) VALUES ('Hoshizaki')"))
            hoshizaki_id = res.lastrowid
            hoshizaki_name = "Hoshizaki"
        else:
            hoshizaki_id = hoshizaki["id"]
            hoshizaki_name = hoshizaki["name"]

        print(f"Target Brand: {hoshizaki_name} (ID: {hoshizaki_id})")

        # 2. Search for categories to move under Western or general
        # A) Stainless Steel Refrigerators (and its subcategories: Static Cooling, Under Counter, Upright)
        # B) Ice Machine / Hoshizaki Ice Machine (and its subcategories: Crescent Ice, Cube Ice, etc.)
        candidate_queries = [
            "name LIKE '%Stainless Steel%'",
            "name LIKE '%Stainless%'",
            "name LIKE '%Hoshizaki Ice%'",
            "name LIKE '%Ice Machine%'",
        ]

        where_cond = " OR ".join(candidate_queries)
        matched_categories = conn.execute(
            text(f"""
                SELECT id, brand_id, parent_id, name, level 
                FROM categories 
                WHERE {where_cond}
            """)
        ).mappings().all()

        if not matched_categories:
            print("No matching categories found. Check category names in the database.")
            return

        print(f"\nFound {len(matched_categories)} matching candidate category rows:")
        for c in matched_categories:
            print(f" - [{c['id']}] {c['name']} (Brand ID: {c['brand_id']}, Parent ID: {c['parent_id']}, Level: {c['level']})")

        # 3. Determine all category IDs to migrate (roots and all their children)
        all_category_ids_to_move = set()
        for c in matched_categories:
            # If this is a root category or directly requested category, gather all descendants
            descendants = get_descendant_category_ids(conn, c["id"])
            all_category_ids_to_move.update(descendants)

        print(f"\nTotal unique categories (including subcategories) to migrate: {len(all_category_ids_to_move)}")

        if not all_category_ids_to_move:
            print("No categories to move.")
            return

        id_list_str = ",".join(str(cid) for cid in all_category_ids_to_move)

        # 4. Check if top-level moved categories have parents outside the move set
        # If so, detach them so they become Level 1 top-level categories under Hoshizaki
        for c in matched_categories:
            if c["parent_id"] and c["parent_id"] not in all_category_ids_to_move:
                print(f"Detaching category '{c['name']}' from parent {c['parent_id']} to make it top-level (Level 1) under Hoshizaki.")
                conn.execute(
                    text("UPDATE categories SET parent_id = NULL, level = 1 WHERE id = :id"),
                    {"id": c["id"]}
                )

        # 5. Move all categories to Hoshizaki brand
        cat_update_res = conn.execute(
            text(f"""
                UPDATE categories 
                SET brand_id = :hoshizaki_id 
                WHERE id IN ({id_list_str})
            """),
            {"hoshizaki_id": hoshizaki_id}
        )
        print(f"Updated {cat_update_res.rowcount} category rows to brand_id = {hoshizaki_id} ({hoshizaki_name}).")

        # 6. Move all products in these categories to Hoshizaki
        prod_update_res = conn.execute(
            text(f"""
                UPDATE products 
                SET brand_id = :hoshizaki_id, 
                    brand = :hoshizaki_name 
                WHERE category_id IN ({id_list_str})
            """),
            {"hoshizaki_id": hoshizaki_id, "hoshizaki_name": hoshizaki_name}
        )
        print(f"Updated {prod_update_res.rowcount} product rows in those categories to brand = '{hoshizaki_name}'.")

        # 7. Also catch any products with 'Hoshizaki' in their name or model_no that were under another brand
        loose_prods = conn.execute(
            text("""
                UPDATE products
                SET brand_id = :hoshizaki_id,
                    brand = :hoshizaki_name
                WHERE (LOWER(name) LIKE '%hoshizaki%' OR LOWER(model_no) LIKE '%hoshizaki%')
                  AND (brand_id != :hoshizaki_id OR brand_id IS NULL)
            """),
            {"hoshizaki_id": hoshizaki_id, "hoshizaki_name": hoshizaki_name}
        )
        if loose_prods.rowcount > 0:
            print(f"Updated {loose_prods.rowcount} additional loose products mentioning Hoshizaki.")

    print("\n" + "=" * 60)
    print("MIGRATION COMPLETED SUCCESSFULLY!")
    print("=" * 60)


if __name__ == "__main__":
    migrate_western_to_hoshizaki()
