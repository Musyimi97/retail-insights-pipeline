// ========================
// Core Domain Types
// ========================

export interface RetailEvent {
  event_id: string;
  store_id: string;
  product_id: string;
  quantity: number;
  price: number;
  timestamp: string; // ISO8601
}

// ========================
// Warehouse — Fact & Dimension Tables
// ========================

export interface FactSale {
  sale_id: number;
  event_id: string;
  store_key: number;
  product_key: number;
  time_key: number;
  quantity: number;
  unit_price: number;
  total_amount: number;
  created_at: Date;
}

export interface DimStore {
  store_key: number;
  store_id: string;
  store_name: string;
  region: string;
  created_at: Date;
  updated_at: Date;
}

export interface DimProduct {
  product_key: number;
  product_id: string;
  product_name: string;
  category: string;
  created_at: Date;
  updated_at: Date;
}

export interface DimTime {
  time_key: number;
  full_date: Date;
  year: number;
  quarter: number;
  month: number;
  day: number;
  day_of_week: number;
  hour: number;
  is_weekend: boolean;
}

// ========================
// Idempotency Tracking
// ========================

export interface ProcessedEvent {
  event_id: string;
  processed_at: Date;
  status: 'success' | 'failed';
  error_message?: string;
  retry_count: number;
}

// ========================
// Analytics Response Types
// ========================

export interface TopProduct {
  product_id: string;
  product_name: string;
  category: string;
  total_quantity: number;
  total_revenue: number;
}

export interface RevenueByStore {
  store_id: string;
  store_name: string;
  region: string;
  total_revenue: number;
  total_transactions: number;
  avg_transaction_value: number;
}

// ========================
// Inventory Alert
// ========================

export interface InventoryAlert {
  alert_id: number;
  store_id: string;
  product_id: string;
  current_quantity: number;
  threshold: number;
  alert_type: 'low_stock' | 'high_velocity';
  created_at: Date;
}

// ========================
// API Response Envelope
// ========================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    timestamp: string;
    requestId: string;
    count?: number;
  };
}

// ========================
// Queue Message Wrapper
// ========================

export interface QueueMessage<T = RetailEvent> {
  id: string;
  payload: T;
  timestamp: string;
  attempt: number;
}
