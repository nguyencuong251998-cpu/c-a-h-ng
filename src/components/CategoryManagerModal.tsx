import React, {useMemo, useState} from 'react';
import {ArrowDown, ArrowUp, Check, Edit3, Plus, Trash2, X} from 'lucide-react';
import type {Category, Product} from '../types/inventory';
import {getActiveCategories} from '../utils/inventoryLogic';

interface CategoryManagerModalProps {
  isOpen: boolean;
  categories: Category[];
  products: Product[];
  onClose: () => void;
  onAddCategory: (name: string) => {error?: string};
  onRenameCategory: (categoryId: string, newName: string) => {error?: string};
  onReorderCategory: (categoryId: string, direction: 'up' | 'down') => void;
  onDeleteCategory: (categoryId: string, reassignToCategoryId?: string) => {error?: string};
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  categories,
  products,
  onClose,
  onAddCategory,
  onRenameCategory,
  onReorderCategory,
  onDeleteCategory,
}) => {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const [error, setError] = useState('');

  const activeCategories = useMemo(() => getActiveCategories(categories), [categories]);

  const productCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      if (p.deleted) continue;
      map.set(p.categoryId, (map.get(p.categoryId) ?? 0) + 1);
    }
    return map;
  }, [products]);

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = onAddCategory(newName);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNewName('');
  };

  const startRename = (cat: Category) => {
    setError('');
    setDeletingId(null);
    setEditingId(cat.id);
    setEditingName(cat.name);
  };

  const commitRename = (categoryId: string) => {
    setError('');
    const res = onRenameCategory(categoryId, editingName);
    if (res.error) {
      setError(res.error);
      return;
    }
    setEditingId(null);
    setEditingName('');
  };

  const startDelete = (cat: Category) => {
    setError('');
    setEditingId(null);
    setDeletingId(cat.id);
    const fallback = activeCategories.find((c) => c.id !== cat.id);
    setReassignTargetId(fallback?.id ?? '');
  };

  const confirmDelete = (categoryId: string) => {
    setError('');
    const count = productCountByCat.get(categoryId) ?? 0;
    const res = onDeleteCategory(categoryId, count > 0 ? reassignTargetId : undefined);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDeletingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-manager-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 shadow-xl my-8 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="category-manager-title" className="text-base font-semibold text-slate-900">
              Quản lý tab phân loại hàng
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Thêm mới, đổi tên, sắp xếp thứ tự hoặc xóa phân loại. Mọi thay đổi đều lưu lịch sử.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng quản lý phân loại hàng"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Add new category form */}
          <form onSubmit={handleAdd} className="flex gap-2">
            <input
              type="text"
              aria-label="Tên tab phân loại mới"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nhập tên phân loại mới (VD: Quạt & Máy lọc khí)..."
              className="flex-1 min-h-[42px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Thêm tab
            </button>
          </form>

          {/* Existing categories list */}
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {activeCategories.map((cat, idx) => {
              const count = productCountByCat.get(cat.id) ?? 0;
              const isEditing = editingId === cat.id;
              const isDeleting = deletingId === cat.id;
              const otherCategories = activeCategories.filter((c) => c.id !== cat.id);

              return (
                <div key={cat.id} className="p-3 bg-white space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="font-mono tabular-nums text-xs text-slate-400 w-5 text-center shrink-0">
                        {idx + 1}
                      </span>

                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            aria-label={`Đổi tên phân loại ${cat.name}`}
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitRename(cat.id);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 min-h-[36px] rounded-md border border-blue-600 px-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(cat.id)}
                            aria-label={`Lưu tên mới cho ${cat.name}`}
                            className="min-h-[36px] px-2.5 rounded-md bg-blue-700 text-xs font-medium text-white hover:bg-blue-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[36px] px-2 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{cat.name}</p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono tabular-nums">{count}</span> sản phẩm
                          </p>
                        </div>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderCategory(cat.id, 'up')}
                          aria-label={`Đưa phân loại ${cat.name} lên trên`}
                          title="Lên trên"
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeCategories.length - 1}
                          onClick={() => onReorderCategory(cat.id, 'down')}
                          aria-label={`Đưa phân loại ${cat.name} xuống dưới`}
                          title="Xuống dưới"
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startRename(cat)}
                          aria-label={`Đổi tên phân loại ${cat.name}`}
                          title="Đổi tên"
                          className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Đổi tên</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeCategories.length <= 1}
                          onClick={() => startDelete(cat)}
                          aria-label={`Xóa phân loại ${cat.name}`}
                          title={activeCategories.length <= 1 ? 'Cần giữ tối thiểu 1 phân loại' : 'Xóa phân loại'}
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isDeleting && (
                    <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 space-y-2.5">
                      <p className="text-xs font-medium text-red-900">
                        {count > 0
                          ? `Phân loại "${cat.name}" đang có ${count} sản phẩm. Chọn phân loại thay thế trước khi xóa:`
                          : `Xác nhận xóa tab phân loại "${cat.name}"?`}
                      </p>

                      {count > 0 && (
                        <select
                          aria-label={`Chọn phân loại chuyển sản phẩm từ ${cat.name}`}
                          value={reassignTargetId}
                          onChange={(e) => setReassignTargetId(e.target.value)}
                          className="w-full min-h-[38px] rounded-md border border-red-300 bg-white px-2.5 text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                        >
                          {otherCategories.map((other) => (
                            <option key={other.id} value={other.id}>
                              Chuyển sang: {other.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDeletingId(null)}
                          className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => confirmDelete(cat.id)}
                          className="px-3 py-1.5 rounded-md bg-red-700 text-xs font-medium text-white hover:bg-red-800 cursor-pointer"
                        >
                          Xác nhận xóa tab
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Hoàn tất
          </button>
        </div>
      </div>
    </div>
  );
};
