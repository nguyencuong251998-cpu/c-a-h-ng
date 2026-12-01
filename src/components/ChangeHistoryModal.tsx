import React, {useMemo, useState} from 'react';
import {ArrowRight, History, Lock, RotateCcw, Search, Unlock, X} from 'lucide-react';
import type {ChangeActionType, ChangeFieldDiff, ChangeLogEntry, Product, UserRole} from '../types/inventory';
import {formatDateTime, formatVnd, normalizeVietnamese} from '../utils/formatters';

type HistoryFilter = 'all' | 'price' | 'product' | 'stock' | 'category';

interface ChangeHistoryModalProps {
  isOpen: boolean;
  history: ChangeLogEntry[];
  products: Product[];
  filterProductId: string | null;
  role: UserRole;
  isPinUnlocked: boolean;
  onClose: () => void;
  onClearProductFilter: () => void;
  onRestoreProduct: (productId: string) => void;
  onRequestPinUnlock: () => void;
  onLockPin: () => void;
}

const ACTION_META: Record<ChangeActionType, {label: string; toneClass: string}> = {
  product_created: {label: 'Thêm sản phẩm', toneClass: 'text-emerald-700'},
  product_updated: {label: 'Cập nhật SP', toneClass: 'text-blue-700'},
  product_price_changed: {label: 'Thay đổi giá', toneClass: 'text-amber-700'},
  product_stock_adjusted: {label: 'Điều chỉnh tồn kho', toneClass: 'text-indigo-700'},
  product_deleted: {label: 'Xóa sản phẩm', toneClass: 'text-red-700'},
  product_restored: {label: 'Khôi phục SP', toneClass: 'text-emerald-700'},
  category_created: {label: 'Thêm phân loại', toneClass: 'text-emerald-700'},
  category_updated: {label: 'Sửa phân loại', toneClass: 'text-blue-700'},
  category_deleted: {label: 'Xóa phân loại', toneClass: 'text-red-700'},
};

function formatDiffValue(diff: ChangeFieldDiff, val: string | number | null | undefined, canSeeCost: boolean): string {
  if (val === undefined || val === null || val === '') return '—';
  if (diff.sensitive && !canSeeCost) return '******';
  if (diff.field === 'salePrice' || diff.field === 'costPrice') {
    return typeof val === 'number' ? formatVnd(val) : String(val);
  }
  if (diff.field === 'stockQuantity') {
    return `${val} sp`;
  }
  if (diff.field === 'warrantyMonths') {
    return `${val} tháng`;
  }
  if (diff.field === 'sortOrder') {
    return `Vị trí #${val}`;
  }
  return String(val);
}

export const ChangeHistoryModal: React.FC<ChangeHistoryModalProps> = ({
  isOpen,
  history,
  products,
  filterProductId,
  role,
  isPinUnlocked,
  onClose,
  onClearProductFilter,
  onRestoreProduct,
  onRequestPinUnlock,
  onLockPin,
}) => {
  const [filterType, setFilterType] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState('');

  const canSeeCost = role === 'admin' && isPinUnlocked;
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const focusedProduct = filterProductId ? productById.get(filterProductId) ?? null : null;

  const filteredLogs = useMemo(() => {
    const q = normalizeVietnamese(search);
    return history.filter((entry) => {
      if (filterProductId && entry.entityId !== filterProductId) return false;

      if (filterType === 'price') {
        const hasPrice =
          entry.action === 'product_price_changed' ||
          entry.changes.some((c) => c.field === 'salePrice' || c.field === 'costPrice');
        if (!hasPrice) return false;
      } else if (filterType === 'product') {
        if (
          entry.action !== 'product_created' &&
          entry.action !== 'product_updated' &&
          entry.action !== 'product_deleted' &&
          entry.action !== 'product_restored'
        ) {
          return false;
        }
      } else if (filterType === 'stock') {
        const hasStock =
          entry.action === 'product_stock_adjusted' ||
          entry.changes.some((c) => c.field === 'stockQuantity');
        if (!hasStock) return false;
      } else if (filterType === 'category') {
        if (entry.entityType !== 'category') return false;
      }

      if (!q) return true;
      const haystack = normalizeVietnamese(
        `${entry.entityName} ${entry.entitySku ?? ''} ${entry.summary} ${entry.reason ?? ''} ${entry.actorName}`,
      );
      return q.split(/\s+/).every((tok) => haystack.includes(tok));
    });
  }, [history, filterProductId, filterType, search]);

  if (!isOpen) return null;

  const filterOptions: Array<{id: HistoryFilter; label: string}> = [
    {id: 'all', label: 'Tất cả'},
    {id: 'price', label: 'Đổi giá'},
    {id: 'stock', label: 'Tồn kho'},
    {id: 'product', label: 'Thêm / Sửa / Xóa SP'},
    {id: 'category', label: 'Phân loại hàng'},
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-history-title"
    >
      <div className="w-full max-w-3xl rounded-xl bg-white border border-slate-200 shadow-xl my-6 overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 id="change-history-title" className="text-base font-semibold text-slate-900 truncate">
                {focusedProduct ? `Lịch sử thay đổi: ${focusedProduct.name}` : 'Lịch sử thay đổi cửa hàng'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {focusedProduct
                ? `Mã SKU: ${focusedProduct.sku} · Ghi nhận mọi lần đổi giá, điều chỉnh kho và chỉnh sửa thông tin.`
                : 'Theo dõi toàn bộ thao tác thêm/sửa/xóa sản phẩm, thay đổi giá bán, tồn kho và tab phân loại.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'admin' && (
              <button
                type="button"
                onClick={canSeeCost ? onLockPin : onRequestPinUnlock}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {canSeeCost ? <Unlock className="w-3.5 h-3.5 text-emerald-700" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{canSeeCost ? 'Ẩn giá nhập' : 'Mở PIN'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng lịch sử thay đổi"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 space-y-2.5 shrink-0">
          {focusedProduct && (
            <div className="flex items-center justify-between gap-2 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              <span>Đang lọc riêng lịch sử của sản phẩm này.</span>
              <button
                type="button"
                onClick={onClearProductFilter}
                className="font-semibold hover:underline cursor-pointer shrink-0"
              >
                Xem toàn bộ lịch sử
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {filterOptions.map((opt) => {
                if (focusedProduct && opt.id === 'category') return null;
                const active = filterType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterType(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative sm:w-60 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Tìm trong lịch sử thay đổi"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm sản phẩm, SKU, lý do..."
                className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* History Timeline List */}
        <div className="flex-1 overflow-y-auto p-5">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-slate-800">Chưa có lịch sử phù hợp</p>
              <p className="text-xs text-slate-500 mt-1">
                Các thao tác thêm/xóa sản phẩm, thay đổi giá hoặc chỉnh sửa phân loại sẽ được ghi nhận tự động tại đây.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
              {filteredLogs.map((entry) => {
                const meta = ACTION_META[entry.action];
                const linkedProduct = entry.entityType === 'product' ? productById.get(entry.entityId) : undefined;
                const canRestore =
                  role === 'admin' && entry.action === 'product_deleted' && Boolean(linkedProduct?.deleted);

                return (
                  <li key={entry.id} className="p-4 space-y-2 hover:bg-slate-50/60 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-semibold ${meta.toneClass}`}>{meta.label}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {formatDateTime(entry.timestamp)}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-600">{entry.actorName}</span>
                      </div>

                      {canRestore && (
                        <button
                          type="button"
                          onClick={() => onRestoreProduct(entry.entityId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Khôi phục sản phẩm
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-slate-900">{entry.entityName}</p>
                      {entry.entitySku && (
                        <span className="text-xs font-mono text-slate-500">{entry.entitySku}</span>
                      )}
                      <span className="text-xs text-slate-500">— {entry.summary}</span>
                    </div>

                    {entry.changes.length > 0 && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 space-y-1 text-xs">
                        {entry.changes.map((diff, idx) => {
                          const hasOld = diff.oldValue !== undefined && diff.oldValue !== null;
                          const hasNew = diff.newValue !== undefined && diff.newValue !== null;
                          return (
                            <div
                              key={`${entry.id}-${diff.field}-${idx}`}
                              className="flex flex-wrap items-center gap-1.5 text-slate-700"
                            >
                              <span className="font-medium text-slate-600">{diff.label}:</span>
                              {hasOld && hasNew ? (
                                <>
                                  <span className="font-mono tabular-nums text-slate-500 line-through">
                                    {formatDiffValue(diff, diff.oldValue, canSeeCost)}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                                    {formatDiffValue(diff, diff.newValue, canSeeCost)}
                                  </span>
                                </>
                              ) : hasNew ? (
                                <span className="font-mono tabular-nums font-semibold text-slate-900">
                                  {formatDiffValue(diff, diff.newValue, canSeeCost)}
                                </span>
                              ) : (
                                <span className="font-mono tabular-nums text-slate-600">
                                  {formatDiffValue(diff, diff.oldValue, canSeeCost)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {entry.reason && (
                      <p className="text-xs text-slate-600">
                        <span className="font-medium text-slate-500">Lý do:</span> {entry.reason}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>
            Hiển thị <strong className="font-mono tabular-nums text-slate-800">{filteredLogs.length}</strong> /{' '}
            <span className="font-mono tabular-nums">{history.length}</span> bản ghi lịch sử
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
