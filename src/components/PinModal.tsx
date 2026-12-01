import React, {useEffect, useRef, useState} from 'react';
import {Delete, Lock, X} from 'lucide-react';
import {DEFAULT_ADMIN_PIN} from '../data/seedData';

interface PinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerify: (pin: string) => boolean;
}

export const PinModal: React.FC<PinModalProps> = ({isOpen, onClose, onVerify}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError('');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const submitPin = (candidate: string) => {
    if (candidate.length < 4) {
      setError('Vui lòng nhập đủ 4 chữ số mã PIN');
      return;
    }
    const ok = onVerify(candidate);
    if (ok) {
      onClose();
    } else {
      setError('Mã PIN không chính xác. Vui lòng thử lại.');
      setPin('');
    }
  };

  const handleDigit = (digit: string) => {
    if (pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    setError('');
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPin(pin);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 id="pin-modal-title" className="text-base font-semibold text-slate-900">
                Xác thực mã PIN Chủ cửa hàng
              </h2>
              <p className="text-xs text-slate-500">Mở hiển thị Giá nhập & Lợi nhuận gộp</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ mã PIN"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-pin-input" className="block text-xs font-medium text-slate-600 mb-1.5">
              Nhập mã PIN (4–6 số)
            </label>
            <input
              ref={inputRef}
              id="admin-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, ''));
                setError('');
              }}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-center font-mono text-xl tracking-[0.5em] text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          {/* Touch-friendly numeric keypad for mobile/tablet */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleDigit(d)}
                className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 text-base font-mono font-medium text-slate-900 hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError('');
              }}
              className="min-h-[44px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Xóa hết
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="min-h-[44px] rounded-lg border border-slate-200 bg-slate-50 text-base font-mono font-medium text-slate-900 hover:bg-slate-100 active:bg-slate-200 cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Xóa một số"
              className="min-h-[44px] rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-500 text-center">
            Mã PIN mặc định ban đầu: <span className="font-mono font-semibold text-slate-700">{DEFAULT_ADMIN_PIN}</span> (có thể đổi trong mục Đồng bộ & Phân quyền).
          </p>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-lg bg-slate-900 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Mở khóa
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
