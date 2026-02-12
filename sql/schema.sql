-- ============================================================
-- Retail Insights Platform — Star Schema for Data Warehouse
-- ============================================================
-- Designed for PostgreSQL 16+
-- Pattern: Star schema with fact_sales at the center
-- ============================================================

BEGIN;

-- ========================
-- Dimension: Store
-- ========================
CREATE TABLE IF NOT EXISTS dim_store (
    store_key    SERIAL PRIMARY KEY,
    store_id     VARCHAR(50) NOT NULL UNIQUE,
    store_name   VARCHAR(255) NOT NULL DEFAULT 'Unknown Store',
    region       VARCHAR(100) NOT NULL DEFAULT 'Unknown',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dim_store_store_id ON dim_store (store_id);
CREATE INDEX idx_dim_store_region ON dim_store (region);

-- ========================
-- Dimension: Product
-- ========================
CREATE TABLE IF NOT EXISTS dim_product (
    product_key   SERIAL PRIMARY KEY,
    product_id    VARCHAR(50) NOT NULL UNIQUE,
    product_name  VARCHAR(255) NOT NULL DEFAULT 'Unknown Product',
    category      VARCHAR(100) NOT NULL DEFAULT 'Uncategorized',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dim_product_product_id ON dim_product (product_id);
CREATE INDEX idx_dim_product_category ON dim_product (category);

-- ========================
-- Dimension: Time
-- ========================
CREATE TABLE IF NOT EXISTS dim_time (
    time_key      SERIAL PRIMARY KEY,
    full_date     DATE NOT NULL,
    year          SMALLINT NOT NULL,
    quarter       SMALLINT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    month         SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
    day           SMALLINT NOT NULL CHECK (day BETWEEN 1 AND 31),
    day_of_week   SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    hour          SMALLINT NOT NULL CHECK (hour BETWEEN 0 AND 23),
    is_weekend    BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (full_date, hour)
);

CREATE INDEX idx_dim_time_full_date ON dim_time (full_date);
CREATE INDEX idx_dim_time_year_month ON dim_time (year, month);
CREATE INDEX idx_dim_time_quarter ON dim_time (year, quarter);

-- ========================
-- Fact: Sales
-- ========================
CREATE TABLE IF NOT EXISTS fact_sales (
    sale_id       BIGSERIAL PRIMARY KEY,
    event_id      VARCHAR(255) NOT NULL UNIQUE,
    store_key     INTEGER NOT NULL REFERENCES dim_store (store_key),
    product_key   INTEGER NOT NULL REFERENCES dim_product (product_key),
    time_key      INTEGER NOT NULL REFERENCES dim_time (time_key),
    quantity      INTEGER NOT NULL CHECK (quantity > 0),
    unit_price    NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
    total_amount  NUMERIC(14, 2) NOT NULL CHECK (total_amount > 0),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Covering indexes for common analytical queries
CREATE INDEX idx_fact_sales_store_key ON fact_sales (store_key);
CREATE INDEX idx_fact_sales_product_key ON fact_sales (product_key);
CREATE INDEX idx_fact_sales_time_key ON fact_sales (time_key);
CREATE INDEX idx_fact_sales_created_at ON fact_sales (created_at);

-- Composite indexes for common join patterns
CREATE INDEX idx_fact_sales_store_time ON fact_sales (store_key, time_key);
CREATE INDEX idx_fact_sales_product_time ON fact_sales (product_key, time_key);

-- ========================
-- Idempotency Tracking
-- ========================
CREATE TABLE IF NOT EXISTS processed_events (
    event_id       VARCHAR(255) PRIMARY KEY,
    processed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status         VARCHAR(20) NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed')),
    error_message  TEXT,
    retry_count    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_processed_events_status ON processed_events (status);
CREATE INDEX idx_processed_events_processed_at ON processed_events (processed_at);

-- ========================
-- Inventory Alerts
-- ========================
CREATE TABLE IF NOT EXISTS inventory_alerts (
    alert_id          SERIAL PRIMARY KEY,
    store_id          VARCHAR(50) NOT NULL,
    product_id        VARCHAR(50) NOT NULL,
    current_quantity  INTEGER NOT NULL,
    threshold         INTEGER NOT NULL,
    alert_type        VARCHAR(30) NOT NULL CHECK (alert_type IN ('low_stock', 'high_velocity')),
    acknowledged      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_inventory_alerts_store_product ON inventory_alerts (store_id, product_id);
CREATE INDEX idx_inventory_alerts_type ON inventory_alerts (alert_type);
CREATE INDEX idx_inventory_alerts_created_at ON inventory_alerts (created_at);

-- ========================
-- Revenue Aggregation (Materialized for fast reads)
-- ========================
CREATE TABLE IF NOT EXISTS agg_daily_revenue (
    id            SERIAL PRIMARY KEY,
    store_key     INTEGER NOT NULL REFERENCES dim_store (store_key),
    product_key   INTEGER NOT NULL REFERENCES dim_product (product_key),
    sale_date     DATE NOT NULL,
    total_quantity   INTEGER NOT NULL DEFAULT 0,
    total_revenue    NUMERIC(14, 2) NOT NULL DEFAULT 0,
    transaction_count INTEGER NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (store_key, product_key, sale_date)
);

CREATE INDEX idx_agg_daily_revenue_date ON agg_daily_revenue (sale_date);
CREATE INDEX idx_agg_daily_revenue_store ON agg_daily_revenue (store_key, sale_date);

COMMIT;
