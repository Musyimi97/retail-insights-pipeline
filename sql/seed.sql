-- ============================================================
-- Seed Data — Reference dimensions for demo
-- ============================================================

BEGIN;

-- Seed stores
INSERT INTO dim_store (store_id, store_name, region) VALUES
    ('STORE-001', 'Downtown Flagship', 'Northeast'),
    ('STORE-002', 'Mall of America', 'Midwest'),
    ('STORE-003', 'West Coast Hub', 'West'),
    ('STORE-004', 'Southern Plaza', 'South'),
    ('STORE-005', 'Airport Express', 'Northeast')
ON CONFLICT (store_id) DO NOTHING;

-- Seed products
INSERT INTO dim_product (product_id, product_name, category) VALUES
    ('PROD-001', 'Premium Headphones', 'Electronics'),
    ('PROD-002', 'Wireless Mouse', 'Electronics'),
    ('PROD-003', 'Organic Coffee Beans', 'Grocery'),
    ('PROD-004', 'Running Shoes', 'Footwear'),
    ('PROD-005', 'Laptop Stand', 'Accessories'),
    ('PROD-006', 'Water Bottle', 'Accessories'),
    ('PROD-007', 'Protein Bars (12-pack)', 'Grocery'),
    ('PROD-008', 'Bluetooth Speaker', 'Electronics'),
    ('PROD-009', 'Yoga Mat', 'Fitness'),
    ('PROD-010', 'Desk Lamp', 'Home Office')
ON CONFLICT (product_id) DO NOTHING;

COMMIT;
