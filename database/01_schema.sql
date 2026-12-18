-- Enable extensions for UUID generation and fast trigram autocomplete
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 1. ENUM Types
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('admin', 'supplier', 'engineer');
    CREATE TYPE verification_state AS ENUM ('pending', 'verified', 'rejected', 'suspended');
    CREATE TYPE tender_status AS ENUM ('pending', 'won', 'lost', 'cancelled');
    CREATE TYPE loss_category AS ENUM ('price_too_high', 'competitor_undercut', 'timeline', 'budget_cut', 'other');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 2. Users & Identity
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'engineer',
    verification_status verification_state NOT NULL DEFAULT 'pending',
    dpa_consent_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. DPA-Compliant KYC Verification Vault
CREATE TABLE IF NOT EXISTS kyc_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_reg_no VARCHAR(50) NOT NULL,
    kra_pin_number VARCHAR(20) NOT NULL,
    nca_or_practicing_no VARCHAR(50),
    vault_object_key TEXT,
    document_purged_at TIMESTAMPTZ,
    reviewed_by_admin_id UUID REFERENCES users(id),
    rejection_reason TEXT,
    verified_at TIMESTAMPTZ
);

-- 4. Verified Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_name VARCHAR(150) NOT NULL,
    county VARCHAR(60) NOT NULL DEFAULT 'Nairobi',
    physical_address TEXT,
    trust_score NUMERIC(3, 2) NOT NULL DEFAULT 3.50 CHECK (trust_score >= 0 AND trust_score <= 5),
    active_bidder_count INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5. Project Categories
CREATE TABLE IF NOT EXISTS project_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    default_wastage_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    default_margin_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    description TEXT
);

-- 6. Master Canonical Catalog
CREATE TABLE IF NOT EXISTS catalog_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id INT NOT NULL REFERENCES project_categories(id) ON DELETE CASCADE,
    canonical_name VARCHAR(200) NOT NULL,
    search_aliases TEXT DEFAULT '',
    standard_unit VARCHAR(30) NOT NULL,
    market_median_price NUMERIC(12, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_catalog_items_trgm_name
    ON catalog_items USING GIN (canonical_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_catalog_items_trgm_aliases
    ON catalog_items USING GIN (search_aliases gin_trgm_ops);

-- 7. Supplier Live Price Listings
CREATE TABLE IF NOT EXISTS supplier_listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
    min_order_qty INT NOT NULL DEFAULT 1,
    in_stock BOOLEAN NOT NULL DEFAULT TRUE,
    price_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (supplier_id, catalog_item_id)
);

-- 8. AI Item Co-Occurrence & Ratio Rules
CREATE TABLE IF NOT EXISTS item_associations (
    id SERIAL PRIMARY KEY,
    trigger_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
    suggested_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
    quantity_multiplier NUMERIC(10, 4) NOT NULL DEFAULT 1.0000,
    confidence_score NUMERIC(4, 3) NOT NULL DEFAULT 0.800,
    UNIQUE (trigger_item_id, suggested_item_id)
);

-- 9. Quotations Header
CREATE TABLE IF NOT EXISTS quotations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_ref VARCHAR(30) UNIQUE NOT NULL,
    engineer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id INT NOT NULL REFERENCES project_categories(id),
    client_name VARCHAR(150) NOT NULL,
    client_kra_pin VARCHAR(20),
    project_title VARCHAR(200) NOT NULL,
    site_county VARCHAR(60) NOT NULL DEFAULT 'Nairobi',
    wastage_pct NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    transport_cost NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    margin_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    tax_pct NUMERIC(5, 2) NOT NULL DEFAULT 16.00,
    base_cost_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    client_grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    client_pdf_key TEXT,
    internal_pdf_key TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Quotation Line Items (With Price Override & Dual-Rate Snapshot)
CREATE TABLE IF NOT EXISTS quotation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    catalog_item_id UUID REFERENCES catalog_items(id) ON DELETE SET NULL,
    selected_supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    custom_item_name VARCHAR(200),
    quantity NUMERIC(12, 2) NOT NULL CHECK (quantity > 0),
    unit VARCHAR(30) NOT NULL,
    system_suggested_price NUMERIC(12, 2),
    engineer_unit_cost NUMERIC(12, 2) NOT NULL CHECK (engineer_unit_cost >= 0),
    is_price_overridden BOOLEAN NOT NULL DEFAULT FALSE,
    client_billed_unit_price NUMERIC(12, 2) NOT NULL
);

-- 11. Engineer Tender Win/Loss Feedback Loop
CREATE TABLE IF NOT EXISTS tender_outcomes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id UUID UNIQUE NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    status tender_status NOT NULL DEFAULT 'pending',
    loss_reason loss_category,
    winning_bid_estimate NUMERIC(14, 2),
    decision_date DATE,
    notes TEXT
);
