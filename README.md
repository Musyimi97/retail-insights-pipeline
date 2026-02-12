# Retail Insights Platform

A production-style retail analytics data platform built with Node.js and TypeScript. Simulates a scalable event-driven architecture for ingesting, processing, and analyzing retail POS transaction data.

## Architecture Overview

```
┌──────────────┐     ┌──────────────────┐     ┌───────────────┐     ┌──────────────────┐
│  Retail POS  │────▶│ Ingestion Service │────▶│  Event Queue  │────▶│ Processing Worker│
│  (Simulator) │     │  (Express REST)   │     │ (BullMQ/Redis)│     │  (Consumer)      │
└──────────────┘     └──────────────────┘     └───────────────┘     └────────┬─────────┘
                                                                             │
                     ┌──────────────────┐     ┌───────────────┐              │
                     │ Analytics Service │◀────│  PostgreSQL   │◀─────────────┘
                     │  (Express REST)   │     │  (Warehouse)  │
                     └──────────────────┘     └───────────────┘
```

### Pipeline Flow

1. **Ingestion** — POS events arrive via REST API. Validated with Zod schemas. Published to the event queue.
2. **Queuing** — Events are buffered in a Redis-backed BullMQ queue with retry semantics and dead-letter handling.
3. **Processing** — A worker consumes events, resolves dimension keys (store, product, time), inserts fact records, updates revenue aggregations, and evaluates inventory alerts — all within a single database transaction.
4. **Analytics** — A read-optimized REST API serves analytical queries against the star-schema warehouse.

### AWS Mapping (Production)

| Local Component      | AWS Equivalent          |
|---------------------|------------------------|
| Express (ingestion) | API Gateway + Lambda    |
| Redis + BullMQ      | Amazon SQS              |
| Express (worker)    | Lambda (SQS trigger)    |
| PostgreSQL          | Amazon RDS PostgreSQL   |
| Express (analytics) | API Gateway + Lambda    |

## Key Design Patterns

- **Star Schema** — `fact_sales` at the center with `dim_store`, `dim_product`, `dim_time` dimensions
- **Idempotent Processing** — Every event is tracked in `processed_events`; duplicates are detected and skipped
- **Transactional Writes** — Fact insert + aggregation update + idempotency marker happen in a single transaction
- **Retry with Backoff** — Queue retries failed events with exponential backoff (3 attempts default)
- **Repository Pattern** — All database access goes through typed repository classes
- **Queue Abstraction** — `IEventQueue` interface allows swapping BullMQ for SQS without changing business logic
- **Structured Logging** — Pino-based JSON logging with service-scoped child loggers
- **Clean Architecture** — Separate service, route, repository, and handler layers

## Data Model

### Star Schema

```sql
┌─────────────┐     ┌─────────────────┐     ┌──────────────┐
│  dim_store   │     │   fact_sales     │     │ dim_product  │
├─────────────┤     ├─────────────────┤     ├──────────────┤
│ store_key PK│◀────│ store_key    FK │────▶│product_key PK│
│ store_id    │     │ product_key  FK │     │ product_id   │
│ store_name  │     │ time_key     FK │     │ product_name │
│ region      │     │ event_id   UNQ │     │ category     │
└─────────────┘     │ quantity       │     └──────────────┘
                    │ unit_price     │
┌─────────────┐     │ total_amount   │
│  dim_time    │     │ created_at     │
├─────────────┤     └─────────────────┘
│ time_key  PK│◀────────────┘
│ full_date   │
│ year/quarter│
│ month/day   │
│ hour        │
│ is_weekend  │
└─────────────┘
```

### Retail Event Schema

```json
{
  "event_id": "550e8400-e29b-41d4-a716-446655440000",
  "store_id": "STORE-001",
  "product_id": "PROD-001",
  "quantity": 3,
  "price": 29.99,
  "timestamp": "2026-02-12T10:30:00.000Z"
}
```

## Project Structure

```
retail-insights-platform/
├── docker-compose.yml          # Full local stack
├── Dockerfile                  # Multi-stage production build
├── package.json
├── tsconfig.json
├── .env.example
├── sql/
│   ├── schema.sql              # Star schema DDL + indexes
│   └── seed.sql                # Reference dimension data
├── src/
│   ├── index.ts                # Application bootstrap
│   ├── config/                 # Environment-based configuration
│   ├── shared/
│   │   ├── types.ts            # Domain types and interfaces
│   │   ├── logger.ts           # Structured logging (Pino)
│   │   ├── validation.ts       # Zod schemas
│   │   └── errors.ts           # Custom error hierarchy
│   ├── database/
│   │   ├── connection.ts       # Pool management + transactions
│   │   └── repositories/       # Repository pattern per entity
│   │       ├── sales.repository.ts
│   │       ├── store.repository.ts
│   │       ├── product.repository.ts
│   │       ├── time.repository.ts
│   │       ├── idempotency.repository.ts
│   │       └── inventory.repository.ts
│   ├── queue/
│   │   ├── interface.ts        # Abstract IEventQueue contract
│   │   ├── bullmq.queue.ts     # Redis/BullMQ implementation
│   │   └── in-memory.queue.ts  # Dev/test implementation
│   ├── ingestion-service/
│   │   ├── server.ts           # Express app factory
│   │   ├── routes/events.ts    # POST /events, POST /events/batch
│   │   └── middleware/         # Error handler, request context
│   ├── processing-worker/
│   │   ├── worker.ts           # Queue consumer bootstrap
│   │   ├── services/
│   │   │   └── event-processor.ts  # Core processing pipeline
│   │   └── handlers/
│   │       ├── revenue-aggregator.ts
│   │       └── inventory-alerter.ts
│   └── analytics-service/
│       ├── server.ts           # Express app factory
│       ├── routes/analytics.ts # GET /analytics/*
│       └── services/analytics.service.ts
├── scripts/
│   ├── simulate-events.ts      # 10,000 event load generator
│   └── migrate.ts              # Schema migration runner
├── tests/
│   ├── setup.ts
│   └── unit/
│       ├── event-processor.test.ts
│       ├── validation.test.ts
│       ├── in-memory-queue.test.ts
│       └── errors.test.ts
└── terraform/                  # AWS IaC modules
    ├── main.tf
    ├── variables.tf
    ├── outputs.tf
    └── modules/
        ├── vpc/
        ├── rds/
        ├── sqs/
        └── lambda/
```

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js >= 18 (for local development)

### Run with Docker (recommended)

```bash
# Start the full stack
docker compose up --build -d

# Check status
docker compose ps

# View logs
docker compose logs -f app
```

### Run Locally (development)

```bash
# Install dependencies
npm install

# Start PostgreSQL and Redis via Docker
docker compose up postgres redis -d

# Configure environment
cp .env.example .env
# Edit .env: set DB_HOST=localhost, REDIS_HOST=localhost

# Run database migration
npm run db:migrate

# Start development server
npm run dev
```

## API Reference

### Ingestion Service (port 3001)

#### Ingest Single Event

```bash
curl -X POST http://localhost:3001/events \
  -H "Content-Type: application/json" \
  -d '{
    "event_id": "550e8400-e29b-41d4-a716-446655440000",
    "store_id": "STORE-001",
    "product_id": "PROD-001",
    "quantity": 3,
    "price": 29.99,
    "timestamp": "2026-02-12T10:30:00.000Z"
  }'
```

#### Ingest Batch

```bash
curl -X POST http://localhost:3001/events/batch \
  -H "Content-Type: application/json" \
  -d '[
    {
      "event_id": "550e8400-e29b-41d4-a716-446655440001",
      "store_id": "STORE-001",
      "product_id": "PROD-002",
      "quantity": 1,
      "price": 49.99,
      "timestamp": "2026-02-12T11:00:00.000Z"
    },
    {
      "event_id": "550e8400-e29b-41d4-a716-446655440002",
      "store_id": "STORE-003",
      "product_id": "PROD-005",
      "quantity": 2,
      "price": 59.99,
      "timestamp": "2026-02-12T11:15:00.000Z"
    }
  ]'
```

#### Health Check

```bash
curl http://localhost:3001/health
```

### Analytics Service (port 3002)

#### Top Products

```bash
# Default top 10
curl http://localhost:3002/analytics/top-products

# With filters
curl "http://localhost:3002/analytics/top-products?limit=5&category=Electronics"

# With date range
curl "http://localhost:3002/analytics/top-products?start_date=2026-02-01T00:00:00.000Z&end_date=2026-02-28T23:59:59.999Z"
```

#### Revenue by Store

```bash
# Default
curl http://localhost:3002/analytics/revenue-by-store

# Filtered by region
curl "http://localhost:3002/analytics/revenue-by-store?region=Northeast&limit=3"
```

#### Pipeline Stats

```bash
curl http://localhost:3002/analytics/pipeline-stats
```

## Load Simulation

Generate and ingest 10,000 realistic retail events:

```bash
# With the stack running
npm run simulate

# Custom count
SIMULATE_COUNT=50000 npm run simulate
```

The simulator creates events distributed across 5 stores, 10 products, and the last 30 days, with realistic pricing per product category.

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

## Database Indexing Strategy

The schema includes carefully chosen indexes for the expected query patterns:

| Index | Purpose |
|-------|---------|
| `idx_fact_sales_store_key` | Store-scoped queries |
| `idx_fact_sales_product_key` | Product-scoped queries |
| `idx_fact_sales_time_key` | Time-range queries |
| `idx_fact_sales_store_time` | Revenue-by-store with time filter (composite) |
| `idx_fact_sales_product_time` | Top-products with time filter (composite) |
| `idx_fact_sales_created_at` | Recent events sorting |
| `idx_dim_time_year_month` | Monthly aggregation queries |
| `idx_dim_time_quarter` | Quarterly reporting |
| `idx_processed_events_status` | Idempotency lookup (hot path) |
| `idx_agg_daily_revenue_date` | Pre-aggregated time-series queries |

The `agg_daily_revenue` table acts as a materialized aggregation — updated incrementally during processing to avoid expensive full-table scans at query time.

## Scaling Strategy

### Horizontal Scaling

1. **Ingestion Layer** — Stateless Express servers behind a load balancer. Scale horizontally by adding replicas.
2. **Queue** — Redis Cluster or AWS SQS provides decoupling. Back-pressure is handled by BullMQ's rate limiter.
3. **Workers** — Scale independently from the ingestion layer. BullMQ supports multiple concurrent workers with configurable concurrency.
4. **Database** — Read replicas for analytics queries. The star schema is designed for read-heavy workloads.

### AWS Production Path

```
CloudFront → API Gateway → Lambda (ingestion)
                                ↓
                              SQS
                                ↓
                         Lambda (processor)
                                ↓
                          RDS PostgreSQL
                                ↑
                     API Gateway → Lambda (analytics)
```

- **Lambda concurrency** — Set reserved concurrency on the processor to match RDS connection limits
- **SQS batching** — Process up to 10 messages per Lambda invocation
- **RDS Proxy** — Use RDS Proxy to manage connection pooling at scale
- **Dead-letter queue** — Failed messages go to DLQ after 3 retries for manual inspection
- **Read replicas** — Route analytics queries to read replicas

### Cost Optimization

- Lambda pay-per-invocation eliminates idle compute cost
- SQS pricing is per-message — highly cost-effective at scale
- RDS reserved instances for predictable baseline load
- Pre-aggregated `agg_daily_revenue` table reduces compute-heavy analytical queries

## Terraform (Infrastructure as Code)

The `terraform/` directory contains modular AWS infrastructure definitions:

```bash
cd terraform

# Initialize
terraform init

# Plan
terraform plan -var="db_password=secure-password-here"

# Apply
terraform apply -var="db_password=secure-password-here"
```

### Modules

- **vpc** — VPC with public/private subnets, NAT gateway, route tables
- **rds** — PostgreSQL instance with encryption, backups, performance insights
- **sqs** — Event queue with dead-letter queue and retry policy
- **lambda** — Ingestion and processor functions with VPC access and IAM roles

## Environment Variables

See [`.env.example`](./.env.example) for the full list. Key variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `QUEUE_TYPE` | `bullmq` or `in-memory` | `bullmq` |
| `QUEUE_CONCURRENCY` | Parallel worker threads | `5` |
| `QUEUE_MAX_RETRIES` | Max retry attempts | `3` |
| `DB_POOL_MAX` | Max DB connection pool size | `10` |
| `INVENTORY_ALERT_THRESHOLD` | Sales velocity alert threshold | `10` |

## License

MIT
