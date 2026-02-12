import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';

dotenv.config();

// ========================
// Configuration
// ========================
const TOTAL_EVENTS = parseInt(process.env.SIMULATE_COUNT ?? '10000', 10);
const BATCH_SIZE = 50;
const INGESTION_URL = process.env.INGESTION_URL ?? 'http://localhost:3001';
const CONCURRENCY = 10;

const STORE_IDS = ['STORE-001', 'STORE-002', 'STORE-003', 'STORE-004', 'STORE-005'];
const PRODUCT_IDS = [
  'PROD-001', 'PROD-002', 'PROD-003', 'PROD-004', 'PROD-005',
  'PROD-006', 'PROD-007', 'PROD-008', 'PROD-009', 'PROD-010',
];

// Price ranges by product (simulates realistic pricing)
const PRICE_MAP: Record<string, { min: number; max: number }> = {
  'PROD-001': { min: 79.99, max: 149.99 },   // Headphones
  'PROD-002': { min: 19.99, max: 49.99 },     // Mouse
  'PROD-003': { min: 12.99, max: 24.99 },     // Coffee
  'PROD-004': { min: 59.99, max: 179.99 },    // Shoes
  'PROD-005': { min: 29.99, max: 69.99 },     // Laptop Stand
  'PROD-006': { min: 9.99, max: 29.99 },      // Water Bottle
  'PROD-007': { min: 14.99, max: 34.99 },     // Protein Bars
  'PROD-008': { min: 39.99, max: 99.99 },     // Speaker
  'PROD-009': { min: 19.99, max: 49.99 },     // Yoga Mat
  'PROD-010': { min: 24.99, max: 79.99 },     // Desk Lamp
};

// ========================
// Helpers
// ========================

function randomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomFloat(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomTimestamp(): string {
  // Random timestamp within the last 30 days
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
  const randomTime = new Date(thirtyDaysAgo + Math.random() * (now - thirtyDaysAgo));
  return randomTime.toISOString();
}

function generateEvent() {
  const productId = randomElement(PRODUCT_IDS);
  const priceRange = PRICE_MAP[productId] ?? { min: 10, max: 100 };

  return {
    event_id: uuidv4(),
    store_id: randomElement(STORE_IDS),
    product_id: productId,
    quantity: randomInt(1, 5),
    price: randomFloat(priceRange.min, priceRange.max),
    timestamp: randomTimestamp(),
  };
}

function generateBatch(size: number) {
  return Array.from({ length: size }, generateEvent);
}

// ========================
// HTTP Client
// ========================

async function sendBatch(events: ReturnType<typeof generateEvent>[]): Promise<{
  ok: boolean;
  status: number;
  count: number;
}> {
  const response = await fetch(`${INGESTION_URL}/events/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(events),
  });

  return {
    ok: response.ok,
    status: response.status,
    count: events.length,
  };
}

// ========================
// Main Simulation
// ========================

async function simulate(): Promise<void> {
  console.log('='.repeat(60));
  console.log('  Retail Insights Platform — Event Simulator');
  console.log('='.repeat(60));
  console.log(`  Target:      ${INGESTION_URL}`);
  console.log(`  Events:      ${TOTAL_EVENTS.toLocaleString()}`);
  console.log(`  Batch Size:  ${BATCH_SIZE}`);
  console.log(`  Concurrency: ${CONCURRENCY}`);
  console.log('='.repeat(60));

  const startTime = Date.now();
  let sentCount = 0;
  let errorCount = 0;

  // Create all batches
  const totalBatches = Math.ceil(TOTAL_EVENTS / BATCH_SIZE);
  const batches: ReturnType<typeof generateEvent>[][] = [];

  for (let i = 0; i < totalBatches; i++) {
    const remaining = TOTAL_EVENTS - i * BATCH_SIZE;
    const batchSize = Math.min(BATCH_SIZE, remaining);
    batches.push(generateBatch(batchSize));
  }

  console.log(`\nGenerated ${totalBatches} batches. Sending...\n`);

  // Send batches with controlled concurrency
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const chunk = batches.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(chunk.map(sendBatch));

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.ok) {
        sentCount += result.value.count;
      } else {
        errorCount++;
        if (result.status === 'rejected') {
          console.error(`  Batch failed: ${result.reason}`);
        } else {
          console.error(`  Batch failed with status: ${result.value.status}`);
        }
      }
    }

    // Progress indicator
    const progress = Math.min(100, Math.round(((i + CONCURRENCY) / batches.length) * 100));
    process.stdout.write(`\r  Progress: ${progress}% (${sentCount.toLocaleString()} events sent)`);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  const throughput = Math.round(sentCount / parseFloat(duration));

  console.log('\n');
  console.log('='.repeat(60));
  console.log('  Simulation Complete');
  console.log('='.repeat(60));
  console.log(`  Events Sent:  ${sentCount.toLocaleString()}`);
  console.log(`  Errors:       ${errorCount}`);
  console.log(`  Duration:     ${duration}s`);
  console.log(`  Throughput:   ~${throughput.toLocaleString()} events/sec`);
  console.log('='.repeat(60));
}

simulate().catch((err) => {
  console.error('Simulation failed:', err);
  process.exit(1);
});
