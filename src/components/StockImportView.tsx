import React, {useEffect, useMemo, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lock,
  PackagePlus,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {Product, StockImportRecord, UserRole} from '../types/inventory';
import {formatShortDate, formatVnd} from '../utils/formatters';
import {calculateWeightedAverageCost, type ImportLineInput} from '../utils/inventoryLogic';

interface StockImportViewProps {
  products: Product[];
  stockImports: StockImportRecord[];
  role: UserRole;
  isPinUnlocked: boolean;
  preselectedProductId: string | null;
  onClearPreselected: () => void;
  onRequestPinUnlock: () => void;
  onSubmitImport: (params: {
    supplierName: string;
    date: string;
    note: string;
    lines: ImportLineInput[];
  }) => {error?: string};
}

interface DraftLine {
  uid: string;
  productId: string;
  quantity: string;
  importUnitPrice: string;
}

export const StockImportView: React.FC<StockImportViewProps> = ({
  products,
  stockImports,
  role,
  isPinUnlocked,
  preselectedProductId,
  onClearPreselected,
  onRequestPinUnlock,
  onSubmitImport,
}) => {
  const activeProducts = useMemo(() => products.filter((p) => !p.deleted), [products]);
  const productById = useMemo(() => new Map(activeProducts.map((p) => [p.id, p])), [activeProducts]);
  const canSeeCost = role === 'admin' && isPinUnlocked;

  const [supplierName, setSupplierName] = useState('');
  const [importDate, setImportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<DraftLine[]>(() => {
    const first = activeProducts[0];
    return [
      {
        uid: 'line-1',
        productId: first?.id ?? '',
        quantity: '5',
        importUnitPrice: first ? String(first.costPrice) : '',
      },
    ];
  });
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(stockImports[0]?.id ?? null);

  useEffect(() => {
    if (!preselectedProductId) return;
    const prod = productById.get(preselectedProductId);
    if (prod) {
      setLines([
        {
          uid: `line-${Date.now()}`,
          productId: prod.id,
          quantity: String(Math.max(1, prod.minStockThreshold - prod.stockQuantity + 3)),
          importUnitPrice: String(prod.costPrice),
        },
      ]);
      onClearPreselected();
    }
  }, [preselectedProductId, productById, onClearPreselected]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const imp of stockImports) {
      set.add(imp.date.slice(0, 7));
    }
    return Array.from(set).sort().reverse();
  }, [stockImports]);

  const filteredImports = useMemo(() => {
    if (monthFilter === 'all') return stockImports;
    return stockImports.filter((imp) => imp.date.startsWith(monthFilter));
  }, [stockImports, monthFilter]);

  const addDraftLine = () => {
    const unused = activeProducts.find((p) => !lines.some((l) => l.productId === p.id)) ?? activeProducts[0];
    if (!unused) return;
    setLines((prev) => [
      ...prev,
      {
        uid: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        productId: unused.id,
        quantity: '2',
        importUnitPrice: String(unused.costPrice),
      },
    ]);
  };

  const updateLine = (uid: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.uid !== uid) return l;
        const next = {...l, ...patch};
        if (patch.productId && patch.productId !== l.productId) {
          const p = productById.get(patch.productId);
          if (p) next.importUnitPrice = String(p.costPrice);
        }
        return next;
      }),
    );
  };

  const removeLine = (uid: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.uid !== uid) : prev));
  };

  const draftTotal = useMemo(() => {
    return lines.reduce((sum, l) => {
      const q = Number(l.quantity) || 0;
      const p = Number(l.importUnitPrice) || 0;
      return sum + q * p;
    }, 0);
  }, [lines]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const parsedLines: ImportLineInput[] = [];
    for (const l of lines) {
      const qty = Number(l.quantity);
      const unitPrice = Number(l.importUnitPrice);
      if (!l.productId) {
        setError('Vui lòng chọn sản phẩm cho tất cả các dòng nhập.');
        return;
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        setError('Số lượng nhập phải là số nguyên lớn hơn 0.');
        return;
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0 || l.importUnitPrice.trim() === '') {
        setError('Vui lòng nhập đơn giá nhập hợp lệ.');
        return;
      }
      parsedLines.push({
        productId: l.productId,
        quantity: qty,
        importUnitPrice: Math.round(unitPrice),
      });
    }

    const res = onSubmitImport({
      supplierName,
      date: importDate,
      note,
      lines: parsedLines,
    });

    if (res.error) {
      setError(res.error);
      return;
    }

    setSuccessMsg('Đã lưu phiếu nhập hàng, cập nhật tồn kho và tính lại giá vốn bình quân.');
    setSupplierName('');
    setNote('');
  };

  return (
    <div className="space-y-6">
      {/* Admin Import Creation Form */}
      {role !== 'admin' ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Chức năng nhập hàng dành riêng cho Chủ cửa hàng
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Tài khoản Nhân viên chỉ có thể xem lịch sử ngày nhập và số lượng; đơn giá nhập được ẩn bảo mật (<span className="font-mono">******</span>). Hãy chuyển sang vai trò Chủ cửa hàng để lập phiếu nhập kho.
            </p>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Lập phiếu nhập hàng mới</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hệ thống tự động cộng tồn kho và tính lại giá vốn bình quân gia quyền theo từng lô nhập.
              </p>
            </div>
            {!canSeeCost && (
              <button
                type="button"
                onClick={onRequestPinUnlock}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Mở khóa PIN để xem giá vốn cũ
              </button>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}
          {successMsg && (
            <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="imp-supplier" className="block text-xs font-medium text-slate-700 mb-1">
                  Nhà cung cấp / Tổng kho *
                </label>
                <input
                  id="imp-supplier"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="VD: NPP Điện Máy Miền Bắc"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>

              <div>
                <label htmlFor="imp-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Ngày nhập kho *
                </label>
                <input
                  id="imp-date"
                  type="date"
                  value={importDate}
                  onChange={(e) => setImportDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="imp-note" className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú hóa đơn / lô hàng
                </label>
                <input
                  id="imp-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Hóa đơn VAT #0042..."
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700">Chi tiết hàng nhập</h3>
                <button
                  type="button"
                  onClick={addDraftLine}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm dòng sản phẩm
                </button>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/40">
                {lines.map((line, index) => {
                  const prod = productById.get(line.productId);
                  const qty = Number(line.quantity);
                  const unitPrice = Number(line.importUnitPrice);
                  const validPreview = prod && Number.isInteger(qty) && qty > 0 && Number.isFinite(unitPrice) && unitPrice >= 0;
                  const newAvg = validPreview
                    ? calculateWeightedAverageCost(prod.stockQuantity, prod.costPrice, qty, unitPrice)
                    : null;

                  return (
                    <div key={line.uid} className="p-3.5 space-y-2.5">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                        <div className="md:col-span-5">
                          <label
                            htmlFor={`imp-prod-${index}`}
                            className="block text-xs font-medium text-slate-600 mb-1"
                          >
                            Sản phẩm
                          </label>
                          <select
                            id={`imp-prod-${index}`}
                            value={line.productId}
                            onChange={(e) => updateLine(line.uid, {productId: e.target.value})}
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                          >
                            {activeProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                [{p.sku}] {p.name} (Tồn: {p.stockQuantity})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-2">
                          <label
                            htmlFor={`imp-qty-${index}`}
                            className="block text-xs font-medium text-slate-600 mb-1"
                          >
                            Số lượng nhập
                          </label>
                          <input
                            id={`imp-qty-${index}`}
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) => updateLine(line.uid, {quantity: e.target.value})}
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label
                            htmlFor={`imp-price-${index}`}
                            className="block text-xs font-medium text-slate-600 mb-1"
                          >
                            Đơn giá nhập (VNĐ)
                          </label>
                          <input
                            id={`imp-price-${index}`}
                            type="number"
                            min={0}
                            step={10000}
                            value={line.importUnitPrice}
                            onChange={(e) => updateLine(line.uid, {importUnitPrice: e.target.value})}
                            className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                          />
                        </div>

                        <div className="md:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={lines.length <= 1}
                            onClick={() => removeLine(line.uid)}
                            aria-label="Xóa dòng nhập hàng"
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-700 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {prod && validPreview && newAvg !== null && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                          <span>
                            Tồn kho:{' '}
                            <strong className="font-mono tabular-nums text-slate-900">
                              {prod.stockQuantity} → {prod.stockQuantity + qty}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Giá vốn bình quân:{' '}
                            <strong className="font-mono tabular-nums text-blue-700">
                              {canSeeCost ? formatVnd(prod.costPrice) : '******'} → {formatVnd(newAvg)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Thành tiền:{' '}
                            <strong className="font-mono tabular-nums text-slate-900">
                              {formatVnd(qty * unitPrice)}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200">
              <div className="text-sm text-slate-600">
                Tổng giá trị phiếu nhập:{' '}
                <strong className="text-lg font-mono tabular-nums text-slate-900 ml-1">
                  {formatVnd(draftTotal)}
                </strong>
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                Xác nhận nhập kho
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Import History by Date/Month */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Lịch sử nhập hàng chi tiết ({filteredImports.length} phiếu)
            </h2>
            <p className="text-xs text-slate-500">
              Lưu vết đầy đủ ngày nhập, nhà cung cấp và biến động giá vốn bình quân.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="imp-month-filter" className="text-xs text-slate-600 whitespace-nowrap">
              Lọc theo tháng:
            </label>
            <select
              id="imp-month-filter"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              <option value="all">Tất cả thời gian</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredImports.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Chưa có phiếu nhập hàng nào trong khoảng thời gian đã chọn.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredImports.map((record) => {
              const isExpanded = expandedId === record.id;
              const totalUnits = record.items.reduce((s, i) => s + i.quantity, 0);

              return (
                <div key={record.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : record.id)}
                    aria-expanded={isExpanded}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">{record.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{formatShortDate(record.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{record.createdBy}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {record.supplierName}
                      </p>
                      {record.note && (
                        <p className="text-xs text-slate-500 truncate">{record.note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {canSeeCost ? formatVnd(record.totalAmount) : '******'}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          +{totalUnits} sp ({record.items.length} mã)
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-4 bg-slate-50/60 border-t border-slate-100">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse mt-2">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-2 pr-3 font-medium">Sản phẩm</th>
                              <th className="py-2 px-2 text-right font-medium">SL nhập</th>
                              <th className="py-2 px-2 text-right font-medium">Đơn giá nhập</th>
                              <th className="py-2 px-2 text-right font-medium">Giá vốn BQ mới</th>
                              <th className="py-2 pl-2 text-right font-medium">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70">
                            {record.items.map((item) => (
                              <tr key={`${record.id}-${item.productId}`}>
                                <td className="py-2.5 pr-3">
                                  <p className="font-medium text-slate-900">{item.productName}</p>
                                  <p className="font-mono text-[11px] text-slate-500">{item.sku}</p>
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                                  +{item.quantity}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                                  {canSeeCost ? formatVnd(item.importUnitPrice) : '******'}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-blue-700 font-medium">
                                  {canSeeCost ? formatVnd(item.newAverageCostPrice) : '******'}
                                </td>
                                <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {canSeeCost ? formatVnd(item.subtotal) : '******'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
