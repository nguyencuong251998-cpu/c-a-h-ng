import React, {useEffect, useState} from 'react';
import {Lock, Minus, Plus, X} from 'lucide-react';
import type {Product} from '../types/inventory';
import {formatVnd} from '../utils/formatters';
import {ProductImage} from './ProductImage';

interface QuickAdjustModalProps {
  isOpen: boolean;
  product: Product | null;
  canSeeCost: boolean;
  onClose: () => void;
  onRequestPinUnlock: () => void;
  onSave: (params: {
    productId: string;
    salePrice: number;
    costPrice?: number;
    stockQuantity: number;
    reason: string;
  }) => {error?: string};
}

export const QuickAdjustModal: React.FC<QuickAdjustModalProps> = ({
  isOpen,
  product,
  canSeeCost,
  onClose,
  onRequestPinUnlock,
  onSave,
}) => {
  const [salePrice, setSalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('0');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !product) return;
    setSalePrice(String(product.salePrice));
    setCostPrice(String(product.costPrice));
    setStockQuantity(String(product.stockQuantity));
    setReason('');
    setError('');
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const parsedSale = Number(salePrice);
  const parsedCost = Number(costPrice);
  const parsedStock = Number(stockQuantity);

  const saleDelta = Number.isFinite(parsedSale) ? Math.round(parsedSale) - product.salePrice : 0;
  const stockDelta = Number.isInteger(parsedStock) ? parsedStock - product.stockQuantity : 0;

  const adjustStockBy = (delta: number) => {
    const cur = Number.isFinite(Number(stockQuantity)) ? Math.trunc(Number(stockQuantity)) : product.stockQuantity;
    setStockQuantity(String(Math.max(0, cur + delta)));
  };

  const adjustSaleBy = (delta: number) => {
    const cur = Number.isFinite(Number(salePrice)) ? Math.round(Number(salePrice)) : product.salePrice;
    setSalePrice(String(Math.max(0, cur + delta)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(parsedSale) || parsedSale <= 0) {
      setError('Giá bán ra phải lớn hơn 0.');
      return;
    }
    if (canSeeCost && (!Number.isFinite(parsedCost) || parsedCost < 0 || costPrice.trim() === '')) {
      setError('Giá nhập phải là số không âm.');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError('Số lượng tồn kho phải là số nguyên không âm.');
      return;
    }

    const res = onSave({
      productId: product.id,
      salePrice: Math.round(parsedSale),
      costPrice: canSeeCost ? Math.round(parsedCost) : undefined,
      stockQuantity: parsedStock,
      reason: reason.trim(),
    });

    if (res.error) {
      setError(res.error);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-adjust-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl my-8 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="quick-adjust-title" className="text-base font-semibold text-slate-900">
              Đổi giá & Điều chỉnh tồn kho
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cập nhật nhanh giá bán hoặc thêm/bớt số lượng — tự động lưu vào lịch sử.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ đổi giá và tồn kho"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Product Summary */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="w-14 h-12 rounded-md overflow-hidden border border-slate-200 shrink-0">
              <ProductImage src={product.imageUrl} alt={product.name} className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-mono text-slate-500">{product.sku}</p>
              <p className="text-sm font-semibold text-slate-900 truncate">{product.name}</p>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Sale Price */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-sale-price" className="text-xs font-semibold text-slate-700">
                Giá bán ra mới (VNĐ) *
              </label>
              <span className="text-xs text-slate-500">
                Hiện tại: <span className="font-mono tabular-nums font-medium">{formatVnd(product.salePrice)}</span>
              </span>
            </div>
            <input
              id="quick-sale-price"
              type="number"
              min={0}
              step={10000}
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-base font-mono tabular-nums font-semibold text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                {[-500000, -100000, 100000, 500000].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => adjustSaleBy(step)}
                    className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-mono tabular-nums text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {step > 0 ? `+${step / 1000}k` : `${step / 1000}k`}
                  </button>
                ))}
              </div>
              {saleDelta !== 0 && (
                <span
                  className={`text-xs font-mono tabular-nums font-semibold ${
                    saleDelta > 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {saleDelta > 0 ? '+' : ''}
                  {formatVnd(saleDelta)}
                </span>
              )}
            </div>
          </div>

          {/* Cost Price (PIN-protected) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-cost-price" className="text-xs font-semibold text-slate-700">
                Giá nhập / Giá vốn (VNĐ)
              </label>
              {!canSeeCost && (
                <button
                  type="button"
                  onClick={onRequestPinUnlock}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  Mở PIN để sửa giá nhập
                </button>
              )}
            </div>
            {canSeeCost ? (
              <input
                id="quick-cost-price"
                type="number"
                min={0}
                step={10000}
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            ) : (
              <div className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 flex items-center justify-between text-sm text-slate-500">
                <span className="font-mono select-none">******</span>
                <span className="text-xs">Giữ nguyên giá nhập hiện tại</span>
              </div>
            )}
          </div>

          {/* Stock Quantity Quick Add/Subtract */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="quick-stock-qty" className="text-xs font-semibold text-slate-700">
                Số lượng tồn kho (Thêm / Bớt)
              </label>
              <span className="text-xs text-slate-500">
                Hiện tại: <span className="font-mono tabular-nums font-medium">{product.stockQuantity}</span> sp
                {stockDelta !== 0 && (
                  <span
                    className={`ml-1.5 font-mono tabular-nums font-semibold ${
                      stockDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    ({stockDelta > 0 ? `+${stockDelta}` : stockDelta})
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustStockBy(-1)}
                aria-label="Giảm tồn kho đi 1"
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                id="quick-stock-qty"
                type="number"
                min={0}
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3.5 text-center text-base font-mono tabular-nums font-semibold text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
              <button
                type="button"
                onClick={() => adjustStockBy(1)}
                aria-label="Tăng tồn kho thêm 1"
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => adjustStockBy(5)}
                className="min-h-[42px] px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          {/* Reason */}
          <div>
            <label htmlFor="quick-adjust-reason" className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do thay đổi (lưu trong lịch sử)
            </label>
            <input
              id="quick-adjust-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Khuyến mãi cuối tuần, cập nhật bảng giá hãng, kiểm kê kho..."
              className="w-full min-h-[42px] rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[42px] rounded-lg bg-blue-700 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
