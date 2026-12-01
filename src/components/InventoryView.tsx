import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Camera,
  Edit3,
  History,
  LayoutGrid,
  List,
  Lock,
  PackagePlus,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {Category, Product, UserRole} from '../types/inventory';
import {formatVnd} from '../utils/formatters';
import {
  filterProducts,
  getActiveCategories,
  getLowStockProducts,
  getStockStatus,
} from '../utils/inventoryLogic';
import {ProductImage} from './ProductImage';

interface InventoryViewProps {
  categories: Category[];
  products: Product[];
  historyCount: number;
  role: UserRole;
  isPinUnlocked: boolean;
  selectedCategoryId: string;
  searchQuery: string;
  onCategoryChange: (catId: string) => void;
  onSearchChange: (q: string) => void;
  onOpenVisualSearch: () => void;
  onOpenCategoryManager: () => void;
  onOpenAllHistory: () => void;
  onOpenProductHistory: (productId: string) => void;
  onOpenQuickAdjust: (product: Product) => void;
  onRequestPinUnlock: () => void;
  onLockPin: () => void;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onQuickImport: (productId: string) => void;
  onAddToCart: (product: Product) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  categories,
  products,
  historyCount,
  role,
  isPinUnlocked,
  selectedCategoryId,
  searchQuery,
  onCategoryChange,
  onSearchChange,
  onOpenVisualSearch,
  onOpenCategoryManager,
  onOpenAllHistory,
  onOpenProductHistory,
  onOpenQuickAdjust,
  onRequestPinUnlock,
  onLockPin,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onQuickImport,
  onAddToCart,
}) => {
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canSeeCost = role === 'admin' && isPinUnlocked;
  const activeCategories = useMemo(() => getActiveCategories(categories), [categories]);
  const activeProducts = useMemo(() => products.filter((p) => !p.deleted), [products]);
  const lowStockList = useMemo(() => getLowStockProducts(activeProducts), [activeProducts]);
  const categoryById = useMemo(
    () => new Map(activeCategories.map((c) => [c.id, c.name])),
    [activeCategories],
  );

  const effectiveCategoryId =
    selectedCategoryId === 'all' || activeCategories.some((c) => c.id === selectedCategoryId)
      ? selectedCategoryId
      : 'all';

  const filteredProducts = useMemo(
    () =>
      filterProducts(activeProducts, {
        categoryId: effectiveCategoryId,
        searchQuery,
        onlyLowStock,
      }),
    [activeProducts, effectiveCategoryId, searchQuery, onlyLowStock],
  );

  const countByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activeProducts) {
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
    }
    return map;
  }, [activeProducts]);

  const totalInventoryUnits = useMemo(
    () => activeProducts.reduce((s, p) => s + p.stockQuantity, 0),
    [activeProducts],
  );

  const totalInventoryCostValue = useMemo(
    () => activeProducts.reduce((s, p) => s + p.stockQuantity * p.costPrice, 0),
    [activeProducts],
  );

  return (
    <div className="space-y-5">
      {/* Compact Inventory KPI Strip (Flat single-elevation) */}
      <section aria-label="Tổng quan tồn kho" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tổng mã hàng</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeProducts.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Thuộc {activeCategories.length} nhóm hàng
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tổng tồn kho</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalInventoryUnits}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Sản phẩm sẵn sàng bán</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Cảnh báo tồn kho</p>
          <p
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              lowStockList.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {lowStockList.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {lowStockList.length > 0 ? 'Mã đạt/dưới ngưỡng tối thiểu' : 'Tồn kho đang an toàn'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Tổng giá trị vốn</p>
            {role === 'admin' && (
              <button
                type="button"
                onClick={canSeeCost ? onLockPin : onRequestPinUnlock}
                aria-label={canSeeCost ? 'Ẩn giá vốn' : 'Mở khóa giá nhập bằng PIN'}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {canSeeCost ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {canSeeCost ? 'Ẩn' : 'Mở PIN'}
              </button>
            )}
          </div>
          <p className="mt-1 text-xl md:text-2xl font-bold font-mono tabular-nums text-slate-900 truncate">
            {canSeeCost ? formatVnd(totalInventoryCostValue) : '******'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {canSeeCost ? 'Tính theo giá vốn bình quân' : 'Chỉ hiện sau khi nhập PIN Admin'}
          </p>
        </div>
      </section>

      {/* Low Stock Alert Strip */}
      {lowStockList.length > 0 && (
        <section
          aria-label="Cảnh báo hàng sắp hết"
          className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-950 min-w-0">
              <span className="font-semibold">
                {lowStockList.length} sản phẩm sắp hết hàng:
              </span>{' '}
              <span className="text-amber-900">
                {lowStockList
                  .slice(0, 3)
                  .map((p) => `${p.name} (còn ${p.stockQuantity}/${p.minStockThreshold})`)
                  .join(' · ')}
                {lowStockList.length > 3 ? ` và ${lowStockList.length - 3} mã khác` : ''}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyLowStock((prev) => !prev)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                onlyLowStock
                  ? 'bg-amber-800 text-white border-amber-800'
                  : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100/70'
              }`}
            >
              {onlyLowStock ? 'Đang lọc sắp hết' : 'Lọc hàng sắp hết'}
            </button>
          </div>
        </section>
      )}

      {/* Search & Visual Search Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex-1 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Tìm nhanh sản phẩm theo tên, mã SKU hoặc hãng"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm nhanh theo tên sản phẩm, mã SKU, hãng (vd: noi chien, TV-SN)..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <button
            type="button"
            onClick={onOpenVisualSearch}
            className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-blue-700 shrink-0" />
            <span>Tìm bằng ảnh</span>
          </button>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAllHistory}
            className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <History className="w-4 h-4 text-slate-500 shrink-0" />
            <span>Lịch sử thay đổi</span>
            {historyCount > 0 && (
              <span className="font-mono tabular-nums text-xs text-slate-500">({historyCount})</span>
            )}
          </button>

          <div className="inline-flex p-1 bg-slate-200/70 rounded-lg shrink-0" role="group" aria-label="Chế độ hiển thị">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Hiển thị dạng thẻ"
              aria-pressed={viewMode === 'grid'}
              className={`p-2 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Hiển thị dạng bảng"
              aria-pressed={viewMode === 'table'}
              className={`p-2 rounded-md transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Tabs Bar */}
      <div className="border-b border-slate-200 flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân loại sản phẩm theo tab"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveCategoryId === 'all'}
            onClick={() => onCategoryChange('all')}
            className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveCategoryId === 'all'
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Tất cả <span className="font-mono tabular-nums text-xs ml-1 opacity-75">({activeProducts.length})</span>
          </button>

          {activeCategories.map((cat) => {
            const count = countByCategory.get(cat.id) ?? 0;
            const isActive = effectiveCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onCategoryChange(cat.id)}
                className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {cat.name}{' '}
                <span className="font-mono tabular-nums text-xs ml-1 opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {role === 'admin' && (
          <div className="shrink-0 pb-1.5">
            <button
              type="button"
              onClick={onOpenCategoryManager}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>Quản lý phân loại</span>
            </button>
          </div>
        )}
      </div>

      {/* Product List: Empty State, Card Grid, or Data Table */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center">
          <p className="text-base font-semibold text-slate-900">Không tìm thấy sản phẩm phù hợp</p>
          <p className="mt-1 text-sm text-slate-500">
            Thử đổi từ khóa tìm kiếm, tắt bộ lọc hàng sắp hết, hoặc thêm sản phẩm mới vào danh mục này.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {(searchQuery || onlyLowStock || selectedCategoryId !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setOnlyLowStock(false);
                  onCategoryChange('all');
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
            {role === 'admin' && (
              <button
                type="button"
                onClick={onAddProduct}
                className="px-4 py-2 rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                Thêm sản phẩm mới
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((product) => {
            const stockStatus = getStockStatus(product);
            const catName = categoryById.get(product.categoryId) ?? 'Khác';
            const margin = product.salePrice - product.costPrice;

            return (
              <article
                key={product.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="aspect-16/10 bg-slate-100 overflow-hidden border-b border-slate-100">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="p-3.5 space-y-2">
                    {/* Clean unboxed metadata (Zero-Pill Discipline) */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                      <span className="font-mono font-medium text-slate-700">{product.sku}</span>
                      <span aria-hidden="true">·</span>
                      <span>{catName}</span>
                      <span aria-hidden="true">·</span>
                      <span>BH {product.warrantyMonths} tháng</span>
                    </div>

                    <h2 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[40px]">
                      {product.name}
                    </h2>

                    {/* Pricing & Stock Grid */}
                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="block text-[11px] text-slate-500">Giá bán ra</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {formatVnd(product.salePrice)}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[11px] text-slate-500">Giá nhập (vốn BQ)</span>
                        {canSeeCost ? (
                          <span className="font-mono tabular-nums font-semibold text-slate-700">
                            {formatVnd(product.costPrice)}
                          </span>
                        ) : (
                          <span className="font-mono tabular-nums text-slate-400 select-none">
                            ******
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        {stockStatus === 'out_of_stock' ? (
                          <span className="font-semibold text-red-700">
                            Hết hàng (0 / ngưỡng {product.minStockThreshold})
                          </span>
                        ) : stockStatus === 'low_stock' ? (
                          <span className="font-semibold text-amber-700">
                            Sắp hết: còn <span className="font-mono tabular-nums">{product.stockQuantity}</span> (ngưỡng {product.minStockThreshold})
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">
                            Còn hàng: <span className="font-mono tabular-nums font-semibold">{product.stockQuantity}</span> sp
                          </span>
                        )}
                      </div>

                      {canSeeCost && (
                        <span className="font-mono tabular-nums text-slate-500">
                          Lãi: {formatVnd(margin)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="bg-slate-50/70 border-t border-slate-200/80 divide-y divide-slate-200/70">
                  <div className="px-3.5 py-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={product.stockQuantity <= 0}
                      onClick={() => onAddToCart(product)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                      <span>{product.stockQuantity > 0 ? 'Thêm vào đơn' : 'Hết hàng'}</span>
                    </button>

                    {role === 'admin' ? (
                      <button
                        type="button"
                        onClick={() => onOpenQuickAdjust(product)}
                        aria-label={`Đổi giá và tồn kho cho ${product.name}`}
                        className="min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span>Đổi giá / SL</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenProductHistory(product.id)}
                        aria-label={`Xem lịch sử thay đổi của ${product.name}`}
                        className="min-h-[38px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Lịch sử</span>
                      </button>
                    )}
                  </div>

                  {role === 'admin' && (
                    <div className="px-3.5 py-2 flex items-center justify-between gap-1 text-xs">
                      {confirmDeleteId === product.id ? (
                        <div className="w-full flex items-center justify-between gap-2">
                          <span className="text-red-800 font-medium truncate">Xóa sản phẩm này?</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProduct(product.id);
                                setConfirmDeleteId(null);
                              }}
                              aria-label={`Xác nhận xóa ${product.name}`}
                              className="px-2.5 py-1 rounded-md bg-red-700 font-medium text-white hover:bg-red-800 cursor-pointer"
                            >
                              Xác nhận xóa
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onQuickImport(product.id)}
                            aria-label={`Nhập hàng cho ${product.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <PackagePlus className="w-3.5 h-3.5 shrink-0" />
                            <span>Nhập kho</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenProductHistory(product.id)}
                            aria-label={`Lịch sử thay đổi của ${product.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <History className="w-3.5 h-3.5 shrink-0" />
                            <span>Lịch sử</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditProduct(product)}
                            aria-label={`Chỉnh sửa ${product.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5 shrink-0" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(product.id)}
                            aria-label={`Xóa ${product.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Xóa</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* High-Density Table View */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Sản phẩm</th>
                  <th className="py-3 px-3">Mã SKU</th>
                  <th className="py-3 px-3 text-right">Tồn kho</th>
                  <th className="py-3 px-3 text-right">Giá nhập</th>
                  <th className="py-3 px-3 text-right">Giá bán ra</th>
                  <th className="py-3 px-3">Bảo hành</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((product) => {
                  const status = getStockStatus(product);
                  return (
                    <tr key={product.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <div className="w-12 h-9 rounded-md overflow-hidden border border-slate-200 shrink-0">
                            <ProductImage src={product.imageUrl} alt={product.name} className="w-full h-full" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[280px]">{product.name}</p>
                            <p className="text-xs text-slate-500">
                              {categoryById.get(product.categoryId) ?? 'Khác'} · {product.brand}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {product.sku}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            status === 'out_of_stock'
                              ? 'text-red-700 font-semibold'
                              : status === 'low_stock'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-900 font-medium'
                          }
                        >
                          {product.stockQuantity}
                        </span>
                        <span className="text-xs text-slate-400"> / {product.minStockThreshold}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {canSeeCost ? formatVnd(product.costPrice) : '******'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatVnd(product.salePrice)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {product.warrantyMonths} tháng
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={product.stockQuantity <= 0}
                            onClick={() => onAddToCart(product)}
                            className="px-2.5 py-1.5 rounded-md bg-blue-700 text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer"
                          >
                            Bán
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenProductHistory(product.id)}
                            aria-label={`Lịch sử thay đổi của ${product.name}`}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Lịch sử
                          </button>
                          {role === 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenQuickAdjust(product)}
                                aria-label={`Đổi giá và tồn kho cho ${product.name}`}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                              >
                                Đổi giá / SL
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditProduct(product)}
                                aria-label={`Chỉnh sửa ${product.name}`}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Sửa
                              </button>
                              {confirmDeleteId === product.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteProduct(product.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  aria-label={`Xác nhận xóa ${product.name}`}
                                  className="px-2.5 py-1.5 rounded-md bg-red-700 text-xs font-medium text-white hover:bg-red-800 cursor-pointer"
                                >
                                  Xác nhận xóa
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(product.id)}
                                  aria-label={`Xóa ${product.name}`}
                                  className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  Xóa
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
