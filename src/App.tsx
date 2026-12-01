import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Plus, ShoppingCart} from 'lucide-react';
import type {
  NavTab,
  PaymentMethod,
  Product,
  SalesOrder,
  StoreDatabase,
  StoreSettings,
  SyncStatusInfo,
  UserRole,
} from './types/inventory';
import {createSeedDatabase} from './data/seedData';
import {hashPin} from './utils/formatters';
import {
  addCategoryWithHistory,
  applySalesOrder,
  applyStockImport,
  deleteCategoryWithHistory,
  deleteProductWithHistory,
  getLowStockProducts,
  mergeDatabases,
  quickUpdateProductPriceAndStock,
  renameCategoryWithHistory,
  reorderCategoryWithHistory,
  restoreProductWithHistory,
  saveProductWithHistory,
  type ImportLineInput,
} from './utils/inventoryLogic';
import {
  createAndLinkDataFile,
  downloadTextFile,
  getStoredFileHandle,
  isFileSystemAccessSupported,
  linkExistingDataFile,
  loadLocalDatabase,
  parseImportedJsonFile,
  readAndMergeFromLinkedFile,
  saveLocalDatabase,
  unlinkDataFile,
  writeDatabaseToLinkedFile,
  type FileSystemFileHandleLike,
} from './services/storageEngine';
import {LayoutShell} from './components/LayoutShell';
import {InventoryView} from './components/InventoryView';
import {PosSalesView, type CartItem} from './components/PosSalesView';
import {StockImportView} from './components/StockImportView';
import {ReportsView} from './components/ReportsView';
import {SyncAndAccessView} from './components/SyncAndAccessView';
import {PinModal} from './components/PinModal';
import {ProductFormModal} from './components/ProductFormModal';
import {VisualSearchModal} from './components/VisualSearchModal';
import {CategoryManagerModal} from './components/CategoryManagerModal';
import {QuickAdjustModal} from './components/QuickAdjustModal';
import {ChangeHistoryModal} from './components/ChangeHistoryModal';
import {OfflineBanner} from './components/OfflineBanner';

export default function App() {
  const [db, setDb] = useState<StoreDatabase | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('inventory');
  const [role, setRole] = useState<UserRole>('admin');
  const [isPinUnlocked, setIsPinUnlocked] = useState(false);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  const [showPinModal, setShowPinModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [quickAdjustProductId, setQuickAdjustProductId] = useState<string | null>(null);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showChangeHistory, setShowChangeHistory] = useState(false);
  const [historyProductId, setHistoryProductId] = useState<string | null>(null);
  const [showVisualSearch, setShowVisualSearch] = useState(false);
  const [preselectedImportProductId, setPreselectedImportProductId] = useState<string | null>(null);

  const [toast, setToast] = useState<string>('');
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>(() => ({
    linkedFileName: null,
    fileSystemSupported: isFileSystemAccessSupported(),
    lastSavedLocalAt: null,
    lastSyncedFileAt: null,
    pendingFileSync: false,
    syncError: null,
  }));

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Initial load from IndexedDB + restore saved file handle metadata
  useEffect(() => {
    let mounted = true;
    (async () => {
      const loaded = await loadLocalDatabase();
      const handle = await getStoredFileHandle();
      if (!mounted) return;
      fileHandleRef.current = handle;
      setDb(loaded);
      setSyncStatus((prev) => ({
        ...prev,
        linkedFileName: handle?.name ?? null,
        lastSavedLocalAt: loaded.lastSyncedAt ?? new Date().toISOString(),
        lastSyncedFileAt: loaded.lastSyncedAt,
      }));
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist every mutation to IndexedDB immediately and auto-write to linked local file if authorized
  const commitDatabase = useCallback((nextDb: StoreDatabase) => {
    setDb(nextDb);
    const savedAt = new Date().toISOString();
    saveLocalDatabase(nextDb).then(() => {
      setSyncStatus((prev) => ({
        ...prev,
        lastSavedLocalAt: savedAt,
      }));
    });

    const handle = fileHandleRef.current;
    if (handle) {
      writeDatabaseToLinkedFile(handle, nextDb)
        .then(({syncedAt}) => {
          setSyncStatus((prev) => ({
            ...prev,
            lastSyncedFileAt: syncedAt,
            pendingFileSync: false,
            syncError: null,
          }));
        })
        .catch(() => {
          setSyncStatus((prev) => ({
            ...prev,
            pendingFileSync: true,
            syncError: 'Tệp liên kết cần xác nhận quyền ghi lại trong mục Đồng bộ.',
          }));
        });
    }
  }, []);

  const handleSwitchRole = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'staff') {
      setIsPinUnlocked(false);
      showToast('Đã chuyển sang chế độ Nhân viên (Giá nhập & Lợi nhuận đã ẩn)');
    } else {
      showToast('Đã chuyển sang chế độ Chủ cửa hàng');
    }
  };

  const handleVerifyPin = (candidate: string): boolean => {
    if (!db) return false;
    const ok = hashPin(candidate) === db.settings.adminPinHash;
    if (ok) {
      setRole('admin');
      setIsPinUnlocked(true);
      showToast('Đã mở khóa hiển thị Giá nhập & Lợi nhuận gộp');
    }
    return ok;
  };

  const handleChangePin = (currentPin: string, newPin: string): {ok: boolean; message: string} => {
    if (!db) return {ok: false, message: 'Hệ thống đang tải dữ liệu.'};
    if (hashPin(currentPin) !== db.settings.adminPinHash) {
      return {ok: false, message: 'Mã PIN hiện tại không đúng.'};
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      return {ok: false, message: 'Mã PIN mới phải gồm 4 đến 6 chữ số.'};
    }
    const nextDb: StoreDatabase = {
      ...db,
      revision: db.revision + 1,
      settings: {
        ...db.settings,
        adminPinHash: hashPin(newPin),
        updatedAt: new Date().toISOString(),
      },
    };
    commitDatabase(nextDb);
    return {ok: true, message: 'Đã cập nhật mã PIN Chủ cửa hàng thành công.'};
  };

  const getCurrentActorName = (currentDb: StoreDatabase) =>
    role === 'admin' ? currentDb.settings.defaultAdminName : currentDb.settings.defaultStaffName;

  const handleSaveProduct = (
    data: Omit<Product, 'id' | 'updatedAt' | 'deleted'>,
    editingId?: string,
    reason?: string,
  ) => {
    if (!db) return;
    try {
      const {db: nextDb, product} = saveProductWithHistory(db, {
        data,
        editingId,
        reason,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      showToast(
        editingId
          ? `Đã cập nhật "${product.name}" và lưu lịch sử`
          : `Đã thêm mới "${product.name}" vào kho`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu sản phẩm');
    }
  };

  const handleQuickAdjustSave = (params: {
    productId: string;
    salePrice: number;
    costPrice?: number;
    stockQuantity: number;
    reason: string;
  }): {error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, product, logEntry} = quickUpdateProductPriceAndStock(db, {
        ...params,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      showToast(
        logEntry
          ? `Đã cập nhật "${product.name}" và ghi lịch sử thay đổi`
          : `Không có thay đổi nào cho "${product.name}"`,
      );
      return {};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Không thể cập nhật giá/tồn kho'};
    }
  };

  const handleDeleteProduct = (productId: string) => {
    if (!db) return;
    try {
      const {db: nextDb, deletedProduct} = deleteProductWithHistory(db, {
        productId,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      showToast(`Đã xóa "${deletedProduct.name}" khỏi cửa hàng (có thể khôi phục trong Lịch sử)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa sản phẩm');
    }
  };

  const handleRestoreProduct = (productId: string) => {
    if (!db) return;
    try {
      const {db: nextDb, restoredProduct} = restoreProductWithHistory(db, {
        productId,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      showToast(`Đã khôi phục sản phẩm "${restoredProduct.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể khôi phục sản phẩm');
    }
  };

  const handleAddCategory = (name: string): {error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, category} = addCategoryWithHistory(db, {
        name,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      setSelectedCategoryId(category.id);
      showToast(`Đã thêm tab phân loại "${category.name}"`);
      return {};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Không thể thêm phân loại'};
    }
  };

  const handleRenameCategory = (categoryId: string, newName: string): {error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, category, logEntry} = renameCategoryWithHistory(db, {
        categoryId,
        newName,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      if (logEntry) {
        commitDatabase(nextDb);
        showToast(`Đã đổi tên phân loại thành "${category.name}"`);
      }
      return {};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Không thể đổi tên phân loại'};
    }
  };

  const handleReorderCategory = (categoryId: string, direction: 'up' | 'down') => {
    if (!db) return;
    const {db: nextDb, moved} = reorderCategoryWithHistory(db, {
      categoryId,
      direction,
      actorRole: role,
      actorName: getCurrentActorName(db),
    });
    if (moved) {
      commitDatabase(nextDb);
      showToast('Đã cập nhật thứ tự tab phân loại');
    }
  };

  const handleDeleteCategory = (categoryId: string, reassignToCategoryId?: string): {error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, movedProductCount} = deleteCategoryWithHistory(db, {
        categoryId,
        reassignToCategoryId,
        actorRole: role,
        actorName: getCurrentActorName(db),
      });
      commitDatabase(nextDb);
      if (selectedCategoryId === categoryId) {
        setSelectedCategoryId('all');
      }
      showToast(
        movedProductCount > 0
          ? `Đã xóa tab phân loại và chuyển ${movedProductCount} sản phẩm`
          : 'Đã xóa tab phân loại hàng',
      );
      return {};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Không thể xóa phân loại'};
    }
  };

  const handleAddToCart = (product: Product) => {
    if (product.stockQuantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stockQuantity) {
          showToast(`"${product.name}" chỉ còn ${product.stockQuantity} sản phẩm trong kho`);
          return prev;
        }
        return prev.map((c) =>
          c.productId === product.id ? {...c, quantity: c.quantity + 1} : c,
        );
      }
      return [...prev, {productId: product.id, quantity: 1}];
    });
    showToast(`Đã thêm "${product.name}" vào đơn bán hàng`);
  };

  const handleUpdateCartQty = (productId: string, quantity: number) => {
    if (!db) return;
    if (quantity <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    const product = db.products.find((p) => p.id === productId);
    if (!product) return;
    const clamped = Math.min(quantity, product.stockQuantity);
    setCart((prev) =>
      prev.map((c) => (c.productId === productId ? {...c, quantity: clamped} : c)),
    );
  };

  const handleCheckout = (params: {
    customerName: string;
    customerPhone: string;
    paymentMethod: PaymentMethod;
    discount: number;
    note: string;
  }): {order?: SalesOrder; error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, order} = applySalesOrder(db, {
        ...params,
        createdByRole: role,
        createdByName: role === 'admin' ? db.settings.defaultAdminName : db.settings.defaultStaffName,
        lines: cart.map((c) => ({productId: c.productId, quantity: c.quantity})),
      });
      commitDatabase(nextDb);
      setCart([]);
      showToast(`Đã lập đơn ${order.code} và trừ tồn kho`);
      return {order};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Không thể tạo đơn hàng'};
    }
  };

  const handleSubmitImport = (params: {
    supplierName: string;
    date: string;
    note: string;
    lines: ImportLineInput[];
  }): {error?: string} => {
    if (!db) return {error: 'Hệ thống chưa sẵn sàng'};
    try {
      const {db: nextDb, record} = applyStockImport(db, {
        ...params,
        createdBy: db.settings.defaultAdminName,
      });
      commitDatabase(nextDb);
      showToast(`Đã nhập phiếu ${record.code} — tự động cập nhật tồn kho & giá vốn`);
      return {};
    } catch (err) {
      return {error: err instanceof Error ? err.message : 'Lỗi khi lập phiếu nhập hàng'};
    }
  };

  const handleUpdateSettings = (
    patch: Partial<Pick<StoreSettings, 'storeName' | 'storeAddress' | 'storePhone'>>,
  ) => {
    if (!db) return;
    commitDatabase({
      ...db,
      revision: db.revision + 1,
      settings: {
        ...db.settings,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  // Sync Handlers
  const handleCreateLinkedFile = async () => {
    if (!db) return;
    const {handle, syncedAt} = await createAndLinkDataFile(db);
    fileHandleRef.current = handle;
    setSyncStatus((prev) => ({
      ...prev,
      linkedFileName: handle.name,
      lastSyncedFileAt: syncedAt,
      pendingFileSync: false,
      syncError: null,
    }));
  };

  const handleOpenLinkedFile = async () => {
    if (!db) return;
    const {handle, mergedDb} = await linkExistingDataFile(db);
    fileHandleRef.current = handle;
    setDb(mergedDb);
    setSyncStatus((prev) => ({
      ...prev,
      linkedFileName: handle.name,
      lastSyncedFileAt: mergedDb.lastSyncedAt,
      pendingFileSync: false,
      syncError: null,
    }));
  };

  const handleSyncFromLinkedFile = async () => {
    if (!db || !fileHandleRef.current) return;
    const {mergedDb} = await readAndMergeFromLinkedFile(fileHandleRef.current, db);
    setDb(mergedDb);
    setSyncStatus((prev) => ({
      ...prev,
      lastSyncedFileAt: mergedDb.lastSyncedAt,
      pendingFileSync: false,
      syncError: null,
    }));
  };

  const handlePushToLinkedFile = async () => {
    if (!db || !fileHandleRef.current) return;
    const {syncedAt} = await writeDatabaseToLinkedFile(fileHandleRef.current, db);
    setSyncStatus((prev) => ({
      ...prev,
      lastSyncedFileAt: syncedAt,
      pendingFileSync: false,
      syncError: null,
    }));
  };

  const handleUnlinkFile = async () => {
    await unlinkDataFile();
    fileHandleRef.current = null;
    setSyncStatus((prev) => ({
      ...prev,
      linkedFileName: null,
      pendingFileSync: false,
      syncError: null,
    }));
  };

  const handleExportJsonBackup = () => {
    if (!db) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      JSON.stringify({...db, lastSyncedAt: new Date().toISOString()}, null, 2),
      `khoviet-data-${dateStamp}.json`,
      'application/json;charset=utf-8',
    );
    showToast('Đã xuất tệp dữ liệu đồng bộ (.json)');
  };

  const handleImportJsonBackup = async (file: File) => {
    if (!db) return;
    const incoming = await parseImportedJsonFile(file);
    const {merged} = mergeDatabases(db, incoming);
    commitDatabase(merged);
  };

  const handleResetDemoData = () => {
    const fresh = createSeedDatabase();
    commitDatabase(fresh);
    setCart([]);
    setIsPinUnlocked(false);
    showToast('Đã khôi phục dữ liệu mẫu ban đầu');
  };

  const lowStockCount = useMemo(
    () => (db ? getLowStockProducts(db.products).length : 0),
    [db],
  );

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);

  if (!db) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 font-medium">Đang khởi tạo dữ liệu kho cục bộ...</div>
      </div>
    );
  }

  // Contextual single primary CTA in top bar
  const headerAction =
    activeTab === 'inventory' ? (
      role === 'admin' ? (
        <button
          type="button"
          onClick={() => {
            setEditingProduct(null);
            setShowProductModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] md:min-h-[40px] rounded-lg bg-slate-900 text-xs md:text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Thêm sản phẩm</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setActiveTab('pos')}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] md:min-h-[40px] rounded-lg bg-blue-700 text-xs md:text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span>Tạo đơn ({cartCount})</span>
        </button>
      )
    ) : activeTab !== 'pos' ? (
      <button
        type="button"
        onClick={() => setActiveTab('pos')}
        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] md:min-h-[40px] rounded-lg bg-blue-700 text-xs md:text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <ShoppingCart className="w-4 h-4 shrink-0" />
        <span>Bán hàng{cartCount > 0 ? ` (${cartCount})` : ''}</span>
      </button>
    ) : null;

  return (
    <>
      <LayoutShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        storeName={db.settings.storeName}
        role={role}
        isPinUnlocked={isPinUnlocked}
        lowStockCount={lowStockCount}
        cartCount={cartCount}
        syncStatus={syncStatus}
        onSwitchRole={handleSwitchRole}
        onRequestPinUnlock={() => setShowPinModal(true)}
        onLockPin={() => {
          setIsPinUnlocked(false);
          showToast('Đã khóa và ẩn giá nhập');
        }}
        headerAction={headerAction}
      >
        {activeTab === 'inventory' && (
          <InventoryView
            categories={db.categories}
            products={db.products}
            historyCount={(db.changeHistory ?? []).length}
            role={role}
            isPinUnlocked={isPinUnlocked}
            selectedCategoryId={selectedCategoryId}
            searchQuery={searchQuery}
            onCategoryChange={setSelectedCategoryId}
            onSearchChange={setSearchQuery}
            onOpenVisualSearch={() => setShowVisualSearch(true)}
            onOpenCategoryManager={() => setShowCategoryManager(true)}
            onOpenAllHistory={() => {
              setHistoryProductId(null);
              setShowChangeHistory(true);
            }}
            onOpenProductHistory={(productId) => {
              setHistoryProductId(productId);
              setShowChangeHistory(true);
            }}
            onOpenQuickAdjust={(prod) => setQuickAdjustProductId(prod.id)}
            onRequestPinUnlock={() => setShowPinModal(true)}
            onLockPin={() => {
              setIsPinUnlocked(false);
              showToast('Đã khóa và ẩn giá nhập');
            }}
            onAddProduct={() => {
              setEditingProduct(null);
              setShowProductModal(true);
            }}
            onEditProduct={(prod) => {
              setEditingProduct(prod);
              setShowProductModal(true);
            }}
            onDeleteProduct={handleDeleteProduct}
            onQuickImport={(productId) => {
              setPreselectedImportProductId(productId);
              setActiveTab('imports');
            }}
            onAddToCart={handleAddToCart}
          />
        )}

        {activeTab === 'pos' && (
          <PosSalesView
            categories={db.categories}
            products={db.products}
            storeName={db.settings.storeName}
            storeAddress={db.settings.storeAddress}
            storePhone={db.settings.storePhone}
            cart={cart}
            onAddToCart={handleAddToCart}
            onUpdateCartQty={handleUpdateCartQty}
            onRemoveFromCart={(id) => setCart((prev) => prev.filter((c) => c.productId !== id))}
            onClearCart={() => setCart([])}
            onOpenVisualSearch={() => setShowVisualSearch(true)}
            onCheckout={handleCheckout}
          />
        )}

        {activeTab === 'imports' && (
          <StockImportView
            products={db.products}
            stockImports={db.stockImports}
            role={role}
            isPinUnlocked={isPinUnlocked}
            preselectedProductId={preselectedImportProductId}
            onClearPreselected={() => setPreselectedImportProductId(null)}
            onRequestPinUnlock={() => setShowPinModal(true)}
            onSubmitImport={handleSubmitImport}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            salesOrders={db.salesOrders}
            role={role}
            isPinUnlocked={isPinUnlocked}
            onRequestPinUnlock={() => setShowPinModal(true)}
            onLockPin={() => {
              setIsPinUnlocked(false);
              showToast('Đã ẩn lợi nhuận gộp');
            }}
          />
        )}

        {activeTab === 'sync' && (
          <SyncAndAccessView
            role={role}
            isPinUnlocked={isPinUnlocked}
            revision={db.revision}
            settings={db.settings}
            syncStatus={syncStatus}
            onSwitchRole={handleSwitchRole}
            onRequestPinUnlock={() => setShowPinModal(true)}
            onLockPin={() => {
              setIsPinUnlocked(false);
              showToast('Đã khóa và ẩn giá nhập');
            }}
            onChangePin={handleChangePin}
            onUpdateSettings={handleUpdateSettings}
            onCreateLinkedFile={handleCreateLinkedFile}
            onOpenLinkedFile={handleOpenLinkedFile}
            onSyncFromLinkedFile={handleSyncFromLinkedFile}
            onPushToLinkedFile={handlePushToLinkedFile}
            onUnlinkFile={handleUnlinkFile}
            onExportJsonBackup={handleExportJsonBackup}
            onImportJsonBackup={handleImportJsonBackup}
            onResetDemoData={handleResetDemoData}
          />
        )}
      </LayoutShell>

      {/* Modals */}
      <PinModal
        isOpen={showPinModal}
        onClose={() => setShowPinModal(false)}
        onVerify={handleVerifyPin}
      />

      <ProductFormModal
        isOpen={showProductModal}
        editingProduct={editingProduct}
        categories={db.categories}
        defaultCategoryId={selectedCategoryId}
        canSeeCost={role === 'admin' && isPinUnlocked}
        onRequestPinUnlock={() => setShowPinModal(true)}
        onClose={() => {
          setShowProductModal(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
      />

      <QuickAdjustModal
        isOpen={quickAdjustProductId !== null}
        product={db.products.find((p) => p.id === quickAdjustProductId) ?? null}
        canSeeCost={role === 'admin' && isPinUnlocked}
        onClose={() => setQuickAdjustProductId(null)}
        onRequestPinUnlock={() => setShowPinModal(true)}
        onSave={handleQuickAdjustSave}
      />

      <CategoryManagerModal
        isOpen={showCategoryManager}
        categories={db.categories}
        products={db.products}
        onClose={() => setShowCategoryManager(false)}
        onAddCategory={handleAddCategory}
        onRenameCategory={handleRenameCategory}
        onReorderCategory={handleReorderCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <ChangeHistoryModal
        isOpen={showChangeHistory}
        history={db.changeHistory ?? []}
        products={db.products}
        filterProductId={historyProductId}
        role={role}
        isPinUnlocked={isPinUnlocked}
        onClose={() => {
          setShowChangeHistory(false);
          setHistoryProductId(null);
        }}
        onClearProductFilter={() => setHistoryProductId(null)}
        onRestoreProduct={handleRestoreProduct}
        onRequestPinUnlock={() => setShowPinModal(true)}
        onLockPin={() => {
          setIsPinUnlocked(false);
          showToast('Đã khóa và ẩn giá nhập');
        }}
      />

      <VisualSearchModal
        isOpen={showVisualSearch}
        products={db.products}
        categories={db.categories}
        onClose={() => setShowVisualSearch(false)}
        onSelectProduct={(prod) => {
          setSelectedCategoryId(prod.categoryId);
          setSearchQuery(prod.sku);
          setActiveTab('inventory');
        }}
        onQuickAddToCart={(prod) => {
          handleAddToCart(prod);
          setActiveTab('pos');
        }}
      />

      <OfflineBanner />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm rounded-lg bg-slate-900 text-white px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
