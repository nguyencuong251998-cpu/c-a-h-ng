import React, {useEffect, useRef, useState} from 'react';
import {Camera, ImagePlus, Loader2, Search, ShoppingCart, Sparkles, X} from 'lucide-react';
import type {Category, Product, VisualMatchResult} from '../types/inventory';
import {formatVnd} from '../utils/formatters';
import {fileToDataUrl, imageUrlToBase64, matchProductImagesOffline} from '../utils/visualMatcher';
import {ProductImage} from './ProductImage';

interface VisualSearchModalProps {
  isOpen: boolean;
  products: Product[];
  categories: Category[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onQuickAddToCart: (product: Product) => void;
}

export const VisualSearchModal: React.FC<VisualSearchModalProps> = ({
  isOpen,
  products,
  categories,
  onClose,
  onSelectProduct,
  onQuickAddToCart,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [queryBase64, setQueryBase64] = useState<{base64: string; mimeType: string} | null>(null);
  const [results, setResults] = useState<VisualMatchResult[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [isMatching, setIsMatching] = useState(false);
  const [isAiMatching, setIsAiMatching] = useState(false);
  const [error, setError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setError('');
    }
    return () => stopCamera();
  }, [isOpen]);

  if (!isOpen) return null;

  const activeProducts = products.filter((p) => !p.deleted);
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const productById = new Map(activeProducts.map((p) => [p.id, p]));

  const runOfflineMatching = async (imgSrc: string, b64?: {base64: string; mimeType: string}) => {
    setPreviewUrl(imgSrc);
    setError('');
    setAiSummary('');
    setIsMatching(true);
    try {
      const matches = await matchProductImagesOffline(imgSrc, activeProducts);
      setResults(matches.slice(0, 5));
      if (b64) {
        setQueryBase64(b64);
      } else {
        const converted = await imageUrlToBase64(imgSrc);
        setQueryBase64(converted);
      }
    } catch {
      setError('Không thể phân tích hình ảnh này. Vui lòng thử ảnh khác.');
    } finally {
      setIsMatching(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    try {
      const {dataUrl, base64, mimeType} = await fileToDataUrl(file);
      await runOfflineMatching(dataUrl, {base64, mimeType});
    } catch {
      setError('Lỗi khi đọc tệp ảnh tải lên.');
    }
  };

  const handleStartCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Thiết bị không hỗ trợ mở camera trực tiếp. Hãy dùng nút Tải ảnh / Chụp từ thiết bị.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setError('Không thể mở camera (chưa cấp quyền hoặc không có camera). Bạn vẫn có thể tải ảnh lên để đối chiếu.');
    }
  };

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    await runOfflineMatching(dataUrl, {
      base64: dataUrl.split(',')[1] ?? '',
      mimeType: 'image/jpeg',
    });
  };

  const handleAiEnhancedMatch = async () => {
    if (!queryBase64) return;
    if (!navigator.onLine) {
      setError('Thiết bị đang ngoại tuyến. Kết quả hiện tại đang sử dụng bộ đối chiếu ảnh offline.');
      return;
    }
    setIsAiMatching(true);
    setError('');
    try {
      const res = await fetch('/api/visual-search', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          imageBase64: queryBase64.base64,
          mimeType: queryBase64.mimeType,
          catalog: activeProducts.map((p) => ({
            id: p.id,
            sku: p.sku,
            name: p.name,
            brand: p.brand,
            categoryName: categoryNameById.get(p.categoryId) ?? 'Gia dụng',
          })),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        detectedSummary?: string;
        matches?: Array<{productId: string; score: number; reason: string}>;
      };
      if (!res.ok) {
        setError(data.error || 'Dịch vụ đối chiếu AI tạm không khả dụng.');
        return;
      }
      if (data.detectedSummary) {
        setAiSummary(data.detectedSummary);
      }
      if (Array.isArray(data.matches) && data.matches.length > 0) {
        setResults(
          data.matches.map((m) => ({
            productId: m.productId,
            score: m.score,
            reason: m.reason,
            source: 'gemini-ai',
          })),
        );
      }
    } catch {
      setError('Không kết nối được máy chủ nhận diện AI. Kết quả offline bên dưới vẫn đang hoạt động.');
    } finally {
      setIsAiMatching(false);
    }
  };

  const sampleProducts = activeProducts.slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-search-title"
    >
      <div className="w-full max-w-3xl rounded-xl bg-white border border-slate-200 shadow-xl my-6 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="visual-search-title" className="text-base font-semibold text-slate-900">
              Tìm sản phẩm bằng hình ảnh
            </h2>
            <p className="text-xs text-slate-500">
              Chụp ảnh trực tiếp hoặc tải ảnh lên để đối chiếu với ảnh minh họa trong kho (chạy ngay cả khi offline)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Đóng tìm kiếm bằng ảnh"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 max-h-[78vh] overflow-y-auto">
          {/* Left: Capture / Upload Controls */}
          <div className="md:col-span-5 space-y-4">
            <div className="aspect-4/3 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center relative">
              {cameraActive ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Ảnh sản phẩm cần đối chiếu"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-slate-500">
                  <Camera className="w-8 h-8 mx-auto mb-2 text-slate-400" strokeWidth={1.5} />
                  <p className="text-xs font-medium text-slate-600">Chưa có ảnh đối chiếu</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Tải ảnh từ máy, mở camera hoặc chọn ảnh mẫu thử bên dưới
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer px-3 whitespace-nowrap">
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span>Tải / Chụp ảnh</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {cameraActive ? (
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 px-3 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  Chụp ngay
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 px-3 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  Mở Camera
                </button>
              )}
            </div>

            {previewUrl && (
              <button
                type="button"
                onClick={handleAiEnhancedMatch}
                disabled={isAiMatching}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-medium hover:bg-blue-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isAiMatching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>Đối chiếu nâng cao bằng AI (Online)</span>
              </button>
            )}

            {/* Quick sample photos for immediate testing */}
            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-600 mb-2">Thử nhanh với ảnh mẫu:</p>
              <div className="grid grid-cols-3 gap-2">
                {sampleProducts.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => runOfflineMatching(sample.imageUrl)}
                    className="group text-left rounded-lg border border-slate-200 overflow-hidden hover:border-blue-600 transition-colors cursor-pointer"
                    title={`Đối chiếu thử với ảnh ${sample.name}`}
                  >
                    <div className="aspect-4/3 overflow-hidden">
                      <ProductImage src={sample.imageUrl} alt={sample.name} className="w-full h-full" />
                    </div>
                    <div className="px-1.5 py-1 text-[10px] font-medium text-slate-700 truncate bg-white">
                      {sample.brand}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Match Results */}
          <div className="md:col-span-7 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Kết quả đối chiếu kho hàng
              </h3>
              {results.length > 0 && (
                <span className="text-xs text-slate-500">
                  {results[0].source === 'gemini-ai' ? 'Nguồn: AI Vision' : 'Nguồn: Đối chiếu Offline'}
                </span>
              )}
            </div>

            {error && (
              <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {error}
              </div>
            )}

            {aiSummary && (
              <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-slate-800">
                <strong className="font-semibold text-blue-900">Nhận diện AI: </strong>
                {aiSummary}
              </div>
            )}

            {isMatching ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-700 mb-2" />
                <p className="text-sm">Đang đối chiếu đặc trưng hình ảnh với kho...</p>
              </div>
            ) : results.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-slate-500">
                <Search className="w-7 h-7 text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-700">Sẵn sàng đối chiếu sản phẩm</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Chọn ảnh chụp sản phẩm thực tế hoặc bấm vào ảnh mẫu bên trái để tìm nhanh mã hàng và giá bán.
                </p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200">
                {results.map((match) => {
                  const prod = productById.get(match.productId);
                  if (!prod) return null;
                  return (
                    <li key={match.productId} className="py-3 flex items-center gap-3.5">
                      <div className="w-20 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                        <ProductImage src={prod.imageUrl} alt={prod.name} className="w-full h-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-medium text-slate-700">{prod.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-semibold text-blue-700">
                            Khớp {match.score}%
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Tồn: {prod.stockQuantity}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                          {prod.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{match.reason}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                            {formatVnd(prod.salePrice)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectProduct(prod);
                                onClose();
                              }}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Xem trong kho
                            </button>
                            <button
                              type="button"
                              disabled={prod.stockQuantity <= 0}
                              onClick={() => {
                                onQuickAddToCart(prod);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-700 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              Bán ngay
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
