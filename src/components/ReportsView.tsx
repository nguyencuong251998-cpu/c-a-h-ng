import React, {useMemo, useState} from 'react';
import {Download, FileSpreadsheet, Lock, Unlock} from 'lucide-react';
import type {SalesOrder, UserRole} from '../types/inventory';
import {formatDateTime, formatVnd, getPaymentMethodLabel} from '../utils/formatters';
import {
  buildRevenueReport,
  generateRevenueReportCsv,
  generateRevenueReportExcelXml,
  type ReportPeriod,
} from '../utils/inventoryLogic';
import {downloadTextFile} from '../services/storageEngine';

interface ReportsViewProps {
  salesOrders: SalesOrder[];
  role: UserRole;
  isPinUnlocked: boolean;
  onRequestPinUnlock: () => void;
  onLockPin: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  salesOrders,
  role,
  isPinUnlocked,
  onRequestPinUnlock,
  onLockPin,
}) => {
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [exportNotice, setExportNotice] = useState('');

  const canSeeProfit = role === 'admin' && isPinUnlocked;

  const report = useMemo(
    () => buildRevenueReport(salesOrders, period, new Date()),
    [salesOrders, period],
  );

  const maxBucketRevenue = useMemo(
    () => Math.max(1, ...report.buckets.map((b) => b.revenue)),
    [report.buckets],
  );

  const handleExportCsv = () => {
    const csv = generateRevenueReportCsv(report, canSeeProfit);
    const filename = `bao-cao-doanh-thu-${period}-${report.endDate}.csv`;
    downloadTextFile(csv, filename, 'text/csv;charset=utf-8');
    setExportNotice(`Đã xuất tệp CSV (mở trực tiếp bằng Excel): ${filename}`);
  };

  const handleExportExcel = () => {
    const xml = generateRevenueReportExcelXml(report, canSeeProfit);
    const filename = `bao-cao-doanh-thu-${period}-${report.endDate}.xls`;
    downloadTextFile(xml, filename, 'application/vnd.ms-excel;charset=utf-8');
    setExportNotice(`Đã xuất tệp Excel (.xls): ${filename}`);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar: Period Switcher & Export Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/75 rounded-lg self-start" role="tablist" aria-label="Kỳ báo cáo">
          <button
            type="button"
            role="tab"
            aria-selected={period === 'week'}
            onClick={() => setPeriod('week')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              period === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Theo tuần (7 ngày)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={period === 'month'}
            onClick={() => setPeriod('month')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              period === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Theo tháng hiện tại
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            Xuất CSV (Excel)
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-xs font-medium text-white hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            Xuất Excel (.xls)
          </button>
        </div>
      </div>

      {exportNotice && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
          {exportNotice}
          {!canSeeProfit && ' (Cột giá vốn & lợi nhuận đã được ẩn ****** theo quyền hiện tại.)'}
        </div>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tổng doanh thu</p>
          <p className="mt-1 text-xl md:text-2xl font-bold font-mono tabular-nums text-slate-900 truncate">
            {formatVnd(report.totalRevenue)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 font-mono">
            {report.startDate} → {report.endDate}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Đơn hàng hoàn tất</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {report.orderCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            TB {report.orderCount > 0 ? formatVnd(report.totalRevenue / report.orderCount) : '0 ₫'} / đơn
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Sản phẩm đã bán</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {report.unitsSold}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {report.topProducts.length} mã hàng phát sinh
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Lợi nhuận gộp</p>
            {role === 'admin' && (
              <button
                type="button"
                onClick={canSeeProfit ? onLockPin : onRequestPinUnlock}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {canSeeProfit ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {canSeeProfit ? 'Ẩn' : 'Mở PIN'}
              </button>
            )}
          </div>
          <p
            className={`mt-1 text-xl md:text-2xl font-bold font-mono tabular-nums truncate ${
              canSeeProfit ? 'text-emerald-700' : 'text-slate-400'
            }`}
          >
            {canSeeProfit ? formatVnd(report.totalGrossProfit) : '******'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {canSeeProfit && report.totalRevenue > 0
              ? `Biên lãi gộp: ${Math.round((report.totalGrossProfit / report.totalRevenue) * 100)}%`
              : 'Chỉ hiện cho Chủ CH mở PIN'}
          </p>
        </div>
      </section>

      {/* Revenue Bar Chart + Top Selling Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Biểu đồ doanh thu {period === 'week' ? '7 ngày gần nhất' : 'theo tuần trong tháng'}
              </h2>
              <p className="text-xs text-slate-500">Đơn vị: triệu VNĐ</p>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${Math.max(420, report.buckets.length * 76)} 220`}
              className="w-full h-[210px]"
              role="img"
              aria-label="Biểu đồ cột doanh thu theo thời gian"
            >
              {/* Subtle horizontal gridlines */}
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 175 - ratio * 140;
                return (
                  <g key={ratio}>
                    <line x1="8" y1={y} x2="100%" y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
                  </g>
                );
              })}

              {report.buckets.map((bucket, idx) => {
                const colWidth = Math.max(420, report.buckets.length * 76) / report.buckets.length;
                const barWidth = Math.min(38, colWidth * 0.48);
                const x = idx * colWidth + (colWidth - barWidth) / 2;
                const barHeight = bucket.revenue > 0 ? Math.max(8, (bucket.revenue / maxBucketRevenue) * 140) : 2;
                const y = 175 - barHeight;
                const revInMillions = (bucket.revenue / 1_000_000).toFixed(1);

                return (
                  <g key={bucket.key}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx={4}
                      fill={bucket.revenue > 0 ? '#1D4ED8' : '#E2E8F0'}
                    />
                    {bucket.revenue > 0 && (
                      <text
                        x={x + barWidth / 2}
                        y={y - 6}
                        textAnchor="middle"
                        className="fill-slate-700 text-[10px] font-mono font-medium"
                      >
                        {revInMillions}tr
                      </text>
                    )}
                    <text
                      x={x + barWidth / 2}
                      y={196}
                      textAnchor="middle"
                      className="fill-slate-500 text-[10px]"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
              <line x1="8" y1="175" x2="100%" y2="175" stroke="#CBD5E1" />
            </svg>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-200">
            Top sản phẩm bán chạy
          </h2>
          {report.topProducts.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">Chưa có doanh số trong kỳ này.</p>
          ) : (
            <ul className="divide-y divide-slate-100 mt-1">
              {report.topProducts.slice(0, 6).map((item, idx) => (
                <li key={item.productId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {idx + 1}. {item.productName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {item.sku} · Đã bán {item.unitsSold}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums text-xs font-bold text-slate-900">
                      {formatVnd(item.revenue)}
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-emerald-700">
                      {canSeeProfit ? `+${formatVnd(item.profit)}` : 'Lãi: ******'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Orders Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Danh sách đơn bán hàng trong kỳ ({report.orders.length} đơn)
          </h2>
        </div>

        {report.orders.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Chưa phát sinh đơn bán hàng nào trong kỳ thống kê.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Mã đơn</th>
                  <th className="py-3 px-3">Thời gian</th>
                  <th className="py-3 px-3">Khách hàng</th>
                  <th className="py-3 px-3">Sản phẩm</th>
                  <th className="py-3 px-3">Thanh toán</th>
                  <th className="py-3 px-3 text-right">Doanh thu</th>
                  <th className="py-3 px-4 text-right">Lợi nhuận gộp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {order.code}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(order.date)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-900">{order.customerName}</p>
                      {order.customerPhone && (
                        <p className="text-[11px] font-mono text-slate-500">{order.customerPhone}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 max-w-[260px]">
                      {order.items.map((i) => `${i.productName} (x${i.quantity})`).join(', ')}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {getPaymentMethodLabel(order.paymentMethod)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-bold text-slate-900 whitespace-nowrap">
                      {formatVnd(order.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700 whitespace-nowrap">
                      {canSeeProfit ? formatVnd(order.grossProfit) : '******'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
