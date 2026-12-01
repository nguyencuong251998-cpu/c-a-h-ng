import React from 'react';
import {
  BarChart3,
  HardDrive,
  Lock,
  Package,
  PackagePlus,
  ShieldCheck,
  ShoppingCart,
  Unlock,
  User,
} from 'lucide-react';
import type {NavTab, SyncStatusInfo, UserRole} from '../types/inventory';
import {PWAInstallButton} from './PWAInstallButton';

interface LayoutShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  storeName: string;
  role: UserRole;
  isPinUnlocked: boolean;
  lowStockCount: number;
  cartCount: number;
  syncStatus: SyncStatusInfo;
  onSwitchRole: (role: UserRole) => void;
  onRequestPinUnlock: () => void;
  onLockPin: () => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.FC<{className?: string}>;
  adminNote?: boolean;
}> = [
  {id: 'inventory', label: 'Kho sản phẩm', mobileLabel: 'Kho', icon: Package},
  {id: 'pos', label: 'Bán hàng (POS)', mobileLabel: 'Bán hàng', icon: ShoppingCart},
  {id: 'imports', label: 'Nhập hàng & Lịch sử', mobileLabel: 'Nhập kho', icon: PackagePlus, adminNote: true},
  {id: 'reports', label: 'Báo cáo doanh thu', mobileLabel: 'Báo cáo', icon: BarChart3},
  {id: 'sync', label: 'Đồng bộ & Phân quyền', mobileLabel: 'Đồng bộ', icon: HardDrive},
];

const TAB_TITLES: Record<NavTab, {title: string; section: string}> = {
  inventory: {section: 'Quản lý kho', title: 'Danh mục sản phẩm'},
  pos: {section: 'Quầy thu ngân', title: 'Tạo đơn bán hàng'},
  imports: {section: 'Nhập kho & Giá vốn', title: 'Phiếu nhập hàng & Lịch sử'},
  reports: {section: 'Thống kê kinh doanh', title: 'Báo cáo doanh thu'},
  sync: {section: 'Hệ thống & Lưu trữ', title: 'Đồng bộ tệp dữ liệu & Phân quyền'},
};

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeTab,
  onSelectTab,
  storeName,
  role,
  isPinUnlocked,
  lowStockCount,
  cartCount,
  syncStatus,
  onSwitchRole,
  onRequestPinUnlock,
  onLockPin,
  headerAction,
  children,
}) => {
  const currentHeading = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden md:flex md:w-[248px] md:shrink-0 md:flex-col bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => onSelectTab('inventory')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img src="/icon.svg" alt="" className="w-7 h-7 rounded-md shrink-0" />
            <span className="text-base font-bold tracking-tight text-slate-900">{storeName}</span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      isActive ? 'text-amber-300' : 'text-amber-700'
                    }`}
                    title={`${lowStockCount} sản phẩm sắp hết hàng`}
                  >
                    {lowStockCount}
                  </span>
                )}
                {item.id === 'pos' && cartCount > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      isActive ? 'text-blue-300' : 'text-blue-700'
                    }`}
                  >
                    {cartCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom: Role & PIN Control + Sync File Status + PWA */}
        <div className="p-3 border-t border-slate-200 space-y-3 bg-slate-50/70">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Vai trò hiện tại</span>
              <span className="font-medium text-slate-800">
                {role === 'admin' ? 'Chủ cửa hàng' : 'Nhân viên'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/80 rounded-lg">
              <button
                type="button"
                onClick={() => onSwitchRole('admin')}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  role === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Chủ CH
              </button>
              <button
                type="button"
                onClick={() => onSwitchRole('staff')}
                className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  role === 'staff'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                Nhân viên
              </button>
            </div>
          </div>

          {role === 'admin' ? (
            <button
              type="button"
              onClick={isPinUnlocked ? onLockPin : onRequestPinUnlock}
              className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                isPinUnlocked
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isPinUnlocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  Đang hiện giá nhập · Khóa lại
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Mở khóa giá nhập (PIN)
                </>
              )}
            </button>
          ) : (
            <p className="text-xs text-slate-500 leading-snug">
              Quyền nhân viên: Giá nhập và lợi nhuận luôn ẩn (<span className="font-mono">******</span>).
            </p>
          )}

          <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
            <span className="truncate">
              {syncStatus.linkedFileName ? `Tệp: ${syncStatus.linkedFileName}` : 'Lưu cục bộ (Offline)'}
            </span>
            <button
              type="button"
              onClick={() => onSelectTab('sync')}
              className="text-blue-700 hover:underline font-medium shrink-0 ml-2 cursor-pointer"
            >
              Cài đặt
            </button>
          </div>

          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar: Mobile 52px / Desktop 64px */}
        <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/icon.svg" alt="" className="w-6 h-6 rounded md:hidden shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden md:inline text-sm text-slate-500 whitespace-nowrap">
                {currentHeading.section}
              </span>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm md:text-base font-semibold text-slate-900 truncate">
                {currentHeading.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Role/PIN trigger on mobile only */}
            <button
              type="button"
              onClick={
                role === 'admin'
                  ? isPinUnlocked
                    ? onLockPin
                    : onRequestPinUnlock
                  : () => onSelectTab('sync')
              }
              aria-label={
                role === 'admin'
                  ? isPinUnlocked
                    ? 'Khóa giá nhập'
                    : 'Mở khóa giá nhập bằng mã PIN'
                  : 'Chuyển vai trò hoặc đồng bộ'
              }
              className="md:hidden inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {role === 'admin' ? (
                isPinUnlocked ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-600" />
                )
              ) : (
                <User className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{role === 'admin' ? (isPinUnlocked ? 'Admin' : 'PIN') : 'NV'}</span>
            </button>
            {headerAction}
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 md:px-6 py-5 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (60px height; total sticky 52+60=112px <= 15% of 844px) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-blue-700 font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'pos' && cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-1 rounded">
                      {cartCount}
                    </span>
                  )}
                  {item.id === 'inventory' && lowStockCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 text-[10px] font-mono font-bold text-amber-800 bg-amber-100 px-1 rounded">
                      {lowStockCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-tight truncate max-w-full px-0.5">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
