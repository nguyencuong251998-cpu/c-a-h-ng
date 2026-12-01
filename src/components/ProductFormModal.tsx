import React, {useEffect, useMemo, useState} from 'react';
import {Lock, Upload, X} from 'lucide-react';
import type {Category, Product} from '../types/inventory';
import {getActiveCategories} from '../utils/inventoryLogic';
import {fileToDataUrl} from '../utils/visualMatcher';
import {ProductImage} from './ProductImage';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  categories: Category[];
  defaultCategoryId: string;
  canSeeCost: boolean;
  onRequestPinUnlock: () => void;
  onClose: () => void;
  onSave: (data: Omit<Product, 'id' | 'updatedAt' | 'deleted'>, editingId?: string, reason?: string) => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  editingProduct,
  categories,
  defaultCategoryId,
  canSeeCost,
  onRequestPinUnlock,
  onClose,
  onSave,
}) => {
  const activeCategories = useMemo(() => getActiveCategories(categories), [categories]);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [imageUrl, setImageUrl] = useState('');
  const [stockQuantity, setStockQuantity] = useState('0');
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [minStockThreshold, setMinStockThreshold] = useState('3');
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [warrantyNote, setWarrantyNote] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setSku(editingProduct.sku);
      setBrand(editingProduct.brand);
      setCategoryId(
        activeCategories.some((c) => c.id === editingProduct.categoryId)
          ? editingProduct.categoryId
          : activeCategories[0]?.id ?? editingProduct.categoryId,
      );
      setImageUrl(editingProduct.imageUrl);
      setStockQuantity(String(editingProduct.stockQuantity));
      setCostPrice(String(editingProduct.costPrice));
      setSalePrice(String(editingProduct.salePrice));
      setMinStockThreshold(String(editingProduct.minStockThreshold));
      setWarrantyMonths(String(editingProduct.warrantyMonths));
      setWarrantyNote(editingProduct.warrantyNote ?? '');
      setChangeReason('');
    } else {
      setName('');
      setSku('');
      setBrand('');
      setCategoryId(
        defaultCategoryId !== 'all' && activeCategories.some((c) => c.id === defaultCategoryId)
          ? defaultCategoryId
          : activeCategories[0]?.id ?? '',
      );
      setImageUrl('');
      setStockQuantity('0');
      setCostPrice('');
      setSalePrice('');
      setMinStockThreshold('3');
      setWarrantyMonths('12');
      setWarrantyNote('Bảo hành chính hãng');
      setChangeReason('');
    }
    setError('');
  }, [isOpen, editingProduct, defaultCategoryId, activeCategories]);

  if (!isOpen) return null;

  const isCostEditable = !editingProduct || canSeeCost;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const {dataUrl} = await fileToDataUrl(file);
      setImageUrl(dataUrl);
      setError('');
    } catch {
      setError('Không thể đọc tệp ảnh đã chọn.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedSku = sku.trim().toUpperCase();
    const parsedStock = Number(stockQuantity);
    const parsedCost = isCostEditable ? Number(costPrice) : editingProduct!.costPrice;
    const parsedSale = Number(salePrice);
    const parsedThreshold = Number(minStockThreshold);
    const parsedWarranty = Number(warrantyMonths);

    if (!trimmedName) {
      setError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!trimmedSku) {
      setError('Vui lòng nhập mã SKU sản phẩm.');
      return;
    }
    if (!categoryId) {
      setError('Vui lòng chọn nhóm hàng.');
      return;
    }
    if (isCostEditable && (!Number.isFinite(parsedCost) || parsedCost < 0 || costPrice.trim() === '')) {
      setError('Vui lòng nhập giá nhập hợp lệ (>= 0).');
      return;
    }
    if (!Number.isFinite(parsedSale) || parsedSale <= 0) {
      setError('Vui lòng nhập giá bán ra lớn hơn 0.');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError('Số lượng tồn kho phải là số nguyên không âm.');
      return;
    }
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
      setError('Ngưỡng cảnh báo tồn kho không hợp lệ.');
      return;
    }
    if (!Number.isInteger(parsedWarranty) || parsedWarranty < 0) {
      setError('Thời gian bảo hành không hợp lệ.');
      return;
    }

    onSave(
      {
        name: trimmedName,
        sku: trimmedSku,
        brand: brand.trim() || 'Khác',
        categoryId,
        imageUrl: imageUrl.trim(),
        stockQuantity: parsedStock,
        costPrice: Math.round(parsedCost),
        salePrice: Math.round(parsedSale),
        minStockThreshold: parsedThreshold,
        warrantyMonths: parsedWarranty,
        warrantyNote: warrantyNote.trim(),
      },
      editingProduct?.id,
      changeReason.trim() || undefined,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-xl my-8">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="product-form-title" className="text-base font-semibold text-slate-900">
            {editingProduct ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới vào kho'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu sản phẩm"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="block text-xs font-medium text-slate-700 mb-1">
                Tên sản phẩm *
              </label>
              <input
                id="prod-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Bếp từ đôi cảm ứng Bosch PPI82560MS"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <label htmlFor="prod-sku" className="block text-xs font-medium text-slate-700 mb-1">
                Mã SKU *
              </label>
              <input
                id="prod-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="VD: BT-BS-82560"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <label htmlFor="prod-brand" className="block text-xs font-medium text-slate-700 mb-1">
                Thương hiệu
              </label>
              <input
                id="prod-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="VD: Bosch, Sony, Panasonic..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <label htmlFor="prod-cat" className="block text-xs font-medium text-slate-700 mb-1">
                Loại hàng (Tab) *
              </label>
              <select
                id="prod-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-warranty" className="block text-xs font-medium text-slate-700 mb-1">
                Bảo hành (tháng) *
              </label>
              <input
                id="prod-warranty"
                type="number"
                min={0}
                value={warrantyMonths}
                onChange={(e) => setWarrantyMonths(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="prod-cost" className="block text-xs font-medium text-slate-700">
                  Giá nhập / Giá vốn (VNĐ) *
                </label>
                {!isCostEditable && (
                  <button
                    type="button"
                    onClick={onRequestPinUnlock}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    Mở PIN
                  </button>
                )}
              </div>
              {isCostEditable ? (
                <input
                  id="prod-cost"
                  type="number"
                  min={0}
                  step={10000}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="VD: 8500000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              ) : (
                <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-400 select-none">
                  ******
                </div>
              )}
            </div>

            <div>
              <label htmlFor="prod-sale" className="block text-xs font-medium text-slate-700 mb-1">
                Giá bán ra (VNĐ) *
              </label>
              <input
                id="prod-sale"
                type="number"
                min={0}
                step={10000}
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="VD: 10990000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <label htmlFor="prod-stock" className="block text-xs font-medium text-slate-700 mb-1">
                Số lượng tồn hiện tại *
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div>
              <label htmlFor="prod-threshold" className="block text-xs font-medium text-slate-700 mb-1">
                Ngưỡng cảnh báo sắp hết *
              </label>
              <input
                id="prod-threshold"
                type="number"
                min={0}
                value={minStockThreshold}
                onChange={(e) => setMinStockThreshold(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prod-warranty-note" className="block text-xs font-medium text-slate-700 mb-1">
                Ghi chú bảo hành
              </label>
              <input
                id="prod-warranty-note"
                type="text"
                value={warrantyNote}
                onChange={(e) => setWarrantyNote(e.target.value)}
                placeholder="VD: Bảo hành điện tử chính hãng tại nhà"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <span className="block text-xs font-medium text-slate-700">Hình ảnh minh họa sản phẩm</span>
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-32 h-24 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                  <ProductImage src={imageUrl} alt={name || 'Ảnh xem trước'} className="w-full h-full" />
                </div>
                <div className="flex-1 w-full space-y-2">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>Tải ảnh từ máy / Chụp ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    aria-label="Hoặc nhập đường dẫn hình ảnh"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Hoặc dán đường dẫn ảnh cục bộ..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {editingProduct && (
              <div className="sm:col-span-2">
                <label htmlFor="prod-change-reason" className="block text-xs font-medium text-slate-700 mb-1">
                  Lý do chỉnh sửa (tùy chọn — lưu vào lịch sử thay đổi)
                </label>
                <input
                  id="prod-change-reason"
                  type="text"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="VD: Cập nhật giá bán mùa mới, sửa tên model..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              {editingProduct ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
