import type {
  Category,
  ChangeActionType,
  ChangeFieldDiff,
  ChangeLogEntry,
  PaymentMethod,
  Product,
  SalesOrder,
  SalesOrderItem,
  StockImportItem,
  StockImportRecord,
  StoreDatabase,
  UserRole,
} from '../types/inventory';
import {normalizeVietnamese} from './formatters';

export function createCategorySlug(name: string): string {
  return normalizeVietnamese(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'nhom-hang';
}

export function getActiveCategories(categories: Category[]): Category[] {
  return categories
    .filter((c) => !c.deleted)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function makeLogId(prefix = 'log'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Weighted Average Cost (Giá vốn bình quân gia quyền):
 * If existing stock <= 0, the new cost equals the import unit price.
 * Otherwise: ((oldStock * oldCost) + (importQty * importPrice)) / (oldStock + importQty)
 */
export function calculateWeightedAverageCost(
  currentStock: number,
  currentCostPrice: number,
  importQuantity: number,
  importUnitPrice: number,
): number {
  if (importQuantity <= 0) {
    throw new Error('Số lượng nhập phải lớn hơn 0');
  }
  if (importUnitPrice < 0) {
    throw new Error('Giá nhập không hợp lệ');
  }
  const effectiveOldStock = Math.max(0, currentStock);
  if (effectiveOldStock === 0) {
    return Math.round(importUnitPrice);
  }
  const totalValue = effectiveOldStock * currentCostPrice + importQuantity * importUnitPrice;
  const totalQty = effectiveOldStock + importQuantity;
  return Math.round(totalValue / totalQty);
}

export interface ImportLineInput {
  productId: string;
  quantity: number;
  importUnitPrice: number;
}

export function applyStockImport(
  db: StoreDatabase,
  params: {
    supplierName: string;
    date: string;
    note: string;
    createdBy: string;
    lines: ImportLineInput[];
  },
): {db: StoreDatabase; record: StockImportRecord} {
  if (!params.supplierName.trim()) {
    throw new Error('Vui lòng nhập tên nhà cung cấp');
  }
  if (params.lines.length === 0) {
    throw new Error('Phiếu nhập phải có ít nhất 1 sản phẩm');
  }

  const now = new Date().toISOString();
  const productMap = new Map<string, Product>(db.products.map((p) => [p.id, {...p}]));
  const importItems: StockImportItem[] = [];

  for (const line of params.lines) {
    const product = productMap.get(line.productId);
    if (!product || product.deleted) {
      throw new Error(`Không tìm thấy sản phẩm mã ${line.productId}`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new Error(`Số lượng nhập của "${product.name}" phải là số nguyên dương`);
    }
    if (!Number.isFinite(line.importUnitPrice) || line.importUnitPrice < 0) {
      throw new Error(`Giá nhập của "${product.name}" không hợp lệ`);
    }

    const previousStock = product.stockQuantity;
    const previousCostPrice = product.costPrice;
    const newAverageCostPrice = calculateWeightedAverageCost(
      previousStock,
      previousCostPrice,
      line.quantity,
      line.importUnitPrice,
    );

    product.stockQuantity = previousStock + line.quantity;
    product.costPrice = newAverageCostPrice;
    product.updatedAt = now;

    importItems.push({
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      quantity: line.quantity,
      importUnitPrice: Math.round(line.importUnitPrice),
      previousStock,
      previousCostPrice,
      newAverageCostPrice,
      subtotal: Math.round(line.quantity * line.importUnitPrice),
    });
  }

  const dateStamp = params.date.replace(/-/g, '').slice(0, 8);
  const seq = String(db.stockImports.length + 1).padStart(3, '0');
  const totalAmount = importItems.reduce((sum, item) => sum + item.subtotal, 0);

  const record: StockImportRecord = {
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: `PN-${dateStamp}-${seq}`,
    date: params.date,
    supplierName: params.supplierName.trim(),
    note: params.note.trim(),
    createdBy: params.createdBy,
    items: importItems,
    totalAmount,
    createdAt: now,
  };

  const importLogs: ChangeLogEntry[] = importItems.map((item) => {
    const changes: ChangeFieldDiff[] = [
      {
        field: 'stockQuantity',
        label: 'Tồn kho',
        oldValue: item.previousStock,
        newValue: item.previousStock + item.quantity,
      },
    ];
    if (item.previousCostPrice !== item.newAverageCostPrice) {
      changes.push({
        field: 'costPrice',
        label: 'Giá nhập (vốn BQ)',
        oldValue: item.previousCostPrice,
        newValue: item.newAverageCostPrice,
        sensitive: true,
      });
    }
    return {
      id: makeLogId('log-imp'),
      timestamp: now,
      entityType: 'product',
      entityId: item.productId,
      entityName: item.productName,
      entitySku: item.sku,
      action: 'product_stock_adjusted',
      summary: `Nhập kho +${item.quantity} (${record.code})`,
      reason: params.note.trim() || `Phiếu nhập từ ${params.supplierName.trim()}`,
      actorRole: 'admin',
      actorName: params.createdBy,
      changes,
    };
  });

  return {
    record,
    db: {
      ...db,
      revision: db.revision + 1,
      products: Array.from(productMap.values()),
      stockImports: [record, ...db.stockImports],
      changeHistory: [...importLogs, ...(db.changeHistory ?? [])],
    },
  };
}

export function saveProductWithHistory(
  db: StoreDatabase,
  params: {
    data: Omit<Product, 'id' | 'updatedAt' | 'deleted'>;
    editingId?: string;
    reason?: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; product: Product; logEntry: ChangeLogEntry | null} {
  const now = new Date().toISOString();
  const catNameById = new Map(db.categories.map((c) => [c.id, c.name]));

  if (!params.editingId) {
    const newProduct: Product = {
      ...params.data,
      id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: now,
    };
    const logEntry: ChangeLogEntry = {
      id: makeLogId('log-create'),
      timestamp: now,
      entityType: 'product',
      entityId: newProduct.id,
      entityName: newProduct.name,
      entitySku: newProduct.sku,
      action: 'product_created',
      summary: 'Thêm sản phẩm mới vào cửa hàng',
      reason: params.reason?.trim() || undefined,
      actorRole: params.actorRole,
      actorName: params.actorName,
      changes: [
        {field: 'category', label: 'Phân loại', newValue: catNameById.get(newProduct.categoryId) ?? 'Khác'},
        {field: 'salePrice', label: 'Giá bán ra', newValue: newProduct.salePrice},
        {field: 'costPrice', label: 'Giá nhập', newValue: newProduct.costPrice, sensitive: true},
        {field: 'stockQuantity', label: 'Tồn kho ban đầu', newValue: newProduct.stockQuantity},
      ],
    };

    return {
      product: newProduct,
      logEntry,
      db: {
        ...db,
        revision: db.revision + 1,
        products: [newProduct, ...db.products],
        changeHistory: [logEntry, ...(db.changeHistory ?? [])],
      },
    };
  }

  const existing = db.products.find((p) => p.id === params.editingId);
  if (!existing) {
    throw new Error('Không tìm thấy sản phẩm cần cập nhật');
  }

  const updated: Product = {
    ...existing,
    ...params.data,
    updatedAt: now,
  };

  const changes: ChangeFieldDiff[] = [];
  if (existing.name !== updated.name) {
    changes.push({field: 'name', label: 'Tên sản phẩm', oldValue: existing.name, newValue: updated.name});
  }
  if (existing.sku !== updated.sku) {
    changes.push({field: 'sku', label: 'Mã SKU', oldValue: existing.sku, newValue: updated.sku});
  }
  if (existing.brand !== updated.brand) {
    changes.push({field: 'brand', label: 'Thương hiệu', oldValue: existing.brand, newValue: updated.brand});
  }
  if (existing.categoryId !== updated.categoryId) {
    changes.push({
      field: 'category',
      label: 'Phân loại',
      oldValue: catNameById.get(existing.categoryId) ?? 'Khác',
      newValue: catNameById.get(updated.categoryId) ?? 'Khác',
    });
  }
  if (existing.salePrice !== updated.salePrice) {
    changes.push({field: 'salePrice', label: 'Giá bán ra', oldValue: existing.salePrice, newValue: updated.salePrice});
  }
  if (existing.costPrice !== updated.costPrice) {
    changes.push({
      field: 'costPrice',
      label: 'Giá nhập',
      oldValue: existing.costPrice,
      newValue: updated.costPrice,
      sensitive: true,
    });
  }
  if (existing.stockQuantity !== updated.stockQuantity) {
    changes.push({
      field: 'stockQuantity',
      label: 'Tồn kho',
      oldValue: existing.stockQuantity,
      newValue: updated.stockQuantity,
    });
  }
  if (existing.minStockThreshold !== updated.minStockThreshold) {
    changes.push({
      field: 'minStockThreshold',
      label: 'Ngưỡng cảnh báo',
      oldValue: existing.minStockThreshold,
      newValue: updated.minStockThreshold,
    });
  }
  if (existing.warrantyMonths !== updated.warrantyMonths) {
    changes.push({
      field: 'warrantyMonths',
      label: 'Bảo hành (tháng)',
      oldValue: existing.warrantyMonths,
      newValue: updated.warrantyMonths,
    });
  }
  if ((existing.warrantyNote ?? '') !== (updated.warrantyNote ?? '')) {
    changes.push({
      field: 'warrantyNote',
      label: 'Ghi chú bảo hành',
      oldValue: existing.warrantyNote ?? '',
      newValue: updated.warrantyNote ?? '',
    });
  }

  let action: ChangeActionType = 'product_updated';
  let summary = 'Cập nhật thông tin sản phẩm';

  const changedFields = new Set(changes.map((c) => c.field));
  const onlyPriceChanged =
    changes.length > 0 && Array.from(changedFields).every((f) => f === 'salePrice' || f === 'costPrice');
  const onlyStockChanged = changes.length === 1 && changedFields.has('stockQuantity');

  if (onlyPriceChanged) {
    action = 'product_price_changed';
    summary =
      changedFields.has('salePrice') && changedFields.has('costPrice')
        ? 'Thay đổi giá bán và giá nhập'
        : changedFields.has('salePrice')
          ? 'Thay đổi giá bán ra'
          : 'Thay đổi giá nhập';
  } else if (onlyStockChanged) {
    action = 'product_stock_adjusted';
    const delta = updated.stockQuantity - existing.stockQuantity;
    summary = delta >= 0 ? `Tăng tồn kho (+${delta})` : `Giảm tồn kho (${delta})`;
  } else if (changes.length === 0 && existing.imageUrl !== updated.imageUrl) {
    summary = 'Cập nhật hình ảnh sản phẩm';
  }

  const shouldLog = changes.length > 0 || existing.imageUrl !== updated.imageUrl || Boolean(params.reason?.trim());
  const logEntry: ChangeLogEntry | null = shouldLog
    ? {
        id: makeLogId('log-upd'),
        timestamp: now,
        entityType: 'product',
        entityId: updated.id,
        entityName: updated.name,
        entitySku: updated.sku,
        action,
        summary,
        reason: params.reason?.trim() || undefined,
        actorRole: params.actorRole,
        actorName: params.actorName,
        changes,
      }
    : null;

  return {
    product: updated,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      products: db.products.map((p) => (p.id === updated.id ? updated : p)),
      changeHistory: logEntry ? [logEntry, ...(db.changeHistory ?? [])] : db.changeHistory ?? [],
    },
  };
}

export function quickUpdateProductPriceAndStock(
  db: StoreDatabase,
  params: {
    productId: string;
    salePrice: number;
    costPrice?: number;
    stockQuantity: number;
    reason?: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; product: Product; logEntry: ChangeLogEntry | null} {
  const existing = db.products.find((p) => p.id === params.productId && !p.deleted);
  if (!existing) {
    throw new Error('Không tìm thấy sản phẩm trong kho');
  }
  if (!Number.isFinite(params.salePrice) || params.salePrice <= 0) {
    throw new Error('Giá bán ra phải lớn hơn 0');
  }
  if (params.costPrice !== undefined && (!Number.isFinite(params.costPrice) || params.costPrice < 0)) {
    throw new Error('Giá nhập phải là số không âm');
  }
  if (!Number.isInteger(params.stockQuantity) || params.stockQuantity < 0) {
    throw new Error('Số lượng tồn kho phải là số nguyên không âm');
  }

  return saveProductWithHistory(db, {
    editingId: existing.id,
    data: {
      sku: existing.sku,
      name: existing.name,
      brand: existing.brand,
      categoryId: existing.categoryId,
      imageUrl: existing.imageUrl,
      stockQuantity: params.stockQuantity,
      costPrice: params.costPrice !== undefined ? Math.round(params.costPrice) : existing.costPrice,
      salePrice: Math.round(params.salePrice),
      minStockThreshold: existing.minStockThreshold,
      warrantyMonths: existing.warrantyMonths,
      warrantyNote: existing.warrantyNote,
    },
    reason: params.reason,
    actorRole: params.actorRole,
    actorName: params.actorName,
  });
}

export function deleteProductWithHistory(
  db: StoreDatabase,
  params: {
    productId: string;
    reason?: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; deletedProduct: Product; logEntry: ChangeLogEntry} {
  const target = db.products.find((p) => p.id === params.productId && !p.deleted);
  if (!target) {
    throw new Error('Không tìm thấy sản phẩm cần xóa');
  }
  const now = new Date().toISOString();
  const nextProducts = db.products.map((p) =>
    p.id === params.productId ? {...p, deleted: true, updatedAt: now} : p,
  );
  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-del'),
    timestamp: now,
    entityType: 'product',
    entityId: target.id,
    entityName: target.name,
    entitySku: target.sku,
    action: 'product_deleted',
    summary: 'Xóa sản phẩm khỏi cửa hàng',
    reason: params.reason?.trim() || undefined,
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes: [
      {field: 'salePrice', label: 'Giá bán lúc xóa', oldValue: target.salePrice},
      {field: 'stockQuantity', label: 'Tồn kho lúc xóa', oldValue: target.stockQuantity},
    ],
  };

  return {
    deletedProduct: target,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      products: nextProducts,
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function restoreProductWithHistory(
  db: StoreDatabase,
  params: {
    productId: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; restoredProduct: Product; logEntry: ChangeLogEntry} {
  const target = db.products.find((p) => p.id === params.productId && p.deleted);
  if (!target) {
    throw new Error('Không tìm thấy sản phẩm đã xóa để khôi phục');
  }
  const now = new Date().toISOString();
  const activeCategories = getActiveCategories(db.categories);
  const categoryStillActive = activeCategories.some((c) => c.id === target.categoryId);
  const resolvedCategoryId = categoryStillActive
    ? target.categoryId
    : activeCategories[0]?.id ?? target.categoryId;

  const restored: Product = {
    ...target,
    categoryId: resolvedCategoryId,
    deleted: false,
    updatedAt: now,
  };

  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-res'),
    timestamp: now,
    entityType: 'product',
    entityId: restored.id,
    entityName: restored.name,
    entitySku: restored.sku,
    action: 'product_restored',
    summary: 'Khôi phục sản phẩm đã xóa',
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes: [
      {field: 'salePrice', label: 'Giá bán ra', newValue: restored.salePrice},
      {field: 'stockQuantity', label: 'Tồn kho', newValue: restored.stockQuantity},
    ],
  };

  return {
    restoredProduct: restored,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      products: db.products.map((p) => (p.id === restored.id ? restored : p)),
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function addCategoryWithHistory(
  db: StoreDatabase,
  params: {
    name: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; category: Category; logEntry: ChangeLogEntry} {
  const trimmed = params.name.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập tên phân loại hàng');
  }
  const active = getActiveCategories(db.categories);
  const norm = normalizeVietnamese(trimmed);
  if (active.some((c) => normalizeVietnamese(c.name) === norm)) {
    throw new Error(`Phân loại "${trimmed}" đã tồn tại`);
  }

  const now = new Date().toISOString();
  const maxOrder = active.reduce((max, c) => Math.max(max, c.sortOrder), 0);
  const newCat: Category = {
    id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: trimmed,
    slug: createCategorySlug(trimmed),
    sortOrder: maxOrder + 1,
    updatedAt: now,
  };

  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-cat-add'),
    timestamp: now,
    entityType: 'category',
    entityId: newCat.id,
    entityName: newCat.name,
    action: 'category_created',
    summary: `Thêm tab phân loại "${newCat.name}"`,
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes: [{field: 'name', label: 'Tên phân loại', newValue: newCat.name}],
  };

  return {
    category: newCat,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      categories: [...db.categories, newCat],
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function renameCategoryWithHistory(
  db: StoreDatabase,
  params: {
    categoryId: string;
    newName: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; category: Category; logEntry: ChangeLogEntry | null} {
  const trimmed = params.newName.trim();
  if (!trimmed) {
    throw new Error('Tên phân loại không được để trống');
  }
  const existing = db.categories.find((c) => c.id === params.categoryId && !c.deleted);
  if (!existing) {
    throw new Error('Không tìm thấy phân loại cần đổi tên');
  }
  if (existing.name === trimmed) {
    return {db, category: existing, logEntry: null};
  }
  const active = getActiveCategories(db.categories);
  const norm = normalizeVietnamese(trimmed);
  if (active.some((c) => c.id !== existing.id && normalizeVietnamese(c.name) === norm)) {
    throw new Error(`Phân loại "${trimmed}" đã tồn tại`);
  }

  const now = new Date().toISOString();
  const updated: Category = {
    ...existing,
    name: trimmed,
    slug: createCategorySlug(trimmed),
    updatedAt: now,
  };

  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-cat-ren'),
    timestamp: now,
    entityType: 'category',
    entityId: updated.id,
    entityName: updated.name,
    action: 'category_updated',
    summary: `Đổi tên tab phân loại`,
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes: [{field: 'name', label: 'Tên phân loại', oldValue: existing.name, newValue: updated.name}],
  };

  return {
    category: updated,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      categories: db.categories.map((c) => (c.id === updated.id ? updated : c)),
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function reorderCategoryWithHistory(
  db: StoreDatabase,
  params: {
    categoryId: string;
    direction: 'up' | 'down';
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; moved: boolean} {
  const active = getActiveCategories(db.categories);
  const idx = active.findIndex((c) => c.id === params.categoryId);
  if (idx === -1) return {db, moved: false};

  const swapIdx = params.direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= active.length) {
    return {db, moved: false};
  }

  const now = new Date().toISOString();
  const reordered = active.slice();
  const [item] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, item);

  const orderById = new Map<string, number>();
  reordered.forEach((cat, i) => orderById.set(cat.id, i + 1));

  const nextCategories = db.categories.map((cat) => {
    const nextOrder = orderById.get(cat.id);
    if (nextOrder === undefined || nextOrder === cat.sortOrder) return cat;
    return {...cat, sortOrder: nextOrder, updatedAt: now};
  });

  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-cat-ord'),
    timestamp: now,
    entityType: 'category',
    entityId: item.id,
    entityName: item.name,
    action: 'category_updated',
    summary: `Đổi vị trí tab "${item.name}"`,
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes: [
      {
        field: 'sortOrder',
        label: 'Thứ tự hiển thị',
        oldValue: idx + 1,
        newValue: swapIdx + 1,
      },
    ],
  };

  return {
    moved: true,
    db: {
      ...db,
      revision: db.revision + 1,
      categories: nextCategories,
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function deleteCategoryWithHistory(
  db: StoreDatabase,
  params: {
    categoryId: string;
    reassignToCategoryId?: string;
    actorRole: UserRole;
    actorName: string;
  },
): {db: StoreDatabase; movedProductCount: number; logEntry: ChangeLogEntry} {
  const active = getActiveCategories(db.categories);
  const target = active.find((c) => c.id === params.categoryId);
  if (!target) {
    throw new Error('Không tìm thấy phân loại cần xóa');
  }
  if (active.length <= 1) {
    throw new Error('Cần giữ lại ít nhất 1 tab phân loại hàng');
  }

  const affectedProducts = db.products.filter((p) => !p.deleted && p.categoryId === target.id);
  let targetReassign: Category | undefined;
  if (affectedProducts.length > 0) {
    targetReassign = active.find((c) => c.id === params.reassignToCategoryId && c.id !== target.id);
    if (!targetReassign) {
      throw new Error('Vui lòng chọn phân loại thay thế để chuyển các sản phẩm hiện có');
    }
  }

  const now = new Date().toISOString();
  const nextProducts =
    affectedProducts.length > 0 && targetReassign
      ? db.products.map((p) =>
          !p.deleted && p.categoryId === target.id
            ? {...p, categoryId: targetReassign!.id, updatedAt: now}
            : p,
        )
      : db.products;

  const nextCategories = db.categories.map((c) =>
    c.id === target.id ? {...c, deleted: true, updatedAt: now} : c,
  );

  const logEntry: ChangeLogEntry = {
    id: makeLogId('log-cat-del'),
    timestamp: now,
    entityType: 'category',
    entityId: target.id,
    entityName: target.name,
    action: 'category_deleted',
    summary:
      affectedProducts.length > 0 && targetReassign
        ? `Xóa tab "${target.name}" và chuyển ${affectedProducts.length} SP sang "${targetReassign.name}"`
        : `Xóa tab phân loại "${target.name}"`,
    actorRole: params.actorRole,
    actorName: params.actorName,
    changes:
      affectedProducts.length > 0 && targetReassign
        ? [{field: 'category', label: 'Chuyển sản phẩm sang', oldValue: target.name, newValue: targetReassign.name}]
        : [{field: 'name', label: 'Phân loại đã xóa', oldValue: target.name}],
  };

  return {
    movedProductCount: affectedProducts.length,
    logEntry,
    db: {
      ...db,
      revision: db.revision + 1,
      categories: nextCategories,
      products: nextProducts,
      changeHistory: [logEntry, ...(db.changeHistory ?? [])],
    },
  };
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const result = new Date(date.getTime());
  result.setMonth(result.getMonth() + months);
  return result.toISOString().slice(0, 10);
}

export interface SaleLineInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
}

export function applySalesOrder(
  db: StoreDatabase,
  params: {
    customerName: string;
    customerPhone: string;
    paymentMethod: PaymentMethod;
    discount: number;
    note?: string;
    date?: string;
    createdByRole: UserRole;
    createdByName: string;
    lines: SaleLineInput[];
  },
): {db: StoreDatabase; order: SalesOrder} {
  if (params.lines.length === 0) {
    throw new Error('Đơn hàng chưa có sản phẩm nào');
  }
  const now = params.date ?? new Date().toISOString();
  const productMap = new Map<string, Product>(db.products.map((p) => [p.id, {...p}]));
  const orderItems: SalesOrderItem[] = [];

  for (const line of params.lines) {
    const product = productMap.get(line.productId);
    if (!product || product.deleted) {
      throw new Error(`Sản phẩm không tồn tại trong kho`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new Error(`Số lượng bán của "${product.name}" phải lớn hơn 0`);
    }
    if (line.quantity > product.stockQuantity) {
      throw new Error(
        `Không đủ tồn kho cho "${product.name}" (còn ${product.stockQuantity}, yêu cầu ${line.quantity})`,
      );
    }

    const unitPrice = Math.round(line.unitPrice ?? product.salePrice);
    if (unitPrice < 0) {
      throw new Error(`Giá bán của "${product.name}" không hợp lệ`);
    }

    product.stockQuantity -= line.quantity;
    product.updatedAt = now;

    orderItems.push({
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      quantity: line.quantity,
      unitPrice,
      unitCostAtSale: product.costPrice,
      warrantyMonths: product.warrantyMonths,
      warrantyUntil: addMonthsToIsoDate(now, product.warrantyMonths),
      subtotal: unitPrice * line.quantity,
    });
  }

  const subtotalAmount = orderItems.reduce((sum, i) => sum + i.subtotal, 0);
  const safeDiscount = Math.max(0, Math.min(subtotalAmount, Math.round(params.discount || 0)));
  const totalAmount = subtotalAmount - safeDiscount;
  const totalCost = orderItems.reduce((sum, i) => sum + i.unitCostAtSale * i.quantity, 0);
  const grossProfit = totalAmount - totalCost;

  const dateStamp = now.slice(0, 10).replace(/-/g, '');
  const seq = String(db.salesOrders.length + 1).padStart(3, '0');

  const order: SalesOrder = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: `DH-${dateStamp}-${seq}`,
    date: now,
    customerName: params.customerName.trim() || 'Khách lẻ tại quầy',
    customerPhone: params.customerPhone.trim(),
    paymentMethod: params.paymentMethod,
    discount: safeDiscount,
    items: orderItems,
    subtotalAmount,
    totalAmount,
    totalCost,
    grossProfit,
    createdByRole: params.createdByRole,
    createdByName: params.createdByName,
    note: params.note?.trim() || '',
    createdAt: now,
  };

  return {
    order,
    db: {
      ...db,
      revision: db.revision + 1,
      products: Array.from(productMap.values()),
      salesOrders: [order, ...db.salesOrders],
    },
  };
}

export type StockAlertStatus = 'out_of_stock' | 'low_stock' | 'in_stock';

export function getStockStatus(product: Pick<Product, 'stockQuantity' | 'minStockThreshold'>): StockAlertStatus {
  if (product.stockQuantity <= 0) return 'out_of_stock';
  if (product.stockQuantity <= product.minStockThreshold) return 'low_stock';
  return 'in_stock';
}

export function getLowStockProducts(products: Product[]): Product[] {
  return products
    .filter((p) => !p.deleted && p.stockQuantity <= p.minStockThreshold)
    .sort((a, b) => a.stockQuantity - b.stockQuantity);
}

export function filterProducts(
  products: Product[],
  options: {
    categoryId: string; // 'all' or specific categoryId
    searchQuery: string;
    onlyLowStock?: boolean;
  },
): Product[] {
  const normalizedQuery = normalizeVietnamese(options.searchQuery);
  return products.filter((p) => {
    if (p.deleted) return false;
    if (options.categoryId !== 'all' && p.categoryId !== options.categoryId) return false;
    if (options.onlyLowStock && p.stockQuantity > p.minStockThreshold) return false;
    if (!normalizedQuery) return true;

    const haystack = normalizeVietnamese(`${p.name} ${p.sku} ${p.brand} ${p.warrantyMonths} thang`);
    return normalizedQuery.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export type ReportPeriod = 'week' | 'month';

export interface PeriodBucket {
  key: string;
  label: string;
  revenue: number;
  profit: number;
  orderCount: number;
}

export interface RevenueReportSummary {
  period: ReportPeriod;
  startDate: string;
  endDate: string;
  totalRevenue: number;
  totalCost: number;
  totalGrossProfit: number;
  orderCount: number;
  unitsSold: number;
  buckets: PeriodBucket[];
  topProducts: Array<{
    productId: string;
    sku: string;
    productName: string;
    unitsSold: number;
    revenue: number;
    profit: number;
  }>;
  orders: SalesOrder[];
}

export function buildRevenueReport(
  orders: SalesOrder[],
  period: ReportPeriod,
  referenceDate: Date = new Date(),
): RevenueReportSummary {
  const end = new Date(referenceDate);
  end.setHours(23, 59, 59, 999);

  const start = new Date(referenceDate);
  if (period === 'week') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  }

  const filteredOrders = orders.filter((o) => {
    const t = new Date(o.date).getTime();
    return !Number.isNaN(t) && t >= start.getTime() && t <= end.getTime();
  });

  const bucketsMap = new Map<string, PeriodBucket>();

  if (period === 'week') {
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const dayLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      bucketsMap.set(key, {key, label: dayLabel, revenue: 0, profit: 0, orderCount: 0});
    }
    for (const o of filteredOrders) {
      const key = o.date.slice(0, 10);
      const bucket = bucketsMap.get(key);
      if (bucket) {
        bucket.revenue += o.totalAmount;
        bucket.profit += o.grossProfit;
        bucket.orderCount += 1;
      }
    }
  } else {
    // Group current month into 4-5 weekly ranges
    const daysInMonth = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
    const weekCount = Math.ceil(daysInMonth / 7);
    for (let w = 1; w <= weekCount; w++) {
      const startDay = (w - 1) * 7 + 1;
      const endDay = Math.min(w * 7, daysInMonth);
      const key = `W${w}`;
      bucketsMap.set(key, {
        key,
        label: `Tuần ${w} (${startDay}-${endDay})`,
        revenue: 0,
        profit: 0,
        orderCount: 0,
      });
    }
    for (const o of filteredOrders) {
      const day = new Date(o.date).getDate();
      const w = Math.min(weekCount, Math.floor((day - 1) / 7) + 1);
      const bucket = bucketsMap.get(`W${w}`);
      if (bucket) {
        bucket.revenue += o.totalAmount;
        bucket.profit += o.grossProfit;
        bucket.orderCount += 1;
      }
    }
  }

  const productStats = new Map<
    string,
    {productId: string; sku: string; productName: string; unitsSold: number; revenue: number; profit: number}
  >();

  let totalRevenue = 0;
  let totalCost = 0;
  let totalGrossProfit = 0;
  let unitsSold = 0;

  for (const o of filteredOrders) {
    totalRevenue += o.totalAmount;
    totalCost += o.totalCost;
    totalGrossProfit += o.grossProfit;
    for (const item of o.items) {
      unitsSold += item.quantity;
      const existing = productStats.get(item.productId) ?? {
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
      };
      existing.unitsSold += item.quantity;
      existing.revenue += item.subtotal;
      existing.profit += (item.unitPrice - item.unitCostAtSale) * item.quantity;
      productStats.set(item.productId, existing);
    }
  }

  return {
    period,
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    totalRevenue,
    totalCost,
    totalGrossProfit,
    orderCount: filteredOrders.length,
    unitsSold,
    buckets: Array.from(bucketsMap.values()),
    topProducts: Array.from(productStats.values()).sort((a, b) => b.revenue - a.revenue),
    orders: filteredOrders,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generates UTF-8 with BOM CSV content so Vietnamese text opens cleanly in Microsoft Excel.
 * Masks cost & gross profit columns when includeSensitiveFinancials is false.
 */
export function generateRevenueReportCsv(
  report: RevenueReportSummary,
  includeSensitiveFinancials: boolean,
): string {
  const BOM = '\uFEFF';
  const headers = [
    'Mã đơn',
    'Ngày bán',
    'Khách hàng',
    'SĐT',
    'Thanh toán',
    'Chi tiết sản phẩm',
    'Tổng số lượng',
    'Giảm giá (VND)',
    'Doanh thu (VND)',
    ...(includeSensitiveFinancials ? ['Giá vốn (VND)', 'Lợi nhuận gộp (VND)'] : ['Giá vốn', 'Lợi nhuận gộp']),
    'Người lập',
  ];

  const rows = report.orders.map((order) => {
    const qty = order.items.reduce((s, i) => s + i.quantity, 0);
    const itemsSummary = order.items.map((i) => `${i.productName} (x${i.quantity})`).join('; ');
    return [
      order.code,
      order.date.slice(0, 10),
      order.customerName,
      order.customerPhone,
      order.paymentMethod,
      itemsSummary,
      qty,
      order.discount,
      order.totalAmount,
      ...(includeSensitiveFinancials ? [order.totalCost, order.grossProfit] : ['******', '******']),
      order.createdByName,
    ];
  });

  const summaryRow = [
    'TỔNG CỘNG',
    `${report.startDate} -> ${report.endDate}`,
    `${report.orderCount} đơn`,
    '',
    '',
    '',
    report.unitsSold,
    '',
    report.totalRevenue,
    ...(includeSensitiveFinancials ? [report.totalCost, report.totalGrossProfit] : ['******', '******']),
    '',
  ];

  const lines = [headers, ...rows, summaryRow].map((row) => row.map(escapeCsvCell).join(','));
  return BOM + lines.join('\r\n');
}

/**
 * Generates SpreadsheetML (.xls) compatible directly with Microsoft Excel (multi-sheet or styled table).
 */
export function generateRevenueReportExcelXml(
  report: RevenueReportSummary,
  includeSensitiveFinancials: boolean,
): string {
  const escXml = (v: string | number) =>
    String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const cell = (v: string | number, type: 'String' | 'Number' = 'String') =>
    `<Cell><Data ss:Type="${type}">${escXml(v)}</Data></Cell>`;

  const headerCells = [
    'Mã đơn',
    'Ngày bán',
    'Khách hàng',
    'SĐT',
    'Sản phẩm',
    'SL',
    'Doanh thu (VND)',
    includeSensitiveFinancials ? 'Giá vốn (VND)' : 'Giá vốn',
    includeSensitiveFinancials ? 'Lợi nhuận gộp (VND)' : 'Lợi nhuận gộp',
  ]
    .map((h) => cell(h, 'String'))
    .join('');

  const dataRows = report.orders
    .map((order) => {
      const qty = order.items.reduce((s, i) => s + i.quantity, 0);
      const summary = order.items.map((i) => `${i.productName} (x${i.quantity})`).join('; ');
      return `<Row>${[
        cell(order.code),
        cell(order.date.slice(0, 10)),
        cell(order.customerName),
        cell(order.customerPhone),
        cell(summary),
        cell(qty, 'Number'),
        cell(order.totalAmount, 'Number'),
        includeSensitiveFinancials ? cell(order.totalCost, 'Number') : cell('******'),
        includeSensitiveFinancials ? cell(order.grossProfit, 'Number') : cell('******'),
      ].join('')}</Row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="BaoCaoDoanhThu">
    <Table>
      <Row>${headerCells}</Row>
      ${dataRows}
      <Row>
        ${cell('TỔNG CỘNG')}
        ${cell(`${report.startDate} - ${report.endDate}`)}
        ${cell(`${report.orderCount} đơn`)}
        ${cell('')}
        ${cell('')}
        ${cell(report.unitsSold, 'Number')}
        ${cell(report.totalRevenue, 'Number')}
        ${includeSensitiveFinancials ? cell(report.totalCost, 'Number') : cell('******')}
        ${includeSensitiveFinancials ? cell(report.totalGrossProfit, 'Number') : cell('******')}
      </Row>
    </Table>
  </Worksheet>
</Workbook>`;
}

/**
 * Deterministic offline-first database merge for shared folder / cloud file synchronization.
 * - Categories & Products: last-write-wins by updatedAt timestamp.
 * - StockImports & SalesOrders: union by id (append-only ledgers never drop offline records).
 */
export function mergeDatabases(localDb: StoreDatabase, incomingDb: StoreDatabase): {
  merged: StoreDatabase;
  stats: {productsUpdated: number; importsAdded: number; ordersAdded: number};
} {
  const catMap = new Map<string, Category>(localDb.categories.map((c) => [c.id, c]));
  for (const inc of incomingDb.categories) {
    const cur = catMap.get(inc.id);
    if (!cur || new Date(inc.updatedAt).getTime() > new Date(cur.updatedAt).getTime()) {
      catMap.set(inc.id, inc);
    }
  }

  let productsUpdated = 0;
  const prodMap = new Map<string, Product>(localDb.products.map((p) => [p.id, p]));
  for (const inc of incomingDb.products) {
    const cur = prodMap.get(inc.id);
    if (!cur || new Date(inc.updatedAt).getTime() > new Date(cur.updatedAt).getTime()) {
      prodMap.set(inc.id, inc);
      productsUpdated++;
    }
  }

  const impMap = new Map<string, StockImportRecord>(localDb.stockImports.map((i) => [i.id, i]));
  let importsAdded = 0;
  for (const inc of incomingDb.stockImports) {
    if (!impMap.has(inc.id)) {
      impMap.set(inc.id, inc);
      importsAdded++;
    }
  }

  const ordMap = new Map<string, SalesOrder>(localDb.salesOrders.map((o) => [o.id, o]));
  let ordersAdded = 0;
  for (const inc of incomingDb.salesOrders) {
    if (!ordMap.has(inc.id)) {
      ordMap.set(inc.id, inc);
      ordersAdded++;
    }
  }

  const logMap = new Map<string, ChangeLogEntry>((localDb.changeHistory ?? []).map((l) => [l.id, l]));
  for (const inc of incomingDb.changeHistory ?? []) {
    if (!logMap.has(inc.id)) {
      logMap.set(inc.id, inc);
    }
  }

  const settings =
    new Date(incomingDb.settings.updatedAt).getTime() > new Date(localDb.settings.updatedAt).getTime()
      ? incomingDb.settings
      : localDb.settings;

  const merged: StoreDatabase = {
    schemaVersion: Math.max(localDb.schemaVersion, incomingDb.schemaVersion),
    revision: Math.max(localDb.revision, incomingDb.revision) + 1,
    lastSyncedAt: new Date().toISOString(),
    settings,
    categories: Array.from(catMap.values()).sort((a, b) => a.sortOrder - b.sortOrder),
    products: Array.from(prodMap.values()),
    stockImports: Array.from(impMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    salesOrders: Array.from(ordMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    changeHistory: Array.from(logMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
  };

  return {
    merged,
    stats: {productsUpdated, importsAdded, ordersAdded},
  };
}
