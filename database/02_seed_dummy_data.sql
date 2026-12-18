-- Seed Super-Admin, Verified Suppliers, and Sample Engineer
INSERT INTO users (id, full_name, email, phone, password_hash, role, verification_status)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'Briton Andambi (Admin)', 'admin@tenderflow.co.ke', '+254700000001', '$argon2id$v=19$m=65536,t=3,p=4$dummyhashadmin', 'admin', 'verified'),
    ('22222222-2222-2222-2222-222222222222', 'Industrial Area Builders Hub', 'sales@iabuilders.co.ke', '+254711223344', '$argon2id$v=19$m=65536,t=3,p=4$dummyhashsupp1', 'supplier', 'verified'),
    ('33333333-3333-3333-3333-333333333333', 'CompuTech Nairobi Ltd', 'quotes@computech.co.ke', '+254722334455', '$argon2id$v=19$m=65536,t=3,p=4$dummyhashsupp2', 'supplier', 'verified'),
    ('44444444-4444-4444-4444-444444444444', 'Eng. Kamau Mwangi', 'kamau@civilworks.co.ke', '+254733445566', '$argon2id$v=19$m=65536,t=3,p=4$dummyhasheng1', 'engineer', 'verified')
ON CONFLICT (email) DO NOTHING;

INSERT INTO suppliers (id, user_id, business_name, county, physical_address, trust_score, active_bidder_count)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'Industrial Area Builders Hub', 'Nairobi', 'Enterprise Road, Industrial Area, Nairobi', 4.85, 142),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'CompuTech Nairobi Ltd', 'Nairobi', 'Kimathi Street, Nairobi CBD', 4.92, 210)
ON CONFLICT (user_id) DO NOTHING;

-- Categories
INSERT INTO project_categories (id, name, default_wastage_pct, default_margin_pct, description)
VALUES
    (1, 'Civil Construction & Structural', 5.00, 15.00, 'Cement, aggregates, reinforcement steel, and masonry'),
    (2, 'IT Hardware & Office Supply', 0.00, 18.00, 'Laptops, peripherals, networking gear, and software licenses')
ON CONFLICT (name) DO NOTHING;

-- Canonical Catalog Items
INSERT INTO catalog_items (id, category_id, canonical_name, search_aliases, standard_unit, market_median_price)
VALUES
    ('c1000000-0000-0000-0000-000000000001', 1, 'Ordinary Portland Cement (50kg Bag)', 'cement, simiti, nguvu, bamburi, 50kg', 'bags', 850.00),
    ('c1000000-0000-0000-0000-000000000002', 1, 'Clean River Sand (Tonnes)', 'sand, mchanga, river sand', 'tonnes', 2400.00),
    ('c1000000-0000-0000-0000-000000000003', 1, 'Crushed Ballast 20mm (Tonnes)', 'ballast, kokoto, aggregate, gravel', 'tonnes', 2200.00),
    ('c1000000-0000-0000-0000-000000000004', 1, 'D12 Deformed Reinforcement Steel Bar (12m)', 'steel, y12, d12, chuma, rebar', 'pcs', 1350.00),
    ('c2000000-0000-0000-0000-000000000001', 2, 'Business Laptop Core i7 16GB RAM 512GB SSD', 'laptop, dell, hp, lenovo, elitebook, latitude', 'pcs', 82000.00),
    ('c2000000-0000-0000-0000-000000000002', 2, 'Wireless Optical Mouse', 'mouse, wireless mouse, logitech', 'pcs', 850.00),
    ('c2000000-0000-0000-0000-000000000003', 2, 'Heavy-Duty Laptop Backpack 15.6-inch', 'bag, laptop bag, backpack', 'pcs', 2200.00)
ON CONFLICT DO NOTHING;

-- Supplier Live Listings
INSERT INTO supplier_listings (supplier_id, catalog_item_id, unit_price, min_order_qty)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000001', 835.00, 10),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000002', 2350.00, 5),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000003', 2150.00, 5),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'c1000000-0000-0000-0000-000000000004', 1320.00, 10),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c2000000-0000-0000-0000-000000000001', 80500.00, 1),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c2000000-0000-0000-0000-000000000002', 820.00, 1),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c2000000-0000-0000-0000-000000000003', 2100.00, 1)
ON CONFLICT DO NOTHING;

-- AI Co-Occurrence & Ratio Suggestions (e.g., 100 bags cement -> 5 tonnes sand & 7 tonnes ballast)
INSERT INTO item_associations (trigger_item_id, suggested_item_id, quantity_multiplier, confidence_score)
VALUES
    ('c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 0.0500, 0.940),
    ('c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 0.0700, 0.920),
    ('c2000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000002', 1.0000, 0.890),
    ('c2000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000003', 1.0000, 0.860)
ON CONFLICT DO NOTHING;
