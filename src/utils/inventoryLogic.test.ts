import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedDatabase} from '../data/seedData';
import {
  addCategoryWithHistory,
  applySalesOrder,
  applyStockImport,
  buildRevenueReport,
  calculateWeightedAverageCost,
  deleteCategoryWithHistory,
  deleteProductWithHistory,
  filterProducts,
  generateRevenueReportCsv,
  getActiveCategories,
  getLowStockProducts,
  mergeDatabases,
  quickUpdateProductPriceAndStock,
  renameCategoryWithHistory,
  reorderCategoryWithHistory,
  restoreProductWithHistory,
  saveProductWithHistory,
} from './inventoryLogic';

test('calculateWeightedAverageCost handles normal restock and zero stock', () => {
  // 2 items @ 10,000,000 + 3 items @ 12,000,000 = 56,000,000 / 5 = 11,200,000
  assert.equal(calculateWeightedAverageCost(2, 10000000, 3, 12000000), 11200000);
  // 0 existing stock -> takes import price directly
  assert.equal(calculateWeightedAverageCost(0, 9999999, 4, 8500000), 8500000);
  // Rejects non-positive quantity
  assert.throws(() => calculateWeightedAverageCost(5, 1000000, 0, 1000000));
});

test('applyStockImport updates stock quantity, weighted average cost, and appends history', () => {
  const db = createSeedDatabase();
  const fridge = db.products.find((p) => p.id === 'prod-fridge-380')!;
  assert.equal(fridge.stockQuantity, 2);
  assert.equal(fridge.costPrice, 9200000);

  const {db: nextDb, record} = applyStockImport(db, {
    supplierName: 'Samsung VN Official',
    date: '2026-11-30',
    note: 'Nhập bổ sung gấp',
    createdBy: 'Chủ CH',
    lines: [{productId: 'prod-fridge-380', quantity: 2, importUnitPrice: 10000000}],
  });

  const updatedFridge = nextDb.products.find((p) => p.id === 'prod-fridge-380')!;
  assert.equal(updatedFridge.stockQuantity, 4);
  assert.equal(updatedFridge.costPrice, 9600000);
  assert.equal(nextDb.stockImports.length, db.stockImports.length + 1);
  assert.equal(record.totalAmount, 20000000);
  assert.equal(record.items[0].newAverageCostPrice, 9600000);
  assert.equal(nextDb.changeHistory.length, db.changeHistory.length + 1);
  assert.equal(nextDb.changeHistory[0].action, 'product_stock_adjusted');
});

test('applySalesOrder deducts stock, calculates gross profit, and rejects overselling', () => {
  const db = createSeedDatabase();
  const tv = db.products.find((p) => p.id === 'prod-tv-55')!;

  const {db: nextDb, order} = applySalesOrder(db, {
    customerName: 'Nguyễn Văn A',
    customerPhone: '0901234567',
    paymentMethod: 'transfer',
    discount: 500000,
    createdByRole: 'staff',
    createdByName: 'Thu Hà',
    lines: [{productId: tv.id, quantity: 2}],
  });

  const updatedTv = nextDb.products.find((p) => p.id === tv.id)!;
  assert.equal(updatedTv.stockQuantity, tv.stockQuantity - 2);
  assert.equal(order.subtotalAmount, tv.salePrice * 2);
  assert.equal(order.totalAmount, tv.salePrice * 2 - 500000);
  assert.equal(order.totalCost, tv.costPrice * 2);
  assert.equal(order.grossProfit, order.totalAmount - order.totalCost);

  // Overselling must throw
  assert.throws(() =>
    applySalesOrder(nextDb, {
      customerName: 'Khách B',
      customerPhone: '',
      paymentMethod: 'cash',
      discount: 0,
      createdByRole: 'staff',
      createdByName: 'Thu Hà',
      lines: [{productId: tv.id, quantity: 99}],
    }),
  );
});

test('low-stock alerts and Vietnamese diacritic-insensitive search work accurately', () => {
  const db = createSeedDatabase();
  const low = getLowStockProducts(db.products);
  // prod-ac-12k (1 <= 4), prod-fridge-380 (2 <= 3), prod-robot-q8 (3 <= 3)
  assert.equal(low.length, 3);
  assert.equal(low[0].id, 'prod-ac-12k');

  const searchRes = filterProducts(db.products, {
    categoryId: 'all',
    searchQuery: 'noi chien philips',
  });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].sku, 'NC-PH-62LPRO');

  const tabRes = filterProducts(db.products, {
    categoryId: 'cat-fridge',
    searchQuery: '',
  });
  assert.equal(tabRes.length, 2);
});

test('weekly revenue report and CSV export respect cost/profit masking', () => {
  const db = createSeedDatabase();
  const report = buildRevenueReport(db.salesOrders, 'week', new Date());
  assert.ok(report.orderCount >= 4);
  assert.equal(report.buckets.length, 7);

  const staffCsv = generateRevenueReportCsv(report, false);
  assert.ok(staffCsv.startsWith('\uFEFF'));
  assert.ok(staffCsv.includes('******'));
  assert.ok(!staffCsv.includes(String(report.totalGrossProfit)));

  const adminCsv = generateRevenueReportCsv(report, true);
  assert.ok(adminCsv.includes(String(report.totalGrossProfit)));
});

test('product create, quick price/stock change, delete and restore all record changeHistory', () => {
  const base = createSeedDatabase();

  // 1. Create product
  const {db: db1, product: created, logEntry: createLog} = saveProductWithHistory(base, {
    data: {
      sku: 'MLK-SH-FP40',
      name: 'Máy lọc không khí Sharp FP-J40E',
      brand: 'Sharp',
      categoryId: 'cat-ac',
      imageUrl: '',
      stockQuantity: 4,
      costPrice: 3200000,
      salePrice: 4190000,
      minStockThreshold: 2,
      warrantyMonths: 12,
      warrantyNote: 'BH chính hãng',
    },
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(createLog?.action, 'product_created');
  assert.equal(db1.changeHistory.length, base.changeHistory.length + 1);

  // 2. Quick price change (without altering costPrice)
  const {db: db2, logEntry: priceLog} = quickUpdateProductPriceAndStock(db1, {
    productId: created.id,
    salePrice: 3990000,
    stockQuantity: 4,
    reason: 'Giảm giá cuối tuần',
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(priceLog?.action, 'product_price_changed');
  assert.equal(priceLog?.reason, 'Giảm giá cuối tuần');
  assert.equal(priceLog?.changes.length, 1);
  assert.equal(priceLog?.changes[0].oldValue, 4190000);
  assert.equal(priceLog?.changes[0].newValue, 3990000);
  assert.equal(db2.products.find((p) => p.id === created.id)?.costPrice, 3200000);

  // 3. Quick stock adjustment
  const {db: db3, logEntry: stockLog} = quickUpdateProductPriceAndStock(db2, {
    productId: created.id,
    salePrice: 3990000,
    stockQuantity: 7,
    reason: 'Bổ sung từ kho phụ',
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(stockLog?.action, 'product_stock_adjusted');
  assert.equal(db3.products.find((p) => p.id === created.id)?.stockQuantity, 7);

  // 4. Delete product
  const {db: db4, logEntry: delLog} = deleteProductWithHistory(db3, {
    productId: created.id,
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(delLog.action, 'product_deleted');
  assert.equal(db4.products.find((p) => p.id === created.id)?.deleted, true);

  // 5. Restore product
  const {db: db5, logEntry: resLog} = restoreProductWithHistory(db4, {
    productId: created.id,
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(resLog.action, 'product_restored');
  assert.equal(db5.products.find((p) => p.id === created.id)?.deleted, false);
});

test('category add, rename, reorder, and delete with safe product reassignment work and log history', () => {
  const base = createSeedDatabase();

  // Add category
  const {db: db1, category: added} = addCategoryWithHistory(base, {
    name: 'Quạt & Máy lọc khí',
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(getActiveCategories(db1.categories).length, 6);
  // Duplicate name must throw
  assert.throws(() =>
    addCategoryWithHistory(db1, {
      name: 'quat & may loc khi',
      actorRole: 'admin',
      actorName: 'Chủ CH',
    }),
  );

  // Rename category
  const {db: db2, category: renamed} = renameCategoryWithHistory(db1, {
    categoryId: added.id,
    newName: 'Thiết bị lọc khí',
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(renamed.name, 'Thiết bị lọc khí');
  assert.equal(db2.changeHistory[0].action, 'category_updated');

  // Reorder category up
  const {db: db3, moved} = reorderCategoryWithHistory(db2, {
    categoryId: added.id,
    direction: 'up',
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(moved, true);
  const ordered = getActiveCategories(db3.categories);
  assert.equal(ordered[ordered.length - 2].id, added.id);

  // Deleting a category with products requires reassignToCategoryId
  assert.throws(() =>
    deleteCategoryWithHistory(db3, {
      categoryId: 'cat-fridge',
      actorRole: 'admin',
      actorName: 'Chủ CH',
    }),
  );

  const {db: db4, movedProductCount} = deleteCategoryWithHistory(db3, {
    categoryId: 'cat-fridge',
    reassignToCategoryId: added.id,
    actorRole: 'admin',
    actorName: 'Chủ CH',
  });
  assert.equal(movedProductCount, 2);
  assert.equal(getActiveCategories(db4.categories).some((c) => c.id === 'cat-fridge'), false);
  const reassigned = db4.products.filter((p) => !p.deleted && p.categoryId === added.id);
  assert.equal(reassigned.length, 2);
  assert.equal(db4.changeHistory[0].action, 'category_deleted');
});

test('mergeDatabases merges offline orders and changeHistory without losing records', () => {
  const base = createSeedDatabase();
  const {db: desktopDb} = applyStockImport(base, {
    supplierName: 'NPP A',
    date: '2026-11-30',
    note: 'Desktop import',
    createdBy: 'Admin',
    lines: [{productId: 'prod-ac-12k', quantity: 5, importUnitPrice: 8400000}],
  });

  const {db: mobileOfflineDb} = applySalesOrder(base, {
    customerName: 'Khách offline',
    customerPhone: '0911111111',
    paymentMethod: 'cash',
    discount: 0,
    createdByRole: 'staff',
    createdByName: 'Mobile Staff',
    lines: [{productId: 'prod-fryer-62', quantity: 1}],
  });

  const {db: mobileWithPriceChange} = quickUpdateProductPriceAndStock(mobileOfflineDb, {
    productId: 'prod-fryer-62',
    salePrice: 2590000,
    stockQuantity: 10,
    reason: 'Giảm giá trên điện thoại',
    actorRole: 'admin',
    actorName: 'Admin',
  });

  const {merged, stats} = mergeDatabases(desktopDb, mobileWithPriceChange);
  assert.equal(stats.ordersAdded, 1);
  assert.equal(merged.salesOrders.length, base.salesOrders.length + 1);
  assert.equal(merged.stockImports.length, base.stockImports.length + 1);
  assert.equal(merged.changeHistory.length, base.changeHistory.length + 2);
});

