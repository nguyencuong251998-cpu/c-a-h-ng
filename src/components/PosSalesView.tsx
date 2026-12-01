import React, {useMemo, useState} from 'react';
import {
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {Category, PaymentMethod, Product, SalesOrder} from '../types/inventory';
import {formatDateTime, formatVnd, getPaymentMethodLabel} from '../utils/formatters';
import {filterProducts, getActiveCategories} from '../utils/inventoryLogic';
import {ProductImage} from './ProductImage';

export interface CartItem {
  productId: string;
  quantity: number;
}

interface PosSalesViewProps {
  categories: Category[];
  products: Product[];
  storeName: string;
  storeAddress: string;
  storePhone: string;
  cart: CartItem[];
  onAddToCart: (product: Product) => void;
  onUpdateCartQty: (productId: string, quantity: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  onOpenVisualSearch: () => void;
  onCheckout: (params: {
    customerName: string;
    customerPhone: string;
    paymentMethod: PaymentMethod;
    discount: number;
    note: string;
  }) => {order?: SalesOrder; error?: string};
}

export const PosSalesView: React.FC<PosSalesViewProps> = ({
  categories,
  products,
  storeName,
  storeAddress,
  storePhone,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  onOpenVisualSearch,
  onCheckout,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer');
  const [discountInput, setDiscountInput] = useState('0');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [completedOrder, setCompletedOrder] = useState<SalesOrder | null>(null);

  const activeCategories = useMemo(() => getActiveCategories(categories), [categories]);
  const effectiveCategoryId =
    selectedCategoryId === 'all' || activeCategories.some((c) => c.id === selectedCategoryId)
      ? selectedCategoryId
      : 'all';

  const activeProducts = useMemo(() => products.filter((p) => !p.deleted), [products]);
  const productById = useMemo(() => new Map(activeProducts.map((p) => [p.id, p])), [activeProducts]);

  const filteredProducts = useMemo(
    () =>
      filterProducts(activeProducts, {
        categoryId: effectiveCategoryId,
        searchQuery,
      }),
    [activeProducts, effectiveCategoryId, searchQuery],
  );

  const cartDetails = useMemo(() => {
    return cart
      .map((item) => {
        const product = productById.get(item.productId);
        if (!product) return null;
        return {
          product,
          quantity: item.quantity,
          subtotal: product.salePrice * item.quantity,
        };
      })
      .filter((x): x is {product: Product; quantity: number; subtotal: number} => x !== null);
  }, [cart, productById]);

  const subtotal = useMemo(
    () => cartDetails.reduce((s, item) => s + item.subtotal, 0),
    [cartDetails],
  );

  const discount = Math.max(0, Math.min(subtotal, Math.round(Number(discountInput) || 0)));
  const finalTotal = Math.max(0, subtotal - discount);

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (cartDetails.length === 0) {
      setError('Vui lòng chọn ít nhất 1 sản phẩm vào đơn hàng.');
      return;
    }

    const result = onCheckout({
      customerName,
      customerPhone,
      paymentMethod,
      discount,
      note,
    });

    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.order) {
      setCompletedOrder(result.order);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountInput('0');
      setNote('');
    }
  };

  if (completedOrder) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Đã tạo đơn bán hàng thành công</h2>
              <p className="text-xs text-slate-500">
                Mã đơn: <span className="font-mono font-semibold text-slate-800">{completedOrder.code}</span> ·{' '}
                {formatDateTime(completedOrder.date)}
              </p>
            </div>
          </div>
        </div>

        {/* Printable Receipt Summary */}
        <div className="space-y-4 text-sm">
          <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-xs text-slate-600">
            <div>
              <p className="font-semibold text-slate-900">{storeName}</p>
              <p>{storeAddress}</p>
              <p>Hotline: {storePhone}</p>
            </div>
            <div className="sm:text-right">
              <p>
                Khách hàng: <strong className="text-slate-900">{completedOrder.customerName}</strong>
              </p>
              {completedOrder.customerPhone && <p>SĐT: {completedOrder.customerPhone}</p>}
              <p>Thanh toán: {getPaymentMethodLabel(completedOrder.paymentMethod)}</p>
            </div>
          </div>

          <div className="border-t border-b border-slate-200 divide-y divide-slate-100">
            {completedOrder.items.map((item) => (
              <div key={item.productId} className="py-2.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{item.productName}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono">{item.sku}</span> · SL {item.quantity} ×{' '}
                    <span className="font-mono tabular-nums">{formatVnd(item.unitPrice)}</span> · BH đến{' '}
                    <span className="font-mono">{item.warrantyUntil}</span>
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                  {formatVnd(item.subtotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Tạm tính</span>
              <span className="font-mono tabular-nums">{formatVnd(completedOrder.subtotalAmount)}</span>
            </div>
            {completedOrder.discount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Giảm giá</span>
                <span className="font-mono tabular-nums">-{formatVnd(completedOrder.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
              <span>Tổng thanh toán</span>
              <span className="font-mono tabular-nums text-blue-700">
                {formatVnd(completedOrder.totalAmount)}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In phiếu bảo hành / hóa đơn
          </button>
          <button
            type="button"
            onClick={() => setCompletedOrder(null)}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Tạo đơn hàng mới
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Product Picker (7 cols) */}
      <section className="lg:col-span-7 space-y-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Tìm sản phẩm để bán"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên sản phẩm hoặc mã SKU để thêm vào đơn..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>
          <button
            type="button"
            onClick={onOpenVisualSearch}
            aria-label="Tìm sản phẩm bằng chụp ảnh"
            className="min-h-[44px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-blue-700" />
            <span className="hidden sm:inline">Tìm ảnh</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              effectiveCategoryId === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Tất cả
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveCategoryId === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredProducts.map((product) => {
            const inCart = cart.find((c) => c.productId === product.id)?.quantity ?? 0;
            const outOfStock = product.stockQuantity <= 0;
            return (
              <div
                key={product.id}
                className="bg-white border border-slate-200 rounded-xl p-3 flex gap-3 items-center justify-between"
              >
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-100 shrink-0">
                  <ProductImage src={product.imageUrl} alt={product.name} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-mono text-slate-500 truncate">
                    {product.sku} · Tồn {product.stockQuantity}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                    {product.name}
                  </p>
                  <p className="mt-1 font-mono tabular-nums text-sm font-bold text-blue-700">
                    {formatVnd(product.salePrice)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={outOfStock || inCart >= product.stockQuantity}
                  onClick={() => onAddToCart(product)}
                  aria-label={`Thêm ${product.name} vào giỏ hàng`}
                  className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Right: Cart & Checkout Panel (5 cols) */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Đơn hàng hiện tại ({cartDetails.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          {cartDetails.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
            >
              Xóa giỏ
            </button>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        {cartDetails.length === 0 ? (
          <div className="py-8 text-center text-slate-500">
            <p className="text-sm font-medium text-slate-700">Chưa có sản phẩm trong đơn</p>
            <p className="text-xs mt-1">Bấm nút + trên sản phẩm bên trái để thêm vào giỏ.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 max-h-[280px] overflow-y-auto pr-1">
            {cartDetails.map(({product, quantity, subtotal: lineTotal}) => (
              <li key={product.id} className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 leading-snug">{product.name}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatVnd(product.salePrice)} · BH {product.warrantyMonths}T · Còn {product.stockQuantity}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveFromCart(product.id)}
                    aria-label={`Bỏ ${product.name} khỏi giỏ`}
                    className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      aria-label={`Giảm số lượng ${product.name}`}
                      onClick={() => onUpdateCartQty(product.id, quantity - 1)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={quantity >= product.stockQuantity}
                      aria-label={`Tăng số lượng ${product.name}`}
                      onClick={() => onUpdateCartQty(product.id, quantity + 1)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {formatVnd(lineTotal)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleSubmitOrder} className="pt-3 border-t border-slate-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pos-customer" className="block text-xs font-medium text-slate-600 mb-1">
                Tên khách hàng
              </label>
              <input
                id="pos-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Khách lẻ tại quầy"
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pos-phone" className="block text-xs font-medium text-slate-600 mb-1">
                SĐT bảo hành
              </label>
              <input
                id="pos-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="pos-payment" className="block text-xs font-medium text-slate-600 mb-1">
                Thanh toán
              </label>
              <select
                id="pos-payment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="transfer">Chuyển khoản</option>
                <option value="cash">Tiền mặt</option>
                <option value="card">Quẹt thẻ</option>
              </select>
            </div>
            <div>
              <label htmlFor="pos-discount" className="block text-xs font-medium text-slate-600 mb-1">
                Giảm giá (VNĐ)
              </label>
              <input
                id="pos-discount"
                type="number"
                min={0}
                step={50000}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pos-note" className="block text-xs font-medium text-slate-600 mb-1">
              Ghi chú giao lắp
            </label>
            <input
              id="pos-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Giao chiều nay, hỗ trợ lắp đặt..."
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Tạm tính</span>
              <span className="font-mono tabular-nums">{formatVnd(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Giảm giá</span>
                <span className="font-mono tabular-nums">-{formatVnd(discount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-1">
              <span className="font-semibold text-slate-900">Khách phải trả</span>
              <span className="text-xl font-bold font-mono tabular-nums text-blue-700">
                {formatVnd(finalTotal)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={cartDetails.length === 0}
            className="w-full min-h-[48px] rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Hoàn tất đơn hàng & Trừ tồn kho
          </button>
        </form>
      </section>
    </div>
  );
};
