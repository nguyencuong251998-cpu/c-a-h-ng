export type UserRole = 'admin' | 'staff';

export type NavTab = 'inventory' | 'pos' | 'imports' | 'reports' | 'sync';

export interface Category {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  updatedAt: string;
  deleted?: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  categoryId: string;
  imageUrl: string;
  stockQuantity: number;
  /** Weighted average import cost in VND. Masked as ****** unless Admin PIN is unlocked. */
  costPrice: number;
  /** Retail selling price in VND */
  salePrice: number;
  /** Threshold at or below which low-stock alert is triggered */
  minStockThreshold: number;
  /** Warranty duration in months */
  warrantyMonths: number;
  warrantyNote?: string;
  updatedAt: string;
  deleted?: boolean;
}

export type ChangeActionType =
  | 'product_created'
  | 'product_updated'
  | 'product_price_changed'
  | 'product_stock_adjusted'
  | 'product_deleted'
  | 'product_restored'
  | 'category_created'
  | 'category_updated'
  | 'category_deleted';

export type ChangeFieldKey =
  | 'name'
  | 'sku'
  | 'brand'
  | 'category'
  | 'salePrice'
  | 'costPrice'
  | 'stockQuantity'
  | 'minStockThreshold'
  | 'warrantyMonths'
  | 'warrantyNote'
  | 'sortOrder';

export interface ChangeFieldDiff {
  field: ChangeFieldKey;
  label: string;
  oldValue?: string | number | null;
  newValue?: string | number | null;
  /** True for sensitive financial fields like costPrice so UI masks unless Admin PIN unlocked */
  sensitive?: boolean;
}

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  entityType: 'product' | 'category';
  entityId: string;
  entityName: string;
  entitySku?: string;
  action: ChangeActionType;
  summary: string;
  reason?: string;
  actorRole: UserRole;
  actorName: string;
  changes: ChangeFieldDiff[];
}

export interface StockImportItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  importUnitPrice: number;
  previousStock: number;
  previousCostPrice: number;
  newAverageCostPrice: number;
  subtotal: number;
}

export interface StockImportRecord {
  id: string;
  code: string;
  date: string; // ISO date string (YYYY-MM-DD or full ISO)
  supplierName: string;
  note: string;
  createdBy: string;
  items: StockImportItem[];
  totalAmount: number;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'transfer' | 'card';

export interface SalesOrderItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCostAtSale: number;
  warrantyMonths: number;
  warrantyUntil: string;
  subtotal: number;
}

export interface SalesOrder {
  id: string;
  code: string;
  date: string; // ISO timestamp
  customerName: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  discount: number;
  items: SalesOrderItem[];
  subtotalAmount: number;
  totalAmount: number;
  totalCost: number;
  grossProfit: number;
  createdByRole: UserRole;
  createdByName: string;
  note?: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  adminPinHash: string; // Stored locally as deterministic hash (never plaintext in exported sync file)
  defaultStaffName: string;
  defaultAdminName: string;
  updatedAt: string;
}

export interface StoreDatabase {
  schemaVersion: number;
  revision: number;
  lastSyncedAt: string | null;
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  stockImports: StockImportRecord[];
  salesOrders: SalesOrder[];
  changeHistory: ChangeLogEntry[];
}

export interface SyncStatusInfo {
  linkedFileName: string | null;
  fileSystemSupported: boolean;
  lastSavedLocalAt: string | null;
  lastSyncedFileAt: string | null;
  pendingFileSync: boolean;
  syncError: string | null;
}

export interface VisualMatchResult {
  productId: string;
  score: number; // 0 - 100
  reason: string;
  source: 'offline-canvas' | 'gemini-ai';
}
