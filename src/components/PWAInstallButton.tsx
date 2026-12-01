import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowGuide?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  alwaysShowGuide = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!alwaysShowGuide) return null;
    return (
      <span className="text-xs font-medium text-emerald-700">
        Đã cài đặt dưới dạng ứng dụng (PWA)
      </span>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        Cài ứng dụng PWA
      </button>
    );
  }

  if (isIOS || alwaysShowGuide) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-sm min-h-[44px]'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0 text-blue-700" />
          {isIOS ? 'Cài lên iPhone / iPad' : 'Hướng dẫn cài ứng dụng'}
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="w-full max-w-md rounded-xl bg-white p-6 border border-slate-200 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="pwa-guide-title" className="text-base font-semibold text-slate-900">
                  Cài đặt Điện Máy Kho Việt (PWA)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Đóng hướng dẫn cài đặt"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-slate-600 leading-relaxed">
                {isIOS ? (
                  <>
                    <p className="flex items-center gap-2">
                      <Share className="w-4 h-4 text-blue-700 shrink-0" />
                      <span>
                        1. Chạm biểu tượng <strong className="text-slate-900">Chia sẻ (Share)</strong> ở thanh công cụ Safari.
                      </span>
                    </p>
                    <p>
                      2. Cuộn xuống và chọn <strong className="text-slate-900">Thêm vào Màn hình chính (Add to Home Screen)</strong>.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      <strong className="text-slate-900">Trên máy tính (Chrome / Edge):</strong> Nhấn biểu tượng cài đặt ở góc phải thanh địa chỉ hoặc vào menu trình duyệt → <em>Cài đặt Điện Máy Kho Việt</em>.
                    </p>
                    <p>
                      <strong className="text-slate-900">Trên điện thoại (Android / iOS):</strong> Mở menu trình duyệt → <em>Thêm vào màn hình chính</em> để mở toàn màn hình và dùng offline.
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
