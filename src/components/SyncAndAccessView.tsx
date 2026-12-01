import React, {useState} from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  FolderSync,
  HardDrive,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Unlink,
  Upload,
  User,
} from 'lucide-react';
import type {StoreSettings, SyncStatusInfo, UserRole} from '../types/inventory';
import {formatDateTime} from '../utils/formatters';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {PWAInstallButton} from './PWAInstallButton';

interface SyncAndAccessViewProps {
  role: UserRole;
  isPinUnlocked: boolean;
  revision: number;
  settings: StoreSettings;
  syncStatus: SyncStatusInfo;
  onSwitchRole: (role: UserRole) => void;
  onRequestPinUnlock: () => void;
  onLockPin: () => void;
  onChangePin: (currentPin: string, newPin: string) => {ok: boolean; message: string};
  onUpdateSettings: (patch: Partial<Pick<StoreSettings, 'storeName' | 'storeAddress' | 'storePhone'>>) => void;
  onCreateLinkedFile: () => Promise<void>;
  onOpenLinkedFile: () => Promise<void>;
  onSyncFromLinkedFile: () => Promise<void>;
  onPushToLinkedFile: () => Promise<void>;
  onUnlinkFile: () => Promise<void>;
  onExportJsonBackup: () => void;
  onImportJsonBackup: (file: File) => Promise<void>;
  onResetDemoData: () => void;
}

export const SyncAndAccessView: React.FC<SyncAndAccessViewProps> = ({
  role,
  isPinUnlocked,
  revision,
  settings,
  syncStatus,
  onSwitchRole,
  onRequestPinUnlock,
  onLockPin,
  onChangePin,
  onUpdateSettings,
  onCreateLinkedFile,
  onOpenLinkedFile,
  onSyncFromLinkedFile,
  onPushToLinkedFile,
  onUnlinkFile,
  onExportJsonBackup,
  onImportJsonBackup,
  onResetDemoData,
}) => {
  const isOnline = useOnlineStatus();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinFeedback, setPinFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  const [storeName, setStoreName] = useState(settings.storeName);
  const [storeAddress, setStoreAddress] = useState(settings.storeAddress);
  const [storePhone, setStorePhone] = useState(settings.storePhone);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const runSyncAction = async (fn: () => Promise<void>, okText: string) => {
    setSyncBusy(true);
    setSyncMessage('');
    try {
      await fn();
      setSyncMessage(okText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Thao tác đồng bộ thất bại.';
      if (!msg.toLowerCase().includes('abort')) {
        setSyncMessage(msg);
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onChangePin(currentPin, newPin);
    setPinFeedback({type: res.ok ? 'ok' : 'err', text: res.message});
    if (res.ok) {
      setCurrentPin('');
      setNewPin('');
    }
  };

  const handleStoreInfoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      storeName: storeName.trim() || settings.storeName,
      storeAddress: storeAddress.trim(),
      storePhone: storePhone.trim(),
    });
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2500);
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await runSyncAction(
      () => onImportJsonBackup(file),
      `Đã đọc và hợp nhất thành công dữ liệu từ tệp "${file.name}".`,
    );
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Local-First File Storage & Cloud Folder Sync (7 cols) */}
      <div className="lg:col-span-7 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Kiến trúc tệp dữ liệu cục bộ & Đồng bộ Cloud
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Gắn ứng dụng với 1 tệp <span className="font-mono">.json</span> riêng trên máy tính (đặt trong Google Drive / OneDrive / Dropbox) để đồng bộ đa thiết bị và chạy 100% offline.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 whitespace-nowrap shrink-0">
              Rev #{revision}
            </span>
          </div>

          {/* Real Storage & Connectivity Summary */}
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <dt className="text-slate-500">Trạng thái mạng</dt>
              <dd className={`mt-1 font-semibold ${isOnline ? 'text-emerald-700' : 'text-amber-700'}`}>
                {isOnline ? 'Trực tuyến (Online)' : 'Ngoại tuyến (Offline)'}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <dt className="text-slate-500">Tệp dữ liệu gắn kết</dt>
              <dd className="mt-1 font-mono font-semibold text-slate-900 truncate">
                {syncStatus.linkedFileName ?? 'Chưa gắn tệp máy tính'}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <dt className="text-slate-500">Lưu cục bộ (IndexedDB)</dt>
              <dd className="mt-1 font-mono text-slate-800">
                {syncStatus.lastSavedLocalAt ? formatDateTime(syncStatus.lastSavedLocalAt) : 'Sẵn sàng'}
              </dd>
            </div>
          </dl>

          {syncStatus.syncError && (
            <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              {syncStatus.syncError}
            </div>
          )}

          {syncMessage && (
            <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
              <span>{syncMessage}</span>
            </div>
          )}

          {/* Desktop File System Access API Actions */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-blue-700" />
              Gắn trực tiếp tệp dữ liệu trên máy tính (Chrome / Edge Desktop)
            </h3>

            {syncStatus.fileSystemSupported ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() =>
                    runSyncAction(
                      onCreateLinkedFile,
                      'Đã tạo và liên kết tệp dữ liệu mới. Mọi thay đổi sẽ tự động ghi vào tệp này.',
                    )
                  }
                  className="min-h-[44px] px-4 rounded-lg bg-slate-900 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileJson className="w-4 h-4 shrink-0" />
                  Tạo & Gắn tệp mới (.json)
                </button>

                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() =>
                    runSyncAction(
                      onOpenLinkedFile,
                      'Đã gắn tệp dữ liệu có sẵn và hợp nhất toàn bộ đơn hàng, phiếu nhập mới nhất.',
                    )
                  }
                  className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FolderSync className="w-4 h-4 text-blue-700 shrink-0" />
                  Mở & Liên kết tệp có sẵn
                </button>

                {syncStatus.linkedFileName && (
                  <>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() =>
                        runSyncAction(
                          onSyncFromLinkedFile,
                          'Đã đọc và hợp nhất dữ liệu mới nhất từ tệp liên kết.',
                        )
                      }
                      className="min-h-[44px] px-4 rounded-lg border border-blue-200 bg-blue-50 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 shrink-0 ${syncBusy ? 'animate-spin' : ''}`} />
                      Đọc & Hợp nhất từ tệp
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() =>
                          runSyncAction(onPushToLinkedFile, 'Đã ghi đồng bộ bản mới nhất ra tệp trên máy.')
                        }
                        className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Ghi ra tệp ngay
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncAction(onUnlinkFile, 'Đã hủy liên kết tệp trên đĩa.')}
                        aria-label="Hủy liên kết tệp dữ liệu"
                        className="min-h-[44px] px-3 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                      >
                        <Unlink className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                Trình duyệt di động / Safari không mở khóa File System Access API trực tiếp. Hãy sử dụng cơ chế <strong>Tải & Hợp nhất tệp JSON</strong> bên dưới để đồng bộ qua Google Drive, iCloud hoặc Zalo/OneDrive.
              </p>
            )}
          </div>

          {/* Universal JSON Backup & Merge (Works on Mobile & All Browsers) */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Đồng bộ thủ công / Di động (Xuất & Hợp nhất tệp JSON)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportJsonBackup}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-600 shrink-0" />
                Tải tệp dữ liệu (.json)
              </button>

              <label className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Nhập & Hợp nhất tệp (.json)</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleJsonUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Cloud Folder Sync Architecture Guide */}
          <div className="pt-4 border-t border-slate-200 space-y-2 text-xs text-slate-600 leading-relaxed">
            <h3 className="font-semibold text-slate-900">Quy trình đồng bộ đa thiết bị qua thư mục chia sẻ</h3>
            <ol className="list-decimal list-inside space-y-1">
              <li>
                Trên máy tính cửa hàng, nhấn <strong>Tạo &amp; Gắn tệp mới</strong> và lưu <span className="font-mono text-slate-800">khoviet-data.json</span> vào thư mục đồng bộ <strong>Google Drive / OneDrive / Dropbox</strong>.
              </li>
              <li>
                Mỗi khi bán hàng hoặc nhập kho, ứng dụng lưu tức thì vào <strong>IndexedDB</strong> (hoạt động bình thường khi mất mạng) và tự động cập nhật ra tệp <span className="font-mono text-slate-800">.json</span>.
              </li>
              <li>
                Trên điện thoại hoặc máy tính thứ 2, mở tệp từ thư mục Cloud để <strong>Hợp nhất (Merge)</strong>: đơn hàng &amp; phiếu nhập gộp theo mã duy nhất không mất dữ liệu offline; sản phẩm lấy bản cập nhật mới nhất.
              </li>
            </ol>
          </div>
        </section>

        {/* PWA Installation & Store Profile */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Cài đặt ứng dụng (PWA) & Thông tin cửa hàng</h2>
              <p className="text-xs text-slate-500">Chạy toàn màn hình trên điện thoại & máy tính, hỗ trợ bán hàng khi mất mạng.</p>
            </div>
            <PWAInstallButton alwaysShowGuide />
          </div>

          {role === 'admin' && (
            <form onSubmit={handleStoreInfoSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="store-name" className="block text-xs font-medium text-slate-600 mb-1">
                    Tên cửa hàng
                  </label>
                  <input
                    id="store-name"
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="store-phone" className="block text-xs font-medium text-slate-600 mb-1">
                    Hotline bảo hành
                  </label>
                  <input
                    id="store-phone"
                    type="text"
                    value={storePhone}
                    onChange={(e) => setStorePhone(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="store-address" className="block text-xs font-medium text-slate-600 mb-1">
                    Địa chỉ in trên hóa đơn
                  </label>
                  <input
                    id="store-address"
                    type="text"
                    value={storeAddress}
                    onChange={(e) => setStoreAddress(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                {settingsSaved ? (
                  <span className="text-xs font-medium text-emerald-700">Đã lưu thông tin cửa hàng.</span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
                >
                  Lưu thông tin
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Right Column: Role-Based Access Control & Admin PIN (5 cols) */}
      <div className="lg:col-span-5 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Phân quyền Chủ cửa hàng & Nhân viên</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kiểm soát chặt chẽ quyền xem giá nhập, lợi nhuận và chỉnh sửa kho hàng.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSwitchRole('admin')}
              className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                role === 'admin'
                  ? 'border-blue-700 bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className={`w-5 h-5 mb-2 ${role === 'admin' ? 'text-blue-700' : 'text-slate-400'}`} />
              <p className="text-sm font-semibold text-slate-900">Chủ cửa hàng</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Toàn quyền kho, nhập hàng & PIN</p>
            </button>

            <button
              type="button"
              onClick={() => onSwitchRole('staff')}
              className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                role === 'staff'
                  ? 'border-blue-700 bg-blue-50/60'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <User className={`w-5 h-5 mb-2 ${role === 'staff' ? 'text-blue-700' : 'text-slate-400'}`} />
              <p className="text-sm font-semibold text-slate-900">Nhân viên</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Bán hàng POS, ẩn giá nhập</p>
            </button>
          </div>

          {/* Permission Matrix */}
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-3 font-medium">Chức năng</th>
                  <th className="py-2 px-2 text-center font-medium">Chủ CH</th>
                  <th className="py-2 px-2 text-center font-medium">Nhân viên</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2 px-3">Bán hàng POS & Tìm bằng ảnh</td>
                  <td className="py-2 px-2 text-center font-medium text-emerald-700">Có</td>
                  <td className="py-2 px-2 text-center font-medium text-emerald-700">Có</td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Xem giá nhập & Lợi nhuận gộp</td>
                  <td className="py-2 px-2 text-center font-medium text-blue-700">Cần PIN</td>
                  <td className="py-2 px-2 text-center font-mono text-slate-400">Ẩn ******</td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Nhập hàng & Giá vốn bình quân</td>
                  <td className="py-2 px-2 text-center font-medium text-emerald-700">Có</td>
                  <td className="py-2 px-2 text-center text-slate-400">Không</td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Thêm / Sửa / Xóa sản phẩm</td>
                  <td className="py-2 px-2 text-center font-medium text-emerald-700">Có</td>
                  <td className="py-2 px-2 text-center text-slate-400">Không</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* PIN Lock & Change PIN */}
          {role === 'admin' && (
            <div className="pt-3 border-t border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">Trạng thái bảo mật giá nhập</span>
                <button
                  type="button"
                  onClick={isPinUnlocked ? onLockPin : onRequestPinUnlock}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                    isPinUnlocked
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {isPinUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {isPinUnlocked ? 'Đang mở — Khóa ngay' : 'Đang ẩn — Mở PIN'}
                </button>
              </div>

              <form onSubmit={handlePinSubmit} className="space-y-2.5 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  Đổi mã PIN Chủ cửa hàng
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label="Mã PIN hiện tại"
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN hiện tại"
                    className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label="Mã PIN mới (4 đến 6 số)"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN mới (4-6 số)"
                    className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                {pinFeedback && (
                  <p className={`text-xs font-medium ${pinFeedback.type === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {pinFeedback.text}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Cập nhật mã PIN
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">Khôi phục dữ liệu mẫu ban đầu</span>
                {confirmReset ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoData();
                        setConfirmReset(false);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-red-700 text-xs font-medium text-white cursor-pointer"
                    >
                      Xác nhận đặt lại
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="text-xs font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                  >
                    Đặt lại dữ liệu mẫu
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
