-- =========================================================================
-- REORGANIZE HOSHIZAKI CATEGORY TREE (MATCHING PICTURE 1 & PICTURE 2)
-- Removes all duplicate/messy categories (FLAKE ICE MACHINES, ICE MACHINES, etc.)
-- Creates clean 3-level tree structure and remaps all products safely.
-- =========================================================================

SET @hid = (SELECT id FROM brands WHERE LOWER(name) = 'hoshizaki' LIMIT 1);

-- -------------------------------------------------------------------------
-- 1. ROOT 1: Stainless Steel Refrigerators
-- -------------------------------------------------------------------------
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, NULL, 'Stainless Steel Refrigerators', 'hoshizaki-stainless-steel-refrigerators', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Stainless Steel Refrigerators' AND parent_id IS NULL);
SET @cat_ssr = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Stainless Steel Refrigerators' AND parent_id IS NULL LIMIT 1);

-- Level 2: Static Cooling
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr, 'Static Cooling', 'hoshizaki-static-cooling', 2, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Static Cooling' AND parent_id = @cat_ssr);
SET @cat_ssr_static = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Static Cooling' AND parent_id = @cat_ssr LIMIT 1);

-- Level 3 under Static Cooling: Preparation Table
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_static, 'Preparation Table', 'hoshizaki-preparation-table', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Preparation Table' AND parent_id = @cat_ssr_static);
SET @cat_ssr_prep = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Preparation Table' AND parent_id = @cat_ssr_static LIMIT 1);

-- Level 2: Under Counter Product
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr, 'Under Counter Product', 'hoshizaki-under-counter-product', 2, 2
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Under Counter Product' AND parent_id = @cat_ssr);
SET @cat_ssr_uc = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Under Counter Product' AND parent_id = @cat_ssr LIMIT 1);

-- Level 3 under Under Counter Product
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_uc, 'Premium', 'hoshizaki-uc-premium', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Premium' AND parent_id = @cat_ssr_uc);
SET @cat_ssr_uc_prem = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Premium' AND parent_id = @cat_ssr_uc LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_uc, 'Under Counter Chiller', 'hoshizaki-under-counter-chiller', 3, 2
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Under Counter Chiller' AND parent_id = @cat_ssr_uc);
SET @cat_ssr_uc_chiller = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Under Counter Chiller' AND parent_id = @cat_ssr_uc LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_uc, 'Under Counter Drawer', 'hoshizaki-under-counter-drawer', 3, 3
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Under Counter Drawer' AND parent_id = @cat_ssr_uc);
SET @cat_ssr_uc_drawer = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Under Counter Drawer' AND parent_id = @cat_ssr_uc LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_uc, 'Under Counter Freezer', 'hoshizaki-under-counter-freezer', 3, 4
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Under Counter Freezer' AND parent_id = @cat_ssr_uc);
SET @cat_ssr_uc_freezer = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Under Counter Freezer' AND parent_id = @cat_ssr_uc LIMIT 1);

-- Level 2: Upright Product
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr, 'Upright Product', 'hoshizaki-upright-product', 2, 3
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Upright Product' AND parent_id = @cat_ssr);
SET @cat_ssr_up = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Upright Product' AND parent_id = @cat_ssr LIMIT 1);

-- Level 3 under Upright Product
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_up, 'Premium', 'hoshizaki-up-premium', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Premium' AND parent_id = @cat_ssr_up);
SET @cat_ssr_up_prem = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Premium' AND parent_id = @cat_ssr_up LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_up, 'Upright Chiller', 'hoshizaki-upright-chiller', 3, 2
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Upright Chiller' AND parent_id = @cat_ssr_up);
SET @cat_ssr_up_chiller = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Upright Chiller' AND parent_id = @cat_ssr_up LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_up, 'Upright Combination', 'hoshizaki-upright-combination', 3, 3
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Upright Combination' AND parent_id = @cat_ssr_up);
SET @cat_ssr_up_combo = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Upright Combination' AND parent_id = @cat_ssr_up LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_ssr_up, 'Upright Freezer', 'hoshizaki-upright-freezer', 3, 4
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Upright Freezer' AND parent_id = @cat_ssr_up);
SET @cat_ssr_up_freezer = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Upright Freezer' AND parent_id = @cat_ssr_up LIMIT 1);

-- -------------------------------------------------------------------------
-- 2. ROOT 2: Ice Machine
-- -------------------------------------------------------------------------
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, NULL, 'Ice Machine', 'hoshizaki-ice-machine', 1, 2
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Ice Machine' AND parent_id IS NULL);
SET @cat_im = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Ice Machine' AND parent_id IS NULL LIMIT 1);

-- Level 2: Hoshizaki Ice Machine
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_im, 'Hoshizaki Ice Machine', 'hoshizaki-ice-machine-series', 2, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Hoshizaki Ice Machine' AND parent_id = @cat_im);
SET @cat_him = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Hoshizaki Ice Machine' AND parent_id = @cat_im LIMIT 1);

-- Level 3 under Hoshizaki Ice Machine
INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Crescent Ice', 'hoshizaki-crescent-ice', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Crescent Ice' AND parent_id = @cat_him);
SET @cat_crescent = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Crescent Ice' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Cube Ice', 'hoshizaki-cube-ice', 3, 2
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Cube Ice' AND parent_id = @cat_him);
SET @cat_cube = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Cube Ice' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Ice Cuber Special Series', 'hoshizaki-ice-cuber-special-series', 3, 3
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Ice Cuber Special Series' AND parent_id = @cat_him);
SET @cat_special = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Ice Cuber Special Series' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Ice Dispenser', 'hoshizaki-ice-dispenser', 3, 4
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Ice Dispenser' AND parent_id = @cat_him);
SET @cat_dispenser = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Ice Dispenser' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Ice Flakers', 'hoshizaki-ice-flakers', 3, 5
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Ice Flakers' AND parent_id = @cat_him);
SET @cat_flakers = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Ice Flakers' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Ice Makers', 'hoshizaki-ice-makers', 3, 6
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Ice Makers' AND parent_id = @cat_him);
SET @cat_makers = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Ice Makers' AND parent_id = @cat_him LIMIT 1);

INSERT INTO categories (brand_id, parent_id, name, slug, level, sort_order)
SELECT @hid, @cat_him, 'Storage Bins', 'hoshizaki-storage-bins', 3, 7
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE brand_id = @hid AND name = 'Storage Bins' AND parent_id = @cat_him);
SET @cat_bins = (SELECT id FROM categories WHERE brand_id = @hid AND name = 'Storage Bins' AND parent_id = @cat_him LIMIT 1);

-- -------------------------------------------------------------------------
-- 3. REMAP ALL HOSHIZAKI PRODUCTS ACCORDINGLY
-- -------------------------------------------------------------------------
UPDATE products SET category_id = @cat_flakers, category_name = 'Ice Flakers' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%flak%' OR LOWER(model_no) LIKE '%flak%' OR LOWER(category_name) LIKE '%flak%');

UPDATE products SET category_id = @cat_bins, category_name = 'Storage Bins' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%bin%' OR LOWER(name) LIKE '%storage%' OR LOWER(category_name) LIKE '%bin%' OR LOWER(category_name) LIKE '%storage%');

UPDATE products SET category_id = @cat_dispenser, category_name = 'Ice Dispenser' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%dispens%' OR LOWER(model_no) LIKE '%dispens%' OR LOWER(category_name) LIKE '%dispens%');

UPDATE products SET category_id = @cat_crescent, category_name = 'Crescent Ice' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%crescent%' OR LOWER(model_no) LIKE '%crescent%' OR LOWER(category_name) LIKE '%crescent%');

UPDATE products SET category_id = @cat_special, category_name = 'Ice Cuber Special Series' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%special%' OR LOWER(category_name) LIKE '%special%');

UPDATE products SET category_id = @cat_cube, category_name = 'Cube Ice' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%cube%' OR LOWER(model_no) LIKE '%cube%' OR LOWER(category_name) LIKE '%cube%') AND category_id != @cat_special;

UPDATE products SET category_id = @cat_makers, category_name = 'Ice Makers' 
WHERE brand_id = @hid AND (LOWER(name) LIKE '%maker%' OR LOWER(category_name) LIKE '%maker%') AND category_id NOT IN (@cat_flakers, @cat_bins, @cat_dispenser, @cat_crescent, @cat_special, @cat_cube);

-- Stainless Steel Refrigerators products
UPDATE products SET category_id = @cat_ssr_prep, category_name = 'Preparation Table'
WHERE brand_id = @hid AND (LOWER(name) LIKE '%prep%' OR LOWER(name) LIKE '%table%' OR LOWER(category_name) LIKE '%prep%');

UPDATE products SET category_id = @cat_ssr_uc_drawer, category_name = 'Under Counter Drawer'
WHERE brand_id = @hid AND (LOWER(name) LIKE '%under%counter%' OR LOWER(name) LIKE '%undercounter%') AND (LOWER(name) LIKE '%draw%');

UPDATE products SET category_id = @cat_ssr_uc_freezer, category_name = 'Under Counter Freezer'
WHERE brand_id = @hid AND (LOWER(name) LIKE '%under%counter%' OR LOWER(name) LIKE '%undercounter%') AND (LOWER(name) LIKE '%freezer%');

UPDATE products SET category_id = @cat_ssr_uc_chiller, category_name = 'Under Counter Chiller'
WHERE brand_id = @hid AND (LOWER(name) LIKE '%under%counter%' OR LOWER(name) LIKE '%undercounter%') AND (LOWER(name) LIKE '%chiller%');

UPDATE products SET category_id = @cat_ssr_up_combo, category_name = 'Upright Combination'
WHERE brand_id = @hid AND LOWER(name) LIKE '%upright%' AND (LOWER(name) LIKE '%combo%' OR LOWER(name) LIKE '%combination%');

UPDATE products SET category_id = @cat_ssr_up_freezer, category_name = 'Upright Freezer'
WHERE brand_id = @hid AND LOWER(name) LIKE '%upright%' AND LOWER(name) LIKE '%freezer%';

UPDATE products SET category_id = @cat_ssr_up_chiller, category_name = 'Upright Chiller'
WHERE brand_id = @hid AND LOWER(name) LIKE '%upright%' AND LOWER(name) LIKE '%chiller%';

-- Any remaining ice products go under Hoshizaki Ice Machine
UPDATE products SET category_id = @cat_him, category_name = 'Hoshizaki Ice Machine'
WHERE brand_id = @hid AND (category_id IS NULL OR category_id NOT IN (
    @cat_ssr, @cat_ssr_static, @cat_ssr_prep, @cat_ssr_uc, @cat_ssr_uc_prem, @cat_ssr_uc_chiller, @cat_ssr_uc_drawer, @cat_ssr_uc_freezer,
    @cat_ssr_up, @cat_ssr_up_prem, @cat_ssr_up_chiller, @cat_ssr_up_combo, @cat_ssr_up_freezer,
    @cat_im, @cat_him, @cat_crescent, @cat_cube, @cat_special, @cat_dispenser, @cat_flakers, @cat_makers, @cat_bins
)) AND (LOWER(name) LIKE '%ice%' OR LOWER(model_no) LIKE '%ice%' OR LOWER(category_name) LIKE '%ice%');

-- Any remaining refrigeration products go to Stainless Steel Refrigerators
UPDATE products SET category_id = @cat_ssr, category_name = 'Stainless Steel Refrigerators'
WHERE brand_id = @hid AND (category_id IS NULL OR category_id NOT IN (
    @cat_ssr, @cat_ssr_static, @cat_ssr_prep, @cat_ssr_uc, @cat_ssr_uc_prem, @cat_ssr_uc_chiller, @cat_ssr_uc_drawer, @cat_ssr_uc_freezer,
    @cat_ssr_up, @cat_ssr_up_prem, @cat_ssr_up_chiller, @cat_ssr_up_combo, @cat_ssr_up_freezer,
    @cat_im, @cat_him, @cat_crescent, @cat_cube, @cat_special, @cat_dispenser, @cat_flakers, @cat_makers, @cat_bins
));

-- -------------------------------------------------------------------------
-- 4. CLEAN UP / DELETE ALL MESSY DUPLICATE CATEGORIES UNDER HOSHIZAKI
-- -------------------------------------------------------------------------
-- Detach parent references first
UPDATE categories SET parent_id = NULL 
WHERE brand_id = @hid 
  AND id NOT IN (
    @cat_ssr, @cat_ssr_static, @cat_ssr_prep, @cat_ssr_uc, @cat_ssr_uc_prem, @cat_ssr_uc_chiller, @cat_ssr_uc_drawer, @cat_ssr_uc_freezer,
    @cat_ssr_up, @cat_ssr_up_prem, @cat_ssr_up_chiller, @cat_ssr_up_combo, @cat_ssr_up_freezer,
    @cat_im, @cat_him, @cat_crescent, @cat_cube, @cat_special, @cat_dispenser, @cat_flakers, @cat_makers, @cat_bins
  );

-- Delete obsolete categories
DELETE FROM categories 
WHERE brand_id = @hid 
  AND id NOT IN (
    @cat_ssr, @cat_ssr_static, @cat_ssr_prep, @cat_ssr_uc, @cat_ssr_uc_prem, @cat_ssr_uc_chiller, @cat_ssr_uc_drawer, @cat_ssr_uc_freezer,
    @cat_ssr_up, @cat_ssr_up_prem, @cat_ssr_up_chiller, @cat_ssr_up_combo, @cat_ssr_up_freezer,
    @cat_im, @cat_him, @cat_crescent, @cat_cube, @cat_special, @cat_dispenser, @cat_flakers, @cat_makers, @cat_bins
  );

-- -------------------------------------------------------------------------
-- 5. VERIFICATION
-- -------------------------------------------------------------------------
SELECT 
    c.id, 
    c.level, 
    c.name, 
    p.name AS parent_name, 
    (SELECT COUNT(*) FROM products prod WHERE prod.category_id = c.id) AS products_in_category
FROM categories c
LEFT JOIN categories p ON c.parent_id = p.id
WHERE c.brand_id = @hid
ORDER BY c.level ASC, c.sort_order ASC, c.name ASC;
