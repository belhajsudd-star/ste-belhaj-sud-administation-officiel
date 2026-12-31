import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LabelList,
} from 'recharts';
import {
  Plus,
  Search,
  ScanBarcode,
  ShoppingCart,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  Package,
  Printer,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  History,
  Clock,
  EyeOff,
  Eye,
  FileEdit,
  FileText,
  Download,
  Globe,
  Lock,
  Flame,
  Gift,
  Tag,
  Check,
  Copy,
  TrendingUp,
  Calendar,
  CalendarDays,
  Coins,
  Receipt,
  Landmark,
  ShoppingBag,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../store';
import {
  canRoleDoAction,
  canSeePurchasePrice,
  canSeeSalePrice,
  resolveRoleIdForUser,
} from '../utils/rolesStore';
import { getProductDescription, translateTerm } from '../i18n';
import {
  BusinessDocument,
  OfferRecord,
  PaymentMethod,
  Product,
  ProductSize,
  ProductStatus,
  ProductVariant,
  Sale,
  SaleItem,
  StockLocation,
} from '../types';
import { ProductImage, formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { AiInsightsPanel } from '../components/AiInsightsPanel';
import { ProductFormModal } from '../components/ProductFormModal';
import {
  computeDeliveryFee,
  estimateDistanceFromAgadir,
  findZoneForCity,
  getEffectiveDeliveryMode,
  getEffectiveDeliveryZones,
} from '../utils/deliveryPricing';
import { BulkImportModal } from '../components/BulkImportModal';
import { ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { ParsedProductDraft } from '../utils/localCatalogParser';
import { StockDetailModal } from '../components/StockDetailModal';
import { BreakdownRow, FinanceBreakdownModal } from '../components/FinanceBreakdownModal';
import { buildStockTotalsBreakdown, normSize } from '../utils/variantStock';
import { MISSING_PRICE_MESSAGE, parseNumericValue } from '../utils/documentTotals';
import { getCompanyInfo } from '../utils/companyInfo';
import { OfferFlyerSheet } from '../components/OfferFlyerSheet';
import { PrintLayout, PrintLayoutSheet, paginatePrintRows } from '../components/PrintLayout';
import {
  formatOfferAmount,
  getCatalogPromoForProduct,
  getTodayIso,
  isOfferAllProducts,
} from '../utils/promoPricing';
import {
  formatDocNumberDisplay,
  getDocYearFromDate,
  getLastDocNumber,
  isDuplicateDocNumber,
  normalizeDocNumberInput,
  peekNextDocNumber,
  recordDocNumber,
} from '../utils/docCounters';
import {
  UNIFIED_PAYMENT_OPTIONS,
  cleanPaymentRef,
  formatPaymentWithRef,
  getPaymentRefConfig,
  normalizePaymentDisplay,
  validatePaymentRef,
} from '../utils/paymentHelpers';
import { TRASH_UPDATED_EVENT, moveProductsToTrash } from '../utils/productTrash';
import { GlobalSelectionBar, SelectCheckbox, getSelectionGestureProps } from '../components/GlobalSelectionBar';
import { getTotalUnifiedTrashCount } from '../components/ProductTrashSection';
import { GLOBAL_TRASH_EVENT, exportRowsToCsv, moveItemsToGlobalTrash } from '../utils/globalTrash';

/* ---------------- 1. DASHBOARD ---------------- */
export const DashboardPage: React.FC = () => {
  const { state, canSeeFinance, getStockLevel, setActivePage, setFocusTarget, language, t } = useApp();
  const [stockDetailOpen, setStockDetailOpen] = useState(false);
  const [financeModal, setFinanceModal] = useState<{
    title: string;
    subtitle: string;
    totalAmount: number;
    totalPrefix?: string;
    rows: BreakdownRow[];
    emptyMessage?: string;
    footerActionLabel?: string;
    onFooterAction?: () => void;
  } | null>(null);

  const today = todayDate();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const weekStartStr = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;
  const salesToday = state.sales.filter((s) => (s.date || '').slice(0, 10) === today);
  const salesWeek = state.sales.filter((s) => (s.date || '').slice(0, 10) >= weekStartStr);
  const totalToday = salesToday.reduce((a, b) => a + (Number(b.total) || 0), 0);
  const totalMonth = state.sales.reduce((a, b) => a + (Number(b.total) || 0), 0);
  const totalWeek = salesWeek.reduce((a, b) => a + (Number(b.total) || 0), 0);
  const totalProfit = state.sales.reduce((a, b) => a + (Number(b.profit) || 0), 0);
  const totalExpenses = state.expenses.reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const netProfit = totalProfit - totalExpenses;
  const stockRemaining = state.products.reduce((a, p) => a + (Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0), 0);
  const nearOut = state.products.filter((p) => {
    const lvl = getStockLevel(p);
    return lvl.color === 'yellow' || lvl.color === 'red';
  });
  const newOrders = state.orders.filter((o) => o.status === 'Nouveau');
  const monthlyTarget = state.targets.find((x) => x.period === 'Mensuel');
  const targetPct = monthlyTarget && monthlyTarget.goal > 0 ? Math.min(100, Math.round((monthlyTarget.achieved / monthlyTarget.goal) * 100)) : 0;
  const unitShort = t('u.', 'وحدة', 'u.');

  const chartData = [
    { month: translateTerm('Juil', language), ventes: 42000, profit: 11800 },
    { month: translateTerm('Août', language), ventes: 48500, profit: 13900 },
    { month: translateTerm('Sept', language), ventes: 51200, profit: 14700 },
    { month: translateTerm('Oct', language), ventes: 46800, profit: 12900 },
    { month: translateTerm('Nov', language), ventes: 58400, profit: 16800 },
    { month: translateTerm('Déc', language), ventes: totalMonth, profit: totalProfit },
  ];

  const maxChartVal = Math.max(
    ...chartData.map((d) => Math.max(Number(d.ventes) || 0, Number(d.profit) || 0)),
    15000
  );
  const yStep =
    maxChartVal <= 15000
      ? 5000
      : maxChartVal <= 40000
      ? 10000
      : maxChartVal <= 75000
      ? 15000
      : Math.ceil(maxChartVal / 5 / 10000) * 10000;
  const yTop = Math.ceil((maxChartVal * 1.12) / yStep) * yStep;
  const yTicks: number[] = [];
  for (let val = 0; val <= yTop; val += yStep) {
    yTicks.push(val);
  }

  const formatBarLabelValue = (val: unknown) => {
    const num = Math.round(Number(val) || 0);
    return num.toLocaleString('fr-FR');
  };

  const renderBarValueLabel = (color: string) => (props: {
    x?: number | string;
    y?: number | string;
    width?: number | string;
    value?: number | string | boolean | null;
  }) => {
    const x = Number(props.x ?? 0);
    const y = Number(props.y ?? 0);
    const width = Number(props.width ?? 0);
    const num = Math.round(Number(props.value ?? 0) || 0);
    const centerX = x + width / 2;
    const baseY = num === 0 ? y - 6 : y - 16;
    return (
      <g>
        <text
          x={centerX}
          y={num === 0 ? baseY - 9 : baseY}
          textAnchor="middle"
          fill={color}
          fontSize={10}
          fontWeight={700}
        >
          {formatBarLabelValue(num)}
        </text>
        <text
          x={centerX}
          y={num === 0 ? baseY : baseY + 10}
          textAnchor="middle"
          fill="#6B7280"
          fontSize={8.5}
          fontWeight={600}
        >
          DH
        </text>
      </g>
    );
  };

  const stockBreakdown = useMemo(
    () => buildStockTotalsBreakdown(state.products, Math.max(1, state.settings.stockLowThreshold || 10)),
    [state.products, state.settings.stockLowThreshold]
  );

  const saleRows = (list: typeof state.sales, field: 'total' | 'profit' = 'total'): BreakdownRow[] =>
    list.map((s) => ({
      id: s.id,
      title: `${formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)} — ${s.clientName}`,
      subtitle: `${s.date} · ${translateTerm(s.payment, language)}`,
      amount: field === 'profit' ? s.profit : s.total,
      amountClass: field === 'profit' ? 'text-emerald-700 dark:text-emerald-300' : undefined,
      meta: s.items.map((it) => `${it.qty}× ${it.name}`).join(' · '),
    }));

  const kpis: Array<{
    label: string;
    value: string;
    sub: string;
    icon: React.ReactNode;
    accent?: boolean;
    orange?: boolean;
    onClick: () => void;
  }> = [
    {
      label: t("Chiffre d'affaires (jour)", 'مبيعات اليوم', "Today's Sales"),
      value: formatMAD(totalToday),
      sub: `${salesToday.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      icon: <TrendingUp className="w-5 h-5" />,
      onClick: () =>
        setFinanceModal({
          title: t("Chiffre d'affaires (jour)", 'مبيعات اليوم', "Today's Sales"),
          subtitle: `${today} · ${salesToday.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
          totalAmount: totalToday,
          rows: saleRows(salesToday),
          emptyMessage: t('Aucune vente enregistrée aujourd’hui.', 'لا توجد مبيعات مسجلة اليوم.', 'No sales recorded today.'),
          footerActionLabel: t('Ouvrir Ventes', 'فتح المبيعات', 'Open Sales'),
          onFooterAction: () => setActivePage('sales'),
        }),
    },
    {
      label: t('Ventes semaine', 'مبيعات الأسبوع', 'Weekly Sales'),
      value: formatMAD(totalWeek),
      sub: `${t('7 derniers jours', 'آخر 7 أيام', 'Last 7 days')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      icon: <Calendar className="w-5 h-5" />,
      onClick: () =>
        setFinanceModal({
          title: t('Ventes semaine', 'مبيعات الأسبوع', 'Weekly Sales'),
          subtitle: t('Détail des factures de la semaine', 'تفاصيل فواتير الأسبوع', 'Weekly invoices breakdown'),
          totalAmount: totalWeek,
          rows: saleRows(salesWeek),
          footerActionLabel: t('Ouvrir Ventes', 'فتح المبيعات', 'Open Sales'),
          onFooterAction: () => setActivePage('sales'),
        }),
    },
    {
      label: t('Ventes du mois', 'مبيعات الشهر', 'Monthly Sales'),
      value: formatMAD(totalMonth),
      sub: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      icon: <CalendarDays className="w-5 h-5" />,
      onClick: () =>
        setFinanceModal({
          title: t('Ventes du mois', 'مبيعات الشهر', 'Monthly Sales'),
          subtitle: `${state.sales.length} ${t('facture(s) enregistrée(s)', 'فاتورة مسجلة', 'invoice(s) recorded')}`,
          totalAmount: totalMonth,
          rows: saleRows(state.sales),
          footerActionLabel: t('Voir Rapports', 'عرض التقارير', 'View Reports'),
          onFooterAction: () => setActivePage('reports'),
        }),
    },
    ...(canSeeFinance
      ? [
          {
            label: t('Profit brut', 'الربح الإجمالي', 'Gross Profit'),
            value: formatMAD(totalProfit),
            sub: `${t('Marge moyenne 29%', 'متوسط الهامش 29%', 'Avg. margin 29%')} · ${t('Détail →', 'التفاصيل ←', 'Details →')}`,
            icon: <Coins className="w-5 h-5" />,
            onClick: () =>
              setFinanceModal({
                title: t('Profit brut', 'الربح الإجمالي', 'Gross Profit'),
                subtitle: t('Marge détaillée par facture', 'الهامش التفصيلي لكل فاتورة', 'Margin breakdown by invoice'),
                totalAmount: totalProfit,
                rows: saleRows(state.sales, 'profit'),
              }),
          },
          {
            label: t('Dépenses', 'المصاريف', 'Expenses'),
            value: formatMAD(totalExpenses),
            sub: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
            icon: <Receipt className="w-5 h-5" />,
            onClick: () =>
              setFinanceModal({
                title: t('Dépenses', 'المصاريف', 'Expenses'),
                subtitle: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')}`,
                totalAmount: totalExpenses,
                totalPrefix: '−',
                rows: state.expenses.map((ex) => ({
                  id: ex.id,
                  title: translateTerm(ex.category, language),
                  subtitle: translateTerm(ex.description, language),
                  meta: `${ex.date} · ${translateTerm(ex.payment, language)}`,
                  amount: ex.amount,
                  amountPrefix: '−',
                  amountClass: 'text-[#FF6B00]',
                })),
                footerActionLabel: t('Ouvrir Dépenses', 'فتح المصاريف', 'Open Expenses'),
                onFooterAction: () => setActivePage('expenses'),
              }),
          },
          {
            label: t('Profit net', 'الربح الصافي', 'Net Profit'),
            value: formatMAD(netProfit),
            sub: `${t('Ventes − Dépenses', 'المبيعات − المصاريف', 'Sales − Expenses')} · ${t('Détail →', 'التفاصيل ←', 'Details →')}`,
            icon: <Landmark className="w-5 h-5" />,
            accent: true,
            onClick: () =>
              setFinanceModal({
                title: t('Profit net', 'الربح الصافي', 'Net Profit'),
                subtitle: t('Profit brut − Total dépenses', 'الربح الإجمالي − إجمالي المصاريف', 'Gross profit − Total expenses'),
                totalAmount: netProfit,
                rows: [
                  {
                    id: 'net-profit',
                    title: t('Profit brut des ventes', 'الربح الإجمالي للمبيعات', 'Gross Profit from Sales'),
                    subtitle: `${state.sales.length} ${t('facture(s)', 'فاتورة', 'invoice(s)')}`,
                    amount: totalProfit,
                    amountPrefix: '+',
                    amountClass: 'text-emerald-700',
                  },
                  {
                    id: 'net-expenses',
                    title: t('Total dépenses', 'إجمالي المصاريف', 'Total Expenses'),
                    subtitle: `${state.expenses.length} ${t('écritures', 'عملية', 'entries')}`,
                    amount: totalExpenses,
                    amountPrefix: '−',
                    amountClass: 'text-[#FF6B00]',
                    onClick: () => setActivePage('expenses'),
                  },
                ],
                footerActionLabel: t('Voir Rapports', 'عرض التقارير', 'View Reports'),
                onFooterAction: () => setActivePage('reports'),
              }),
          },
        ]
      : []),
    {
      label: t('Stock restant', 'المخزون المتبقي', 'Remaining Stock'),
      value: `${stockBreakdown.totalUnits} ${unitShort}`,
      sub: `${stockBreakdown.compactSizeSummary} · ${t('Voir détail →', 'التفاصيل ←', 'Details →')}`,
      icon: <Package className="w-5 h-5" />,
      onClick: () => setStockDetailOpen(true),
    },
    {
      label: t('Nouvelles commandes', 'الطلبات الجديدة', 'New Orders'),
      value: `${newOrders.length}`,
      sub: `${t('Depuis Site 1', 'من الموقع 1', 'From Website')} · ${t('Ouvrir →', 'فتح ←', 'Open →')}`,
      icon: <ShoppingBag className="w-5 h-5" />,
      orange: newOrders.length > 0,
      onClick: () => setActivePage('orders'),
    },
  ];

  const heroProduct =
    state.products.find((p) => p.featured && p.salePrice > 0) ||
    state.products.find((p) => p.salePrice > 0 && p.status === 'Affiché') ||
    state.products.find((p) => p.status === 'Affiché') ||
    state.products[0];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-[#0F2A5C] dark:text-white leading-tight text-start">
            {t('Tableau de bord', 'لوحة التحكم', 'Dashboard')}
          </h1>
          <p className="text-[14px] font-normal text-[#6B7280] dark:text-neutral-300 mt-1">
            {t('Bienvenue, Gérant', 'مرحبًا أيها المدير', 'Welcome back, Manager')} · {t('Vue en temps réel de STE BELHAJ SUD — Agadir', 'نظرة مباشرة على STE BELHAJ SUD — أكادير', 'Real-time overview of STE BELHAJ SUD — Agadir')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => setActivePage('sales')}
            className="bg-[#FF6B00] hover:bg-[#E86000] text-white rounded-xl ps-5 pe-2.5 py-2 text-[14px] font-semibold inline-flex items-center gap-2.5 shadow-[0_6px_18px_-4px_rgba(255,107,0,0.4)] transition cursor-pointer"
          >
            <span>{t('Nouvelle Vente', 'بيع جديد', 'New Sale')}</span>
            <span className="w-7 h-7 rounded-lg bg-white text-[#0F2A5C] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </button>
          <button
            onClick={() => setActivePage('stock')}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-white/10 border border-[#E5E7EB] dark:border-white/15 text-[#0F2A5C] dark:text-white text-[14px] font-semibold hover:border-[#0F2A5C]/40 hover:bg-[#F8FAFC] shadow-[0_1px_3px_rgba(15,42,92,0.04)] transition cursor-pointer"
          >
            {t('Stock', 'المخزون', 'Stock')}
          </button>
          <button
            onClick={() => setActivePage('growth-2027')}
            className="px-4 py-2.5 rounded-xl bg-[#FFF4EB] border border-[#FFD7B8] text-[#0F2A5C] text-[14px] font-semibold hover:bg-[#FFE9D6] transition cursor-pointer"
          >
            {t('Pro 2027', 'برو 2027', 'Pro 2027')}
          </button>
        </div>
      </div>

      {/* Reference HTML BEST SELLER showcase card */}
      {heroProduct && (
        <div className="bg-white dark:bg-[#0F3A66]/85 rounded-[16px] border border-[#E5E7EB] dark:border-[#1B8FE0] shadow-[0_2px_12px_rgba(15,42,92,0.05)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden min-w-0">
          <div className="space-y-2.5 min-w-0 flex-1">
            <span className="inline-block px-3 py-1 rounded-full bg-[#FF6B00] text-white text-[11px] font-semibold uppercase tracking-wide">
              {t('BEST SELLER', 'الأكثر مبيعًا', 'BEST SELLER')}
            </span>
            <div>
              <h2 className="text-[18px] font-bold text-[#0F2A5C] dark:text-white leading-snug text-start break-words">
                {heroProduct.name}
              </h2>
              <p className="text-[14px] font-normal text-[#6B7280] dark:text-neutral-300 mt-0.5 line-clamp-2 max-w-md">
                {getProductDescription(heroProduct, language) || t('Huile moteur premium haute protection — Agadir', 'زيت محرك ممتاز بحماية عالية — أكادير', 'Premium high-protection engine oil — Agadir')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {heroProduct.salePrice > 0 ? (
                <span className="text-[22px] sm:text-[26px] font-extrabold tabular-nums text-[#FF6B00] break-words">
                  {formatMAD(heroProduct.salePrice)}{' '}
                  <span className="text-[12px] font-medium text-[#6B7280]">/ {heroProduct.size}</span>
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-[#F3F4F6] text-[12px] font-semibold text-[#0F2A5C]">
                  {heroProduct.size}
                </span>
              )}
              <button
                onClick={() => setActivePage('products')}
                className="px-4 py-1.5 rounded-xl bg-[#F3F4F6] dark:bg-white/10 text-[13px] font-semibold text-[#0F2A5C] dark:text-white hover:bg-[#E5E7EB] transition cursor-pointer"
              >
                {t('Voir catalogue', 'عرض الكتالوج', 'View Catalog')}
              </button>
            </div>
          </div>
          <div className="w-24 h-24 sm:w-32 sm:h-32 shrink-0 self-center sm:self-auto rounded-2xl bg-[#F8F9FB] dark:bg-white/5 border border-[#E5E7EB] dark:border-white/10 overflow-hidden flex items-center justify-center p-2">
            <ProductImage src={heroProduct.image} alt={heroProduct.name} className="w-full h-full object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* KPI Grid — 2 rows of 4 equal-height cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {kpis.map((k, i) => (
          <button
            key={i}
            type="button"
            onClick={k.onClick}
            className={`text-start h-full min-h-[144px] rounded-[16px] p-5 flex flex-col justify-between min-w-0 transition-all cursor-pointer ${
              k.accent
                ? 'bg-[#0F2A5C] border border-[#0F2A5C] text-white shadow-[0_10px_28px_-10px_rgba(15,42,92,0.45)] hover:shadow-[0_14px_32px_-8px_rgba(15,42,92,0.55)] hover:-translate-y-0.5'
                : 'bg-white dark:bg-[#0F3A66]/85 border border-[#E5E7EB] dark:border-[#1B8FE0]/70 shadow-[0_2px_12px_rgba(15,42,92,0.04)] hover:border-[#FF6B00] hover:shadow-[0_8px_22px_-10px_rgba(15,42,92,0.16)] hover:-translate-y-0.5'
            }`}
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[11px] font-semibold uppercase tracking-[0.04em] leading-snug break-words ${
                    k.accent ? 'text-white/75' : 'text-[#6B7280] dark:text-white/75'
                  }`}
                >
                  {k.label}
                </div>
                <div
                  className={`text-[26px] xl:text-[29px] font-extrabold tabular-nums tracking-tight leading-tight mt-2.5 break-words ${
                    k.accent ? 'text-[#FF6B00]' : k.orange ? 'text-[#FF6B00]' : 'text-[#0F2A5C] dark:text-white'
                  }`}
                >
                  {k.value}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${
                  k.accent
                    ? 'bg-white/10 text-[#FF6B00]'
                    : k.orange
                    ? 'bg-[#FFF3E8] text-[#FF6B00]'
                    : 'bg-[#F1F5F9] dark:bg-white/10 text-[#0F2A5C] dark:text-white'
                }`}
              >
                {k.icon}
              </div>
            </div>
            <div
              className={`text-[12px] font-normal mt-3 pt-2.5 border-t break-words ${
                k.accent
                  ? 'border-white/10 text-white/75'
                  : 'border-[#F3F4F6] dark:border-white/10 text-[#9CA3AF] dark:text-white/70'
              }`}
            >
              {k.sub}
            </div>
          </button>
        ))}
      </div>

      {/* Chart + Target & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <div className="bg-white dark:bg-[#0F3A66]/85 rounded-[16px] border border-[#E5E7EB] dark:border-[#1B8FE0]/70 shadow-[0_2px_12px_rgba(15,42,92,0.04)] p-5 sm:p-6 lg:col-span-2 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div className="min-w-0">
              <h2 className="text-[19px] font-bold text-[#0F2A5C] dark:text-white leading-snug text-start">
                {t('Comparaison mensuelle (DH)', 'المقارنة الشهرية (د.م)', 'Monthly Comparison (MAD)')}
              </h2>
              <p className="text-[13px] font-normal text-[#6B7280] dark:text-neutral-300 mt-0.5">
                {t('Ventes & profit sur 6 mois', 'المبيعات والأرباح خلال 6 أشهر', 'Sales & profit over 6 months')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-4 text-[13px] font-semibold text-[#111827] dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F2A5C] shrink-0" />
                  {t('Ventes', 'المبيعات', 'Sales')}
                </span>
                {canSeeFinance && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00] shrink-0" />
                    {t('Profit', 'الربح', 'Profit')}
                  </span>
                )}
              </div>
              <button
                onClick={() => setActivePage('reports')}
                className="text-xs font-semibold text-[#0F2A5C] dark:text-white hover:text-[#FF6B00] transition shrink-0 cursor-pointer"
              >
                {t('Voir rapports →', 'عرض التقارير ←', 'View reports →')}
              </button>
            </div>
          </div>

          <div className="h-[340px] lg:h-[420px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 44, right: 16, left: 10, bottom: 10 }}
                barGap={6}
                barCategoryGap="18%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#0F2A5C', fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: '#E5E7EB' }}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  width={88}
                  ticks={yTicks}
                  domain={[0, yTop]}
                  tickFormatter={(v) => `${Math.round(Number(v)).toLocaleString('fr-FR')} DH`}
                  tick={{ fill: '#6B7280', fontSize: 11, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F8F9FB' }}
                  formatter={(value: unknown, name: unknown) => [formatMAD(Number(value)), String(name)]}
                  labelStyle={{ fontWeight: 700, color: '#0F2A5C', marginBottom: 4 }}
                  itemStyle={{ fontWeight: 600, fontSize: 13 }}
                  wrapperStyle={{ zIndex: 20, pointerEvents: 'none' }}
                  contentStyle={{
                    borderRadius: 12,
                    padding: '10px 14px',
                    fontSize: 13,
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 10px 28px -8px rgba(15,42,92,0.18)',
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <Bar
                  dataKey="ventes"
                  name={t('Ventes', 'المبيعات', 'Sales')}
                  fill="#0F2A5C"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={44}
                >
                  <LabelList dataKey="ventes" content={renderBarValueLabel('#0F2A5C')} />
                </Bar>
                {canSeeFinance && (
                  <Bar
                    dataKey="profit"
                    name={t('Profit', 'الربح', 'Profit')}
                    fill="#FF6B00"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={44}
                  >
                    <LabelList dataKey="profit" content={renderBarValueLabel('#C2410C')} />
                  </Bar>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-4">
          {/* Objectif du mois */}
          <div className="bg-white dark:bg-[#0F3A66]/85 rounded-[16px] border border-[#E5E7EB] dark:border-[#1B8FE0]/70 shadow-[0_2px_12px_rgba(15,42,92,0.04)] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[18px] font-bold text-[#0F2A5C] dark:text-white leading-snug text-start">
                {t('Objectif du mois', 'هدف الشهر', 'Monthly Target')}
              </h2>
              <span className="text-[12px] font-medium text-[#6B7280] tabular-nums">
                {monthlyTarget ? `${formatMAD(monthlyTarget.achieved)} / ${formatMAD(monthlyTarget.goal)}` : '—'}
              </span>
            </div>

            <div className="relative w-full h-10 bg-[#EEF2F7] dark:bg-white/10 rounded-full overflow-hidden mt-4">
              <div
                className="h-full rounded-full bg-[#FF6B00] transition-all duration-500"
                style={{ width: `${targetPct}%` }}
              />
              <span
                className={`absolute inset-0 flex items-center justify-center text-[15px] font-extrabold tabular-nums ${
                  targetPct >= 52 ? 'text-white' : 'text-[#0F2A5C] dark:text-white'
                }`}
              >
                {targetPct}%
              </span>
            </div>

            <button
              onClick={() => setActivePage('targets')}
              className="mt-4 text-xs font-semibold text-[#0F2A5C] dark:text-white hover:text-[#FF6B00] transition cursor-pointer"
            >
              {t('Ouvrir les objectifs →', 'فتح الأهداف ←', 'Open targets →')}
            </button>
          </div>

          {/* Alertes stock */}
          <div className="bg-white dark:bg-[#0F3A66]/85 rounded-[16px] border border-[#E5E7EB] dark:border-[#1B8FE0]/70 shadow-[0_2px_12px_rgba(15,42,92,0.04)] p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[18px] font-bold text-[#0F2A5C] dark:text-white leading-snug text-start">
                {t('Alertes stock', 'تنبيهات المخزون', 'Stock Alerts')}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                  nearOut.length === 0
                    ? 'bg-[#ECFDF5] text-[#15803D]'
                    : 'bg-[#FFF3E8] text-[#FF6B00]'
                }`}
              >
                {nearOut.length}
              </span>
            </div>

            {nearOut.length === 0 ? (
              <div className="flex items-center gap-3 p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#15803D]">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <span className="text-[14px] font-bold">
                  {t('Aucune alerte - Stock OK', 'لا توجد تنبيهات - المخزون جيد', 'No alerts - Stock OK')}
                </span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {nearOut.slice(0, 4).map((p) => {
                  const lvl = getStockLevel(p);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs pb-2.5 border-b border-[#F3F4F6] last:border-0 last:pb-0"
                    >
                      <div className="min-w-0 pe-2">
                        <div className="font-semibold text-[#0F2A5C] dark:text-white truncate">
                          {p.name} ({p.size})
                        </div>
                        <div className="text-[#6B7280] mt-0.5">
                          {lvl.color === 'red'
                            ? t('Non disponible sur Site 1', 'غير متوفر في الموقع 1', 'Unavailable on Website')
                            : t('Sous le seuil minimal', 'أقل من الحد الأدنى', 'Below minimum threshold')}
                        </div>
                      </div>
                      <span className="font-bold tabular-nums shrink-0 text-[#FF6B00]">
                        {lvl.total} {unitShort}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2027 AI-Powered Insights & Recommendations */}
      <AiInsightsPanel />
      <StockDetailModal
        open={stockDetailOpen}
        initialMode="stock"
        products={state.products}
        lowThreshold={Math.max(1, state.settings.stockLowThreshold || 10)}
        isOwner={canSeeFinance}
        onClose={() => setStockDetailOpen(false)}
        onQuickStockAction={(product, _size, _type) => {
          setFocusTarget({ page: 'stock', id: product.id });
          setActivePage('stock');
        }}
        onOpenProduct={(product) => {
          setFocusTarget({ page: 'products', id: product.id });
          setActivePage('products');
        }}
      />

      <FinanceBreakdownModal
        open={financeModal !== null}
        title={financeModal?.title || ''}
        subtitle={financeModal?.subtitle}
        totalAmount={financeModal?.totalAmount || 0}
        totalPrefix={financeModal?.totalPrefix}
        rows={financeModal?.rows || []}
        emptyMessage={financeModal?.emptyMessage}
        footerActionLabel={financeModal?.footerActionLabel}
        onFooterAction={financeModal?.onFooterAction}
        onClose={() => setFinanceModal(null)}
      />
    </div>
  );
};

/* ---------------- 2. PRODUCTS ---------------- */
export const ProductsPage: React.FC = () => {
  const { state, setState, canSeeFinance, isOwner, rolesStore, canDo, logTaskActivity, currentUser, showToast, triggerBackup, addSecurityLog, getStockLevel, setActivePage, setFocusTarget, focusTarget, clearFocusTarget, language, t } = useApp();
  const canDeleteProduct = canDo('delete_records');
  const canCreateProduct = canRoleDoAction(currentUser, 'products', 'create', rolesStore);
  const canEditProduct = canRoleDoAction(currentUser, 'products', 'edit', rolesStore);
  const canCreateSale = canRoleDoAction(currentUser, 'sales', 'create', rolesStore);
  const showSalePrice = canSeeSalePrice(currentUser, rolesStore);
  const showPurchasePrice = canSeePurchasePrice(currentUser, rolesStore);
  const canEditPrices = canDo('edit_prices');
  const [search, setSearch] = useState('');
  const [sizeFilter, setSizeFilter] = useState<'ALL' | ProductSize>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [qrProduct, setQrProduct] = useState<Product | null>(null);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [pdfViewerProduct, setPdfViewerProduct] = useState<Product | null>(null);
  const [bulkImportState, setBulkImportState] = useState<{
    drafts: ParsedProductDraft[];
    fileName: string;
  } | null>(null);
  const [activeCardSize, setActiveCardSize] = useState<Record<string, string>>({});
  const [detailSize, setDetailSize] = useState<string | null>(null);
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<Product | null>(null);
  const [promoFilter, setPromoFilter] = useState<'ALL' | 'PROMO'>('ALL');
  const [viewingOffer, setViewingOffer] = useState<{ offer: OfferRecord; productImage?: string } | null>(null);
  const [printListOpen, setPrintListOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkPriceInput, setBulkPriceInput] = useState('');
  const [bulkApplyAllVariants, setBulkApplyAllVariants] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [trashCount, setTrashCount] = useState<number>(() => getTotalUnifiedTrashCount());
  const company = useMemo(() => getCompanyInfo(state.settings), [state.settings]);
  const todayPromoDate = getTodayIso();

  useEffect(() => {
    const syncTrash = () => setTrashCount(getTotalUnifiedTrashCount());
    window.addEventListener(TRASH_UPDATED_EVENT, syncTrash);
    window.addEventListener(GLOBAL_TRASH_EVENT, syncTrash);
    window.addEventListener('storage', syncTrash);
    return () => {
      window.removeEventListener(TRASH_UPDATED_EVENT, syncTrash);
      window.removeEventListener(GLOBAL_TRASH_EVENT, syncTrash);
      window.removeEventListener('storage', syncTrash);
    };
  }, []);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const validSet = new Set(state.products.map((p) => p.id));
      const next = prev.filter((id) => validSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.products]);

  // Open product detail or create modal when navigated from Stock Total detail modal, notification, or global + button
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'products') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setEditing({ size: '5L', status: 'Brouillon', category: 'Huile Moteur', purchasePrice: 0, salePrice: 0 });
      return;
    }
    const matched = focusTarget.id
      ? state.products.find((p) => p.id === focusTarget.id)
      : focusTarget.query
        ? state.products.find((p) =>
            p.name.toLowerCase().includes(focusTarget.query!.toLowerCase())
          )
        : undefined;
    clearFocusTarget();
    if (matched) {
      setDetailProduct(matched);
      setDetailSize(matched.size);
    }
  }, [focusTarget, state.products, clearFocusTarget]);

  const formatTechFileSize = (bytes?: number): string => {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  };

  const getProductVariantRows = (p: Product): ProductVariant[] => {
    const rawVars = Array.isArray(p.variants) ? p.variants : [];
    const totalParentStock = Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
    if (rawVars.length === 0) {
      return [
        {
          id: `${p.id}-main`,
          size: p.size,
          price: Math.max(0, Number(p.salePrice) || 0),
          purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
          stock: totalParentStock,
          barcode: p.barcode || '',
          sku: p.sku || '',
          piecesPerCarton: p.piecesPerCarton,
          image: p.image,
        },
      ];
    }
    const list: ProductVariant[] = rawVars.map((v, idx) => ({
      ...v,
      id: v.id || `${p.id}-v-${idx}`,
      size: (v.size || '').trim() || p.size,
      price: Math.max(0, Number(v.price) || 0),
      purchasePrice:
        v.purchasePrice !== undefined ? Math.max(0, Number(v.purchasePrice) || 0) : undefined,
      stock: Math.max(0, Number(v.stock) || 0),
      barcode: v.barcode || '',
      sku: v.sku || '',
    }));
    // Also recover main product size if missing from legacy variants array
    if (p.size && !list.some((v) => normSize(v.size) === normSize(p.size))) {
      const sumVar = list.reduce((acc, v) => acc + Math.max(0, Number(v.stock) || 0), 0);
      list.unshift({
        id: `${p.id}-main`,
        size: p.size,
        price: Math.max(0, Number(p.salePrice) || 0),
        purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
        stock: Math.max(0, totalParentStock - sumVar),
        barcode: p.barcode || '',
        sku: p.sku || '',
        piecesPerCarton: p.piecesPerCarton,
        image: p.image,
      });
    }
    return list;
  };

  const getProductSizes = (p: Product): string[] => {
    const raw: string[] = [];
    if (Array.isArray(p.variants)) {
      p.variants.forEach((v) => {
        if (v.size?.trim()) raw.push(v.size.trim());
      });
    }
    if (p.size) raw.push(p.size);
    if (Array.isArray(p.images)) {
      p.images.forEach((img) => {
        if (img.size?.trim()) raw.push(img.size.trim());
      });
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of raw) {
      const key = normSize(s);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(s);
    }
    return out;
  };

  const getBestCatalogPromo = (p: Product, overridePrice?: number) => {
    const base =
      typeof overridePrice === 'number' && overridePrice > 0
        ? overridePrice
        : Math.max(0, Number(p.salePrice) || 0);
    return getCatalogPromoForProduct(state.offers, p.id, base, todayPromoDate);
  };

  const activeCatalogPromoItems = useMemo(() => {
    const out: {
      offer: OfferRecord;
      product?: Product;
      title: string;
      subtitle: string;
      image?: string;
      originalPrice: number;
      promoPrice: number;
      badgeShort: string;
      endsAtFormatted: string;
      isAll: boolean;
    }[] = [];

    for (const p of state.products) {
      const promo = getCatalogPromoForProduct(
        state.offers,
        p.id,
        Math.max(0, Number(p.salePrice) || 0),
        todayPromoDate
      );
      if (!promo) continue;
      const img =
        p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url || p.image || undefined;
      out.push({
        offer: promo.offer,
        product: p,
        title: p.name,
        subtitle: promo.offer.title,
        image: img,
        originalPrice: promo.originalPrice,
        promoPrice: promo.promoPrice,
        badgeShort: promo.badgeShort,
        endsAtFormatted: promo.endsAtFormatted,
        isAll: isOfferAllProducts(promo.offer),
      });
    }
    return out;
  }, [state.products, state.offers, todayPromoDate]);

  const promoProductCount = activeCatalogPromoItems.length;

  const filtered = state.products
    .filter((p) => {
      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (Array.isArray(p.variants) &&
          p.variants.some(
            (v) =>
              v.barcode?.toLowerCase().includes(q) ||
              v.sku?.toLowerCase().includes(q) ||
              v.size?.toLowerCase().includes(q)
          ));
      const productSizes = getProductSizes(p);
      const matchSize =
        sizeFilter === 'ALL' ||
        productSizes.some((sz) => normSize(sz) === normSize(sizeFilter));
      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchPromo =
        promoFilter === 'ALL' ||
        Boolean(
          getCatalogPromoForProduct(
            state.offers,
            p.id,
            Math.max(0, Number(p.salePrice) || 0),
            todayPromoDate
          )
        );
      return matchQ && matchSize && matchStatus && matchPromo;
    })
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

  const saveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    if (editing.id) {
      triggerBackup('Cloud Auto', 'Avant modification');
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === editing.id
            ? {
                ...p,
                ...editing,
                history: [
                  {
                    id: `ph-${Date.now()}`,
                    date: nowTimestamp(),
                    by: currentUser?.name || t('Système', 'النظام', 'System'),
                    action: t('Modifié', 'تم التعديل', 'Updated'),
                    details: `${t('Statut', 'الحالة', 'Status')}: ${translateTerm(editing.status || p.status, language)} · ${t('Prix', 'السعر', 'Price')}: ${editing.salePrice ?? p.salePrice} ${t('DH', 'د.م', 'MAD')}`,
                  },
                  ...p.history,
                ],
              }
            : p
        ),
      }));
      addSecurityLog('Modification Produit', editing.name);
      showToast(t('Produit mis à jour', 'تم تحديث المنتج', 'Product updated'), 'success');
    } else {
      const size = (editing.size || '5L') as ProductSize;
      const defaultImg =
        size === '200L'
          ? '/assets/catalog/cat7_drum_200l.png'
          : size === '5L'
          ? '/assets/catalog/cat4_10w40.png'
          : size === '4L'
          ? '/assets/catalog/cat4_5w30.png'
          : '/assets/catalog/cat3_sae40_5l.png';
      const newP: Product = {
        id: `p-${Date.now()}`,
        sku: editing.sku || `MX-${Date.now().toString().slice(-4)}`,
        barcode: editing.barcode ?? '',
        name: editing.name,
        category: editing.category || 'Huile Moteur',
        size,
        purchasePrice: Number(editing.purchasePrice) || 0,
        salePrice: Number(editing.salePrice) || 0,
        stockShop: Number(editing.stockShop) || 0,
        stockWarehouse: Number(editing.stockWarehouse) || 0,
        stockDamaged: 0,
        isNew: true,
        status: (editing.status || 'Brouillon') as ProductStatus,
        scheduledAt: editing.scheduledAt,
        description: editing.description || '',
        image: editing.image || defaultImg,
        soldThisMonth: 0,
        history: [{ id: `ph-${Date.now()}`, date: nowTimestamp(), by: currentUser?.name || 'Owner', action: t('Créé', 'تم الإنشاء', 'Created'), details: `${t('Statut initial', 'الحالة الأولية', 'Initial status')}: ${translateTerm(editing.status || 'Brouillon', language)}` }],
      };
      setState((prev) => ({ ...prev, products: [newP, ...prev.products] }));
      showToast(t('Nouveau produit ajouté', 'تمت إضافة منتج جديد', 'New product added'), 'success');
    }
    setEditing(null);
  };

  const deleteProduct = (p: Product) => {
    if (!canDeleteProduct) {
      showToast(t('Seul le Gérant (ou rôle autorisé) peut supprimer un produit', 'يمكن للمالك فقط حذف المنتج', 'Only Manager (or authorized role) can delete a product'), 'error');
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    moveProductsToTrash([p], currentUser?.name || t('Utilisateur', 'مستخدم', 'User'));
    setState((prev) => ({ ...prev, products: prev.products.filter((x) => x.id !== p.id) }));
    logTaskActivity('Suppression Produit (Corbeille)', `${currentUser?.name || 'Utilisateur'} a déplacé ${p.name} vers la Corbeille`);
    showToast(
      t(
        `✅ ${p.name} déplacé vers la Corbeille (restaurable dans Paramètres)`,
        `✅ تمسح ${p.name} و مشى لـ Corbeille. تقدر ترجعو من الإعدادات.`,
        `✅ ${p.name} moved to Trash (restore in Settings)`
      ),
      'info'
    );
  };

  const selectedProducts = useMemo(
    () => state.products.filter((p) => selectedIds.includes(p.id)),
    [state.products, selectedIds]
  );

  const visibleIds = filtered.map((p) => p.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleProductSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (visibleIds.length === 0) return;
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const clearSelection = () => setSelectedIds([]);

  useEffect(() => {
    if (
      selectedIds.length === 0 ||
      bulkEditOpen ||
      bulkDeleteOpen ||
      detailProduct ||
      editing ||
      scanOpen ||
      qrProduct ||
      historyProduct ||
      pdfViewerProduct
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedIds.length,
    bulkEditOpen,
    bulkDeleteOpen,
    detailProduct,
    editing,
    scanOpen,
    qrProduct,
    historyProduct,
    pdfViewerProduct,
  ]);

  const handleBulkSell = () => {
    if (!canCreateSale) {
      showToast(
        t('Action non autorisée pour votre rôle', 'غير مسموح بهذا الإجراء لدورك', 'Action not allowed for your role'),
        'error'
      );
      return;
    }
    if (selectedProducts.length === 0) return;
    const payload = selectedProducts.map((p) => ({
      id: p.id,
      size:
        activeCardSize[p.id] ||
        (sizeFilter !== 'ALL' ? sizeFilter : p.size),
    }));
    try {
      sessionStorage.setItem('mx_sales_prefill_ids', JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
    clearSelection();
    setActivePage('sales');
    showToast(
      t(
        `${payload.length} produit(s) envoyé(s) vers Ventes`,
        `تم إرسال ${payload.length} منتج إلى المبيعات`,
        `${payload.length} product(s) sent to Sales`
      ),
      'success'
    );
  };

  const openBulkEditPrice = () => {
    if (!canEditProduct || !canEditPrices) {
      showToast(
        t('Action non autorisée pour votre rôle', 'غير مسموح بهذا الإجراء لدورك', 'Action not allowed for your role'),
        'error'
      );
      return;
    }
    if (selectedProducts.length === 0) return;
    setBulkPriceInput(
      selectedProducts.length === 1 ? String(selectedProducts[0].salePrice || '') : ''
    );
    setBulkApplyAllVariants(false);
    setBulkEditOpen(true);
  };

  const handleBulkPriceSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditProduct || !canEditPrices) return;
    const parsed = Number(bulkPriceInput.replace(',', '.').trim());
    if (!Number.isFinite(parsed) || parsed < 0 || bulkPriceInput.trim() === '') {
      showToast(
        t('Veuillez saisir un prix valide (>= 0 DH)', 'يرجى إدخال سعر صالح', 'Please enter a valid price (>= 0 MAD)'),
        'error'
      );
      return;
    }
    const targetIds = new Set(selectedIds);
    const count = selectedProducts.length;
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (!targetIds.has(p.id)) return p;
        const updatedVariants = Array.isArray(p.variants)
          ? p.variants.map((v) =>
              bulkApplyAllVariants || normSize(v.size) === normSize(p.size)
                ? { ...v, price: parsed }
                : v
            )
          : p.variants;
        return {
          ...p,
          salePrice: parsed,
          variants: updatedVariants,
          history: [
            {
              id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              date: nowTimestamp(),
              by: currentUser?.name || t('Système', 'النظام', 'System'),
              action: t('Modification prix (lot)', 'تعديل السعر (مجموعة)', 'Bulk price update'),
              details: `${t('Nouveau prix', 'السعر الجديد', 'New price')}: ${parsed} ${t('DH', 'د.م', 'MAD')}`,
            },
            ...p.history,
          ],
        };
      }),
    }));
    logTaskActivity(
      'Modification Prix (Lot)',
      `${currentUser?.name || 'Utilisateur'} a modifié le prix de ${count} produit(s) → ${parsed} DH`
    );
    addSecurityLog('Modification Prix Lot', `${count} produit(s) → ${parsed} DH`);
    setBulkEditOpen(false);
    setBulkPriceInput('');
    clearSelection();
    showToast(
      t(
        `Prix mis à jour pour ${count} produit(s) : ${parsed} DH`,
        `تم تحديث السعر لـ ${count} منتج: ${parsed} درهم`,
        `Price updated for ${count} product(s): ${parsed} MAD`
      ),
      'success'
    );
  };

  const handleBulkDuplicate = () => {
    if (!canCreateProduct) {
      showToast(
        t('Action non autorisée pour votre rôle', 'غير مسموح بهذا الإجراء لدورك', 'Action not allowed for your role'),
        'error'
      );
      return;
    }
    if (selectedProducts.length === 0) return;
    const stamp = Date.now();
    const copies: Product[] = selectedProducts.map((p, idx) => {
      const newId = `p-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      const clonedVariants = Array.isArray(p.variants)
        ? p.variants.map((v, vIdx) => ({
            ...v,
            id: `${newId}-v-${vIdx}`,
          }))
        : undefined;
      const clonedImages = Array.isArray(p.images)
        ? p.images.map((img, iIdx) => ({
            ...img,
            id: `${newId}-img-${iIdx}`,
          }))
        : undefined;
      return {
        ...p,
        id: newId,
        sku: p.sku ? `${p.sku}-COPY` : `MX-${String(stamp + idx).slice(-5)}`,
        barcode: '',
        name: `${p.name} (copie)`,
        isNew: true,
        soldThisMonth: 0,
        variants: clonedVariants,
        images: clonedImages,
        history: [
          {
            id: `ph-${stamp}-${idx}`,
            date: nowTimestamp(),
            by: currentUser?.name || t('Système', 'النظام', 'System'),
            action: t('Dupliqué', 'تم النسخ', 'Duplicated'),
            details: `${t('Copie de', 'نسخة من', 'Copy of')} ${p.name}`,
          },
        ],
      };
    });
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      products: [...copies, ...prev.products],
    }));
    logTaskActivity(
      'Duplication Produits (Lot)',
      `${currentUser?.name || 'Utilisateur'} a dupliqué ${copies.length} produit(s)`
    );
    clearSelection();
    showToast(
      t(
        `${copies.length} produit(s) dupliqué(s) avec succès`,
        `تم نسخ ${copies.length} منتج بنجاح`,
        `${copies.length} product(s) duplicated successfully`
      ),
      'success'
    );
  };

  const handleBulkExportCsv = () => {
    if (selectedProducts.length === 0) return;
    const csvCell = (val: unknown) => {
      const s = String(val ?? '').replace(/\r?\n/g, ' ');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers: string[] = [
      'SKU',
      'Code-barres',
      'Nom',
      'Catégorie',
      'Taille',
      'Stock Boutique',
      'Stock Dépôt',
      'Stock Total',
    ];
    if (showPurchasePrice) headers.push('Prix Achat (DH)');
    if (showSalePrice) headers.push('Prix Vente (DH)');
    headers.push('Statut');

    const rows = selectedProducts.map((p) => {
      const vRows = getProductVariantRows(p);
      const totalStock = vRows.reduce((acc, v) => acc + Math.max(0, Number(v.stock) || 0), 0);
      const cols: (string | number)[] = [
        p.sku || '',
        p.barcode || '',
        p.name || '',
        p.category || '',
        vRows.length > 1 ? vRows.map((v) => v.size).join(' / ') : p.size || '',
        Number(p.stockShop) || 0,
        Number(p.stockWarehouse) || 0,
        totalStock,
      ];
      if (showPurchasePrice) cols.push(Number(p.purchasePrice) || 0);
      if (showSalePrice) cols.push(Number(p.salePrice) || 0);
      cols.push(p.status || '');
      return cols.map(csvCell).join(';');
    });

    const csvContent = `\uFEFF${headers.map(csvCell).join(';')}\r\n${rows.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `produits-belhaj-sud-${todayDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(
      t(
        `${selectedProducts.length} produit(s) exporté(s) en CSV`,
        `تم تصدير ${selectedProducts.length} منتج بصيغة CSV`,
        `${selectedProducts.length} product(s) exported to CSV`
      ),
      'success'
    );
  };

  const handleBulkDeleteConfirm = () => {
    if (!canDeleteProduct) {
      setBulkDeleteOpen(false);
      showToast(
        t('Seul le Gérant (ou rôle autorisé) peut supprimer des produits', 'يمكن للمالك فقط حذف المنتجات', 'Only Manager (or authorized role) can delete products'),
        'error'
      );
      return;
    }
    const targetIds = new Set(selectedIds);
    const toTrash = selectedProducts;
    const count = toTrash.length;
    if (count === 0) {
      setBulkDeleteOpen(false);
      return;
    }
    triggerBackup('Cloud Auto', 'Avant modification');
    moveProductsToTrash(toTrash, currentUser?.name || t('Utilisateur', 'مستخدم', 'User'));
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => !targetIds.has(p.id)),
    }));
    logTaskActivity(
      'Suppression Produits (Corbeille)',
      `${currentUser?.name || 'Utilisateur'} a déplacé ${count} produit(s) vers la Corbeille`
    );
    setBulkDeleteOpen(false);
    clearSelection();
    showToast(
      t(
        `✅ ${count} produit(s) déplacé(s) vers la Corbeille. Restaurables depuis Paramètres > Corbeille.`,
        `✅ تمسحو ${count} منتوج و مشاو لـ Corbeille. تقدر ترجعهم من الإعدادات.`,
        `✅ ${count} product(s) moved to Trash. Restore from Settings > Trash.`
      ),
      'info'
    );
  };

  const extractViscosity = (p: Product) => {
    const match = p.name.match(/\b(\d+W-\d+|SAE\s*\d+|HD\s*\d+|ISO\s*VG|DEX-VI|EP-?\d|MP\d)\b/i);
    if (match) return match[1].toUpperCase();
    return p.gradeType || p.size;
  };

  const getContainerLabel = (size: string) => {
    const s = normSize(size);
    if (s === '200L' || s === '180KGS') return t('Fût', 'برميل', 'Drum');
    if (s === '500GM' || s === '1KGS') return t('Pot', 'علبة', 'Jar');
    if (s === '5KGS' || s === '15KGS') return t('Seau', 'دلو', 'Pail');
    return t('Bidon', 'عبوة', 'Can');
  };

  const buildInfoLine = (p: Product, activeSize: string = p.size) => {
    const parts: string[] = [activeSize, getContainerLabel(activeSize)];
    if (p.specs) {
      const apiMatch = p.specs.match(/API\s+[A-Z0-9/\-]+/i);
      const aceaMatch = p.specs.match(/ACEA\s+[A-Z0-9/\-]+/i);
      const normParts = [apiMatch?.[0], aceaMatch?.[0]].filter(Boolean);
      if (normParts.length > 0) {
        parts.push(normParts.join(' / '));
      } else {
        parts.push(p.specs.split(',')[0].trim());
      }
    } else if (p.gradeType) {
      parts.push(p.gradeType);
    }
    return parts.join(' • ');
  };

  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');
  const unitShort = t('u.', 'وحدة', 'u.');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Produits', 'المنتجات', 'Products')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {t(
              'Brouillon · Caché · Affiché (Site 1) · Programmé (ex. Samedi 10:00)',
              'مسودة · مخفي · معروض (الموقع 1) · مجدول (مثال: السبت 10:00)',
              'Draft · Hidden · Published (Website) · Scheduled (e.g. Saturday 10:00)'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => setPrintListOpen(true)}
            className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-[#0F2A4A]" /> {t('Imprimer la liste', 'طباعة القائمة', 'Print list')}
          </button>
          <button onClick={() => setScanOpen(true)} className="mx-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
            <ScanBarcode className="w-4 h-4 text-[#1A3A7A]" /> {t('Scanner', 'مسح الباركود', 'Scan')}
          </button>
          {canCreateProduct && (
            <button
              onClick={() => setEditing({ size: '5L', status: 'Brouillon', category: 'Huile Moteur', purchasePrice: 0, salePrice: 0 })}
              className="mx-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {t('Ajouter', 'إضافة', 'Add')}
            </button>
          )}
        </div>
      </div>

      {/* Current Offers Banner Section */}
      {activeCatalogPromoItems.length > 0 && (
        <section className="rounded-[20px] border border-[#FF7A00]/35 bg-gradient-to-r from-[#FFF7EE] via-white to-[#FFF4E8] dark:from-[#FF7A00]/15 dark:via-[#163063] dark:to-[#FF7A00]/10 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#0F2A4A] dark:text-white leading-tight">
                  🔥 العروض الحالية
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-300">
                  {activeCatalogPromoItems.length} {activeCatalogPromoItems.length > 1 ? 'produits en promotion active' : 'produit en promotion active'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPromoFilter((prev) => (prev === 'PROMO' ? 'ALL' : 'PROMO'))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                promoFilter === 'PROMO'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#FF7A00] hover:bg-[#EA6B00] text-white'
              }`}
            >
              {promoFilter === 'PROMO' ? 'عرض الكل' : 'العروض فقط 🔥'}
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1">
            {activeCatalogPromoItems.slice(0, 8).map((item, idx) => (
              <div
                key={`${item.offer.id}-${item.product?.id || idx}`}
                className="min-w-[260px] max-w-[300px] shrink-0 rounded-2xl bg-white dark:bg-[#0F2A4A]/60 border border-[#FF7A00]/25 p-3 flex items-center gap-3 shadow-xs"
              >
                <div className="w-16 h-16 rounded-xl bg-[#F8FAFC] border border-[#E8ECF1] flex items-center justify-center shrink-0 overflow-hidden relative">
                  {item.image ? (
                    <ProductImage src={item.image} alt={item.title} className="w-full h-full object-contain p-1" />
                  ) : (
                    <Gift className="w-7 h-7 text-[#FF7A00]" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded-md bg-[#FF7A00] text-white text-[10px] font-black leading-none shrink-0" dir="ltr">
                      {item.badgeShort}
                    </span>
                    <span className="text-[11px] font-bold text-[#0F2A4A] dark:text-white truncate">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5 tabular-nums text-xs">
                    <span className="text-[#94A3B8] line-through font-medium">
                      {formatOfferAmount(item.originalPrice)} DH
                    </span>
                    <span className="text-emerald-600 font-black">
                      {formatOfferAmount(item.promoPrice)} DH
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#64748B] truncate">
                      Jusqu&apos;au {item.endsAtFormatted}
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewingOffer({ offer: item.offer, productImage: item.image })}
                      className="text-[11px] font-extrabold text-[#FF7A00] hover:underline shrink-0 cursor-pointer"
                    >
                      Voir l&apos;offre
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="mx-card p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Chercher nom, SKU ou code-barres...', 'ابحث بالاسم أو SKU أو الباركود...', 'Search name, SKU or barcode...')}
              className="mx-input w-full ps-10 pe-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPromoFilter('ALL')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                promoFilter === 'ALL'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#F2F6FC] text-[#0F2A4A] hover:bg-[#E2EAF4]'
              }`}
            >
              الكل ({state.products.length})
            </button>
            <button
              type="button"
              onClick={() => setPromoFilter('PROMO')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                promoFilter === 'PROMO'
                  ? 'bg-[#FF7A00] text-white shadow-xs'
                  : 'bg-[#FFF4E8] text-[#C25A00] border border-[#FF7A00]/30 hover:bg-[#FFE6CC]'
              }`}
            >
              <span>العروض فقط 🔥</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums ${promoFilter === 'PROMO' ? 'bg-white/25 text-white' : 'bg-[#FF7A00]/15 text-[#C25A00]'}`}>
                {promoProductCount}
              </span>
            </button>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ProductStatus)}
            className="mx-input px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">{t('Tous statuts', 'جميع الحالات', 'All statuses')}</option>
            <option value="Affiché">{t('Affiché (Site 1)', 'معروض (الموقع 1)', 'Published (Website)')}</option>
            <option value="Caché">{t('Caché', 'مخفي', 'Hidden')}</option>
            <option value="Brouillon">{t('Brouillon', 'مسودة', 'Draft')}</option>
            <option value="Programmé">{t('Programmé', 'مجدول', 'Scheduled')}</option>
          </select>
        </div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['ALL', '1L', '1.8L', '4L', '5L', '20L', '200L', '500GM', '1KGS', '5KGS', '15KGS', '180KGS'] as const).map((sz) => (
              <button
                key={sz}
                onClick={() => {
                  setSizeFilter(sz);
                  setActiveCardSize({});
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${ sizeFilter === sz ? 'bg-[#FF7A00] text-white' : 'bg-[#F2F6FC] text-[#000000] hover:bg-[#E2EAF4]' }`}
              >
                {sz === 'ALL' ? t('Toutes tailles', 'جميع الأحجام', 'All sizes') : sz}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setFocusTarget({ page: 'settings', query: 'trash' });
                  setActivePage('settings');
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                  trashCount > 0
                    ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                    : 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-red-300 hover:text-red-600'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('Corbeille', 'Corbeille', 'Trash')}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black tabular-nums leading-none ${trashCount > 0 ? 'bg-red-600 text-white' : 'bg-[#E2E8F0] text-[#475569]'}`}>
                  {trashCount}
                </span>
              </button>
            )}
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                  allVisibleSelected
                    ? 'bg-[#FF7A00] text-white border-[#FF7A00]'
                    : 'bg-white text-[#0F2A4A] border-[#CBD5E1] hover:border-[#FF7A00] hover:text-[#FF7A00]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {allVisibleSelected
                    ? t('Tout désélectionner', 'إلغاء تحديد الكل', 'Deselect all')
                    : `${t('Tout sélectionner', 'تحديد الكل', 'Select all')} (${filtered.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-[18px] border border-[#E8ECF1] py-16 px-6 text-center shadow-[0_4px_20px_-8px_rgba(15,42,74,0.08)] space-y-4">
          <div className="text-[16px] font-semibold text-[#0F2A4A]">
            {state.products.length === 0
              ? t(
                  'Aucun produit - Ajoute ton premier produit',
                  'لا يوجد أي منتج - أضف أول منتج لك',
                  'No products - Add your first product'
                )
              : t('Aucun produit trouvé', 'لم يتم العثور على أي منتج', 'No products found')}
          </div>
          {state.products.length === 0 && canCreateProduct && (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  size: '5L',
                  status: 'Affiché',
                  category: 'Huile Moteur',
                  purchasePrice: 0,
                  salePrice: 0,
                })
              }
              className="mx-btn-primary px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Ajouter un produit', 'إضافة منتج', 'Add product')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 ${selectedProducts.length > 0 ? 'pb-24' : ''}`}>
          {filtered.map((p) => {
            const variantRows = getProductVariantRows(p);
            const cardImages = Array.isArray(p.images) ? p.images : [];
            const manualSz = activeCardSize[p.id];
            const effectiveSize =
              (manualSz && variantRows.find((v) => normSize(v.size) === normSize(manualSz))?.size) ||
              (sizeFilter !== 'ALL' &&
                variantRows.find((v) => normSize(v.size) === normSize(sizeFilter))?.size) ||
              variantRows[0]?.size ||
              p.size;

            const activeVariant = variantRows.find(
              (v) => normSize(v.size) === normSize(effectiveSize)
            );
            const activeImgObj =
              cardImages.find((img) => normSize(img.size) === normSize(effectiveSize)) ||
              cardImages.find((img) => img.isPrimary) ||
              cardImages[0];
            const displayImage = activeImgObj?.url || activeVariant?.image || p.image;

            const totalAllVariantsStock = variantRows.reduce(
              (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
              0
            );
            const filteredVariant =
              sizeFilter !== 'ALL'
                ? variantRows.find((v) => normSize(v.size) === normSize(sizeFilter))
                : undefined;
            const badgeStock = filteredVariant
              ? Math.max(0, Number(filteredVariant.stock) || 0)
              : totalAllVariantsStock;

            const stockBadge =
              badgeStock === 0
                ? {
                    label: t('Rupture', 'نفد المخزون', 'Out of stock'),
                    cls: 'bg-red-50 text-red-700 border border-red-200',
                  }
                : badgeStock > 10
                  ? {
                      label: t('En Stock', 'متوفر', 'In Stock'),
                      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                    }
                  : {
                      label: t('Stock Faible', 'مخزون منخفض', 'Low Stock'),
                      cls: 'bg-orange-50 text-[#FF7A00] border border-orange-200',
                    };
            const viscosity = extractViscosity(p);
            const infoLine =
              variantRows.length > 1
                ? `${variantRows.map((v) => v.size).join(' / ')} • ${p.gradeType || p.category}`
                : buildInfoLine(p, effectiveSize);

            const cardPromo = getBestCatalogPromo(p, activeVariant?.price || p.salePrice);
            const isCardChecked = selectedIds.includes(p.id);

            return (
              <div
                key={p.id}
                {...getSelectionGestureProps({
                  onToggle: () => toggleProductSelection(p.id),
                  hasSelection: selectedIds.length > 0,
                })}
                className={`group min-w-0 bg-white rounded-[18px] overflow-hidden flex flex-col shadow-[0_4px_20px_-8px_rgba(15,42,74,0.08),0_1px_4px_rgba(15,42,74,0.04)] hover:-translate-y-1 hover:shadow-[0_14px_30px_-10px_rgba(15,42,74,0.16),0_4px_10px_rgba(15,42,74,0.06)] transition-all duration-200 ease-out border ${
                  isCardChecked
                    ? '!border-[#FF7A00] !ring-2 !ring-[#FF7A00]'
                    : cardPromo
                      ? 'border-[#FF7A00]/60'
                      : 'border-[#E8ECF1]'
                }`}
              >
                {/* Top image area */}
                <div className="relative h-[165px] w-full bg-[#F7F8FA] p-4 flex items-center justify-center">
                  <button
                    type="button"
                    data-card-open="true"
                    onClick={() => {
                      setDetailSize(effectiveSize);
                      setDetailProduct(p);
                    }}
                    className="w-full h-full flex items-center justify-center cursor-pointer"
                  >
                    <ProductImage src={displayImage} alt={p.name} className="w-auto h-auto max-h-full max-w-full object-contain" />
                  </button>
                  {/* Multi-select checkbox (visible only in Selection Mode) */}
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleProductSelection(p.id);
                      }}
                      aria-label={
                        isCardChecked
                          ? t(`Désélectionner ${p.name}`, `إلغاء تحديد ${p.name}`, `Deselect ${p.name}`)
                          : t(`Sélectionner ${p.name}`, `تحديد ${p.name}`, `Select ${p.name}`)
                      }
                      aria-pressed={isCardChecked}
                      title={isCardChecked ? t('Désélectionner', 'إلغاء التحديد', 'Deselect') : t('Sélectionner', 'تحديد', 'Select')}
                      className={`absolute top-2.5 left-2.5 z-10 w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-all cursor-pointer ${
                        isCardChecked
                          ? 'bg-[#FF7A00] border-[#FF7A00] text-white shadow-md scale-105'
                          : 'bg-white/95 border-[#CBD5E1] text-transparent hover:border-[#FF7A00] hover:text-[#FF7A00]/50 shadow-xs'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </button>
                  )}
                  {cardPromo ? (
                    <>
                      <span
                        title={cardPromo.offer.title}
                        className={`absolute top-3 px-2 py-1 rounded-full bg-[#FF7A00] text-white text-[10px] font-black shadow-xs inline-flex items-center gap-1 pointer-events-none transition-all ${
                          selectedIds.length > 0 ? 'left-11' : 'left-3'
                        }`}
                        dir="ltr"
                      >
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>{cardPromo.badgeShort} PROMO</span>
                      </span>
                      <span className="absolute bottom-2 end-3 px-2 py-0.5 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] text-[10px] font-bold uppercase max-w-[55%] truncate pointer-events-none">
                        {p.category}
                      </span>
                    </>
                  ) : (
                    <span className="absolute top-3 left-11 px-2 py-1 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] text-[10px] font-bold uppercase max-w-[46%] truncate pointer-events-none">
                      {p.category}
                    </span>
                  )}
                  <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap pointer-events-none ${stockBadge.cls}`}>
                    {stockBadge.label}
                  </span>
                  {variantRows.length > 1 && (
                    <span className="absolute bottom-2 start-3 px-2 py-0.5 rounded-full bg-[#0F2A4A]/85 text-white text-[10px] font-bold pointer-events-none">
                      {variantRows.length} {t('tailles', 'أحجام', 'sizes')}
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSize(effectiveSize);
                      setDetailProduct(p);
                    }}
                    className="text-start cursor-pointer"
                  >
                    <h3 className="text-[16px] font-bold text-[#0F2A4A] truncate leading-snug" title={p.name}>
                      {p.name}
                    </h3>
                    <div className="text-[15px] font-bold text-[#0F2A4A]/80 mt-0.5">
                      {viscosity}
                    </div>
                    <div className="text-[12px] text-[#64748B] truncate mt-0.5" title={infoLine}>
                      {infoLine}
                    </div>
                  </button>

                  {cardPromo && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FFF4E8] border border-[#FF7A00]/30 text-[11px]">
                      <span className="font-bold text-[#C25A00] truncate">
                        🎁 {cardPromo.offer.title} · Jusqu&apos;au {cardPromo.endsAtFormatted}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingOffer({ offer: cardPromo.offer, productImage: displayImage })}
                        className="font-extrabold text-[#FF7A00] hover:underline shrink-0 cursor-pointer"
                      >
                        Voir
                      </button>
                    </div>
                  )}

                  <div className="border-t border-[#E8ECF1] my-3" />

                  {/* ALL Variants list (visible simultaneously on card) */}
                  <div className="space-y-1.5 flex-1">
                    {variantRows.map((v) => {
                      const isMatchFilter =
                        sizeFilter !== 'ALL' && normSize(v.size) === normSize(sizeFilter);
                      const isSelected = normSize(effectiveSize) === normSize(v.size);
                      const vStock = Math.max(0, Number(v.stock) || 0);
                      const vPrice = Math.max(0, Number(v.price) || 0);
                      const vPromo = vPrice > 0 ? getBestCatalogPromo(p, vPrice) : null;
                      const vStockCls =
                        vStock === 0
                          ? 'text-red-600 bg-red-50 border-red-200'
                          : vStock > 10
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : 'text-[#C2410C] bg-orange-50 border-orange-200';

                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setActiveCardSize((prev) => ({ ...prev, [p.id]: v.size }))}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-start transition-colors cursor-pointer ${
                            isMatchFilter || (variantRows.length > 1 && isSelected)
                              ? 'bg-[#FF7A00]/[0.07] border-[#FF7A00]/60'
                              : 'bg-[#F8FAFD] border-[#E8ECF1] hover:border-[#0F2A4A]/30'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                                isMatchFilter || (variantRows.length > 1 && isSelected)
                                  ? 'bg-[#FF7A00] text-white'
                                  : 'bg-[#0F2A4A] text-white'
                              }`}
                            >
                              {v.size}
                            </span>
                            {!showSalePrice ? (
                              <span className="text-[11px] font-semibold text-[#64748B]">
                                {t('Quantité', 'الكمية', 'Qty')}
                              </span>
                            ) : vPromo ? (
                              <div className="flex flex-col min-w-0 leading-tight tabular-nums">
                                <div className="flex items-baseline gap-1.5 flex-wrap">
                                  <span className="text-[11px] text-[#94A3B8] line-through font-medium">
                                    {formatMAD(vPromo.originalPrice)}
                                  </span>
                                  <span className="text-[13px] font-black text-emerald-600">
                                    {formatMAD(vPromo.promoPrice)}
                                  </span>
                                </div>
                                <span className="text-[10px] text-[#64748B] font-medium">
                                  Jusqu&apos;au {vPromo.endsAtFormatted}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[13px] font-bold text-[#FF7A00] tabular-nums truncate">
                                {vPrice > 0 ? formatMAD(vPrice) : '—'}
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold tabular-nums shrink-0 ${vStockCls}`}
                          >
                            {t('Stock', 'مخزون', 'Stock')} {vStock}
                          </span>
                        </button>
                      );
                    })}
                    {variantRows.length > 1 && (
                      <div className="flex items-center justify-between px-1 pt-0.5 text-[11px] text-[#64748B]">
                        <span>{t('Stock total', 'المخزون الإجمالي', 'Total stock')}</span>
                        <span className="font-bold text-[#0F2A4A] tabular-nums">
                          {totalAllVariantsStock} {unitShort}
                        </span>
                      </div>
                    )}
                    {showPurchasePrice && activeVariant && (activeVariant.purchasePrice || 0) > 0 && (
                      <div className="px-1 text-[11px] text-[#64748B] tabular-nums">
                        {t('Prix Achat', 'سعر الشراء', 'Cost')} ({activeVariant.size}):{' '}
                        {formatMAD(activeVariant.purchasePrice || 0)}
                      </div>
                    )}
                  </div>

                  {/* Buttons Row */}
                  <div className="space-y-2 mt-4 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailSize(effectiveSize);
                        setDetailProduct(p);
                      }}
                      className="w-full py-2 rounded-[12px] bg-[#0F2A4A] hover:bg-[#163B66] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                    </button>
                    <div className="flex items-center gap-2">
                      {canEditProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(p);
                          }}
                          className="flex-1 py-2 rounded-[12px] bg-white border border-[#0F2A4A] text-[#0F2A4A] hover:bg-[#0F2A4A]/5 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {t('Modifier', 'تعديل', 'Edit')}
                        </button>
                      )}
                      {canCreateSale && (
                        <button
                          type="button"
                          onClick={() => setActivePage('sales')}
                          className="flex-1 py-2 rounded-[12px] bg-[#FF7A00] hover:bg-[#E86E00] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {t('Vendre', 'بيع', 'Sell')}
                        </button>
                      )}
                      {canDeleteProduct && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProd(p)}
                          title={t('Supprimer', 'حذف', 'Delete')}
                          aria-label={`Supprimer ${p.name}`}
                          className="p-2 rounded-[12px] border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Product Detail Popup (SKU, Packs, Grades, Normes, QR, History, Delete) */}
      {detailProduct && (
        <ModalPortal
          onClose={() => setDetailProduct(null)}
          ariaLabel={detailProduct.name}
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
          >
            {/* Sticky Top Header with always-visible 40x40px X button */}
            <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/[0.08] text-[#0F2A4A] dark:bg-white/15 dark:text-white text-[11px] font-bold uppercase mb-1">
                  {detailProduct.category}
                </span>
                <h3 className="text-[17px] sm:text-[18px] font-bold text-[#0F2A4A] dark:text-white leading-snug break-words">
                  {detailProduct.name}
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setDetailProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">

            {(() => {
              const dImgs = Array.isArray(detailProduct.images) ? detailProduct.images : [];
              const dVariantRows = getProductVariantRows(detailProduct);
              const dSizes = dVariantRows.map((v) => v.size);
              const dActiveSize =
                (detailSize && dSizes.find((sz) => normSize(sz) === normSize(detailSize))) ||
                dSizes[0] ||
                detailProduct.size;
              const dVariant = dVariantRows.find(
                (v) => normSize(v.size) === normSize(dActiveSize)
              );
              const dActive =
                dImgs.find((i) => normSize(i.size) === normSize(dActiveSize)) ||
                dImgs.find((i) => i.isPrimary) ||
                dImgs[0];
              const dSrc = dActive?.url || dVariant?.image || detailProduct.image;
              const dTotalStock = dVariantRows.reduce(
                (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
                0
              );
              const dPromo = getBestCatalogPromo(detailProduct, dVariant?.price || detailProduct.salePrice);

              return (
                <>
                  {dPromo && (
                    <div className="rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#F59E0B] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                      <div className="text-xs sm:text-[13px] font-extrabold leading-snug">
                        🎁 Offre active : {dPromo.badgeShort} jusqu&apos;au {dPromo.endsAtFormatted} — {dPromo.offer.title}
                        {dPromo.isClientTargeted && dPromo.offer.targetClientName && (
                          <span className="ms-1.5 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                            Client : {dPromo.offer.targetClientName}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewingOffer({ offer: dPromo.offer, productImage: dSrc })}
                        className="px-3 py-1.5 rounded-lg bg-white text-[#C25A00] text-[11px] font-black hover:bg-orange-50 shrink-0 cursor-pointer"
                      >
                        Voir l&apos;offre
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="h-[180px] rounded-2xl bg-[#F7F8FA] p-4 flex items-center justify-center relative">
                      <ProductImage src={dSrc} alt={detailProduct.name} className="w-auto h-auto max-h-full max-w-full object-contain" />
                      {dActiveSize && (
                        <span className="absolute top-2.5 end-2.5 px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] text-[10px] font-bold">
                          {dActiveSize}
                        </span>
                      )}
                    </div>
                    {dSizes.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 justify-center">
                        {dSizes.map((sz) => {
                          const isSel = normSize(dActiveSize) === normSize(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setDetailSize(sz)}
                              className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                                isSel
                                  ? 'bg-[#FF7A00] text-white'
                                  : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E2E8F0]'
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* ALL Variants Section */}
                  <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#0F2A4A]/[0.05] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F2A4A] text-xs">
                        {t('Variantes & Tailles', 'الأحجام والمتغيرات', 'Variants & Sizes')} ({dVariantRows.length})
                      </span>
                      <span className="text-[11px] font-bold text-[#0F2A4A] tabular-nums">
                        {t('Total stock', 'إجمالي المخزون', 'Total stock')}: {dTotalStock} {unitShort}
                      </span>
                    </div>

                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="border-b border-[#E8ECF1] text-[#64748B]">
                            <th className="px-3 py-2 text-start font-bold">{t('Taille', 'الحجم', 'Size')}</th>
                            <th className="px-3 py-2 text-start font-bold">SKU</th>
                            <th className="px-3 py-2 text-start font-bold">EAN</th>
                            <th className="px-3 py-2 text-end font-bold">{t('Prix Vente', 'سعر البيع', 'Price')}</th>
                            <th className="px-3 py-2 text-end font-bold">{t('Stock', 'المخزون', 'Stock')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dVariantRows.map((v) => {
                            const isSel = normSize(dActiveSize) === normSize(v.size);
                            const vStock = Math.max(0, Number(v.stock) || 0);
                            return (
                              <tr
                                key={v.id}
                                onClick={() => setDetailSize(v.size)}
                                className={`border-b border-[#EEF2F6] last:border-0 cursor-pointer transition-colors ${
                                  isSel ? 'bg-[#FF7A00]/[0.07]' : 'hover:bg-white'
                                }`}
                              >
                                <td className="px-3 py-2.5">
                                  <span className="px-2 py-0.5 rounded-md bg-[#0F2A4A] text-white font-bold">
                                    {v.size}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 font-medium text-[#0F2A4A] tabular-nums">
                                  {v.sku || detailProduct.sku || '—'}
                                </td>
                                <td className="px-3 py-2.5 text-[#475569] tabular-nums">
                                  {v.barcode || detailProduct.barcode || toComplete}
                                </td>
                                <td className="px-3 py-2.5 text-end font-bold tabular-nums">
                                  {(() => {
                                    const vp = v.price > 0 ? getBestCatalogPromo(detailProduct, v.price) : null;
                                    if (vp) {
                                      return (
                                        <div className="flex flex-col items-end leading-tight">
                                          <span className="text-[10px] text-[#94A3B8] line-through font-medium">
                                            {formatMAD(vp.originalPrice)}
                                          </span>
                                          <span className="text-emerald-600 font-black">
                                            {formatMAD(vp.promoPrice)}
                                          </span>
                                        </div>
                                      );
                                    }
                                    return (
                                      <span className="text-[#FF7A00]">
                                        {v.price > 0 ? formatMAD(v.price) : '—'}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="px-3 py-2.5 text-end tabular-nums">
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-bold ${
                                      vStock === 0
                                        ? 'bg-red-50 text-red-600'
                                        : vStock > 10
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-orange-50 text-[#C2410C]'
                                    }`}
                                  >
                                    {vStock} {unitShort}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile cards */}
                    <div className="sm:hidden divide-y divide-[#E8ECF1]">
                      {dVariantRows.map((v) => {
                        const isSel = normSize(dActiveSize) === normSize(v.size);
                        const vStock = Math.max(0, Number(v.stock) || 0);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setDetailSize(v.size)}
                            className={`w-full p-3 text-start space-y-1.5 ${
                              isSel ? 'bg-[#FF7A00]/[0.07]' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-[#0F2A4A] text-white font-bold">
                                  {v.size}
                                </span>
                                {(() => {
                                  const vp = v.price > 0 ? getBestCatalogPromo(detailProduct, v.price) : null;
                                  if (vp) {
                                    return (
                                      <span className="inline-flex items-baseline gap-1.5 tabular-nums">
                                        <span className="text-[10px] text-[#94A3B8] line-through font-medium">
                                          {formatMAD(vp.originalPrice)}
                                        </span>
                                        <span className="font-black text-emerald-600">
                                          {formatMAD(vp.promoPrice)}
                                        </span>
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className="font-bold text-[#FF7A00] tabular-nums">
                                      {v.price > 0 ? formatMAD(v.price) : '—'}
                                    </span>
                                  );
                                })()}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold tabular-nums ${
                                  vStock === 0
                                    ? 'bg-red-50 text-red-600'
                                    : vStock > 10
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-orange-50 text-[#C2410C]'
                                }`}
                              >
                                {vStock} {unitShort}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] text-[#64748B] tabular-nums">
                              <span>SKU: <strong className="text-[#0F2A4A]">{v.sku || detailProduct.sku || '—'}</strong></span>
                              <span>EAN: <strong className="text-[#0F2A4A]">{v.barcode || detailProduct.barcode || toComplete}</strong></span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 bg-[#F8FAFD] border border-[#E8ECF1] rounded-xl p-3.5">
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Nom du produit', 'اسم المنتج', 'Product Name')}</div>
                      <div className="font-bold text-[#0F2A4A]">{detailProduct.name}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Marque', 'العلامة التجارية', 'Brand')}</div>
                      <div className="font-semibold text-[#0F2A4A]">{detailProduct.brand || 'MOTORXIA'}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Catégorie', 'الفئة', 'Category')}</div>
                      <div className="font-semibold text-[#0F2A4A]">{detailProduct.category}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B] font-medium">{t('Statut', 'الحالة', 'Status')}</div>
                      <div className="font-semibold text-[#0F2A4A]">
                        {translateTerm(detailProduct.status, language)}
                        {detailProduct.status === 'Programmé' && detailProduct.scheduledAt ? ` (${detailProduct.scheduledAt})` : ''}
                      </div>
                    </div>
                    {detailProduct.availablePacks && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Packs', 'العبوات', 'Packs')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.availablePacks}</div>
                      </div>
                    )}
                    {detailProduct.viscosityGrades && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Grades', 'درجات اللزوجة', 'Grades')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.viscosityGrades}</div>
                      </div>
                    )}
                    {detailProduct.specs && (
                      <div className="col-span-2">
                        <div className="text-[#64748B] font-medium">{t('Normes', 'المعايير', 'Specs')}</div>
                        <div className="font-semibold text-[#0F2A4A]">{detailProduct.specs}</div>
                      </div>
                    )}
                    <div className="col-span-2">
                      <div className="text-[#64748B] font-medium">{t('Stock Magasin / Dépôt', 'المخزون متجر / مستودع', 'Shop / Depot Stock')}</div>
                      <div className="font-semibold text-[#0F2A4A] tabular-nums">
                        {detailProduct.stockShop} / {detailProduct.stockWarehouse} {unitShort}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="rounded-xl border border-[#E8ECF1] bg-white p-3.5 space-y-1">
              <div className="text-[11px] font-bold text-[#64748B]">{t('Description', 'الوصف', 'Description')}</div>
              <p className="text-xs text-[#334155] leading-relaxed whitespace-pre-wrap">
                {getProductDescription(detailProduct, language) || '—'}
              </p>
            </div>

            {/* Dedicated Fiche Technique section inside Admin Product Detail */}
            {detailProduct.techSheetUrl && (isOwner || detailProduct.techSheetVisibility !== 'hidden') && (() => {
              const vis = detailProduct.techSheetVisibility || 'internal';
              return (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#FF7A00] shrink-0" />
                      <span className="font-bold text-[#0F2A4A] text-xs truncate">
                        Fiche Technique
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
                        vis === 'public'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : vis === 'hidden'
                            ? 'bg-slate-100 text-slate-600 border border-slate-200'
                            : 'bg-orange-50 text-[#FF7A00] border border-orange-200'
                      }`}
                    >
                      {vis === 'public' ? (
                        <>
                          <Globe className="w-3 h-3" /> Public
                        </>
                      ) : vis === 'hidden' ? (
                        <>
                          <EyeOff className="w-3 h-3" /> Masquée
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Interne
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-[#64748B] truncate max-w-[240px]">
                      {detailProduct.techSheetName || 'fiche-technique.pdf'} · {formatTechFileSize(detailProduct.techSheetSize)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => { setPdfViewerProduct(detailProduct); setDetailProduct(null); }}
                        className="px-3 py-1.5 rounded-lg bg-[#0F2A4A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileEdit className="w-3 h-3" /> Voir PDF
                      </button>
                      <a
                        href={detailProduct.techSheetUrl}
                        download={detailProduct.techSheetName || `fiche-${detailProduct.sku}.pdf`}
                        className="px-3 py-1.5 rounded-lg border border-[#0F2A4A] text-[#0F2A4A] bg-white hover:bg-[#0F2A4A]/5 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Télécharger
                      </a>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8ECF1]">
              <button
                type="button"
                onClick={() => { setQrProduct(detailProduct); setDetailProduct(null); }}
                className="mx-btn-outline px-3.5 py-2 text-xs font-semibold"
              >
                {t('QR / Code', 'QR / الرمز', 'QR / Code')}
              </button>
              <button
                type="button"
                onClick={() => { setHistoryProduct(detailProduct); setDetailProduct(null); }}
                className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1"
              >
                <History className="w-3.5 h-3.5" /> {t('Historique', 'السجل', 'History')}
              </button>
              {(isOwner || canEditPrices) && (
                <button
                  type="button"
                  onClick={() => { setEditing(detailProduct); setDetailProduct(null); }}
                  className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" /> {t('Modifier', 'تعديل', 'Edit')}
                </button>
              )}
              {canDeleteProduct && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProd(detailProduct)}
                  className="ms-auto px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> {t('Supprimer', 'حذف', 'Delete')}
                </button>
              )}
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Mandatory Delete Confirmation for Products */}
      <ConfirmActionModal
        open={Boolean(confirmDeleteProd)}
        variant="danger"
        zIndexClass="z-[135]"
        title={t('Déplacer vers la Corbeille ?', 'واش متأكد بغيتي تمسح؟', 'Move to Trash?')}
        message={t(
          `"${confirmDeleteProd?.name || ''}" sera déplacé vers la Corbeille (pas supprimé définitivement).`,
          `"${confirmDeleteProd?.name || ''}" غادي يمشي لـ Corbeille، ماشي مسح نهائي.`,
          `"${confirmDeleteProd?.name || ''}" will be moved to Trash (not permanently deleted).`
        )}
        details={confirmDeleteProd ? `Marque : ${confirmDeleteProd.brand || 'MOTORXIA'} · Catégorie : ${confirmDeleteProd.category} · SKU : ${confirmDeleteProd.sku} · Restaurable dans Paramètres > Corbeille` : undefined}
        cancelLabel={t('Non, garder', 'لا، خليّه', 'No, keep it')}
        confirmLabel={t('Oui, déplacer vers Corbeille', 'اه، مسحو', 'Yes, move to Trash')}
        onCancel={() => setConfirmDeleteProd(null)}
        onConfirm={() => {
          if (confirmDeleteProd) {
            deleteProduct(confirmDeleteProd);
            if (detailProduct?.id === confirmDeleteProd.id) setDetailProduct(null);
          }
          setConfirmDeleteProd(null);
        }}
      />

      {/* A4 Promo Flyer Viewer from Products / Catalogue via unified PrintLayout */}
      <PrintLayout
        isOpen={Boolean(viewingOffer)}
        onClose={() => setViewingOffer(null)}
        title={viewingOffer ? `Offre ${viewingOffer.offer.title}` : 'Offre'}
        printButtonLabel="طباعة / PDF"
        backButtonLabel="إغلاق"
      >
        {viewingOffer && (
          <OfferFlyerSheet
            offer={viewingOffer.offer}
            company={company}
            productImage={viewingOffer.productImage}
          />
        )}
      </PrintLayout>

      {/* Full Professional Add/Edit Modal */}
      {editing && (
        <ProductFormModal
          initialProduct={editing}
          onClose={() => setEditing(null)}
          onBulkExtracted={(drafts, fileName) => {
            setEditing(null);
            setBulkImportState({ drafts, fileName });
          }}
        />
      )}

      {/* Bulk Smart Import Review Modal */}
      {bulkImportState && (
        <BulkImportModal
          initialDrafts={bulkImportState.drafts}
          fileName={bulkImportState.fileName}
          onClose={() => setBulkImportState(null)}
          onSaved={() => setBulkImportState(null)}
        />
      )}

      {/* Attached Datasheet PDF / Image Viewer */}
      {pdfViewerProduct && pdfViewerProduct.techSheetUrl && (
        <ModalPortal
          onClose={() => setPdfViewerProduct(null)}
          ariaLabel={`Fiche Technique — ${pdfViewerProduct.name}`}
          zIndexClass="z-[100]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-4xl h-[calc(100dvh-20px)] sm:h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="sticky top-0 z-10 shrink-0 px-4 sm:px-5 py-3.5 bg-[#0F2A4A] text-white flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-white truncate">
                  Fiche Technique — {pdfViewerProduct.name}
                </h3>
                <p className="text-[11px] text-white/70 truncate">
                  {pdfViewerProduct.techSheetName || 'Document joint'}
                  {pdfViewerProduct.techSheetSize ? ` · ${formatTechFileSize(pdfViewerProduct.techSheetSize)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={pdfViewerProduct.techSheetUrl}
                  download={pdfViewerProduct.techSheetName || `fiche-${pdfViewerProduct.sku}.pdf`}
                  className="hidden sm:inline-flex px-3 py-2 rounded-lg bg-[#FF7A00] text-white text-xs font-bold"
                >
                  Télécharger
                </a>
                <ModalCloseButton
                  onClick={() => setPdfViewerProduct(null)}
                  label={t('Fermer', 'إغلاق', 'Close')}
                />
              </div>
            </div>
            <div className="flex-1 min-h-0 bg-[#F2F4F7] overflow-hidden flex items-center justify-center">
              {pdfViewerProduct.techSheetMime === 'application/pdf' ? (
                <iframe
                  title={pdfViewerProduct.techSheetName || 'Fiche technique PDF'}
                  src={pdfViewerProduct.techSheetUrl}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={pdfViewerProduct.techSheetUrl}
                  alt={pdfViewerProduct.techSheetName || 'Fiche technique'}
                  className="max-w-full max-h-full object-contain p-4"
                />
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* QR / Barcode Modal */}
      {qrProduct && (
        <ModalPortal
          onClose={() => setQrProduct(null)}
          ariaLabel={`QR ${qrProduct.name}`}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-xs p-5 sm:p-6 text-center space-y-4 shadow-2xl max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] leading-[1.4] text-start break-words flex-1 min-w-0">
                {qrProduct.name} ({qrProduct.size})
              </h3>
              <ModalCloseButton
                onClick={() => setQrProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="mx-auto w-fit p-3 bg-white border border-[#D6E2F0] rounded-2xl">
              <QRCodeSVG value={qrProduct.barcode || qrProduct.sku} size={150} fgColor="#000000" />
            </div>
            <div className="text-xs tabular-nums text-[#777777]">
              {qrProduct.barcode || t('EAN à compléter', 'EAN قيد الاستكمال', 'EAN to complete')} · {qrProduct.salePrice > 0 ? formatMAD(qrProduct.salePrice) : t('Prix à compléter', 'السعر قيد الاستكمال', 'Price to complete')}
            </div>
            <button type="button" onClick={() => setQrProduct(null)} className="mx-btn-primary w-full py-2.5 text-xs font-semibold cursor-pointer">
              {t('Fermer', 'إغلاق', 'Close')}
            </button>
          </div>
        </ModalPortal>
      )}

      {/* History Modal */}
      {historyProduct && (
        <ModalPortal
          onClose={() => setHistoryProduct(null)}
          ariaLabel={`${t('Historique', 'السجل', 'History')} ${historyProduct.name}`}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-md max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start break-words min-w-0 flex-1">
                {t('Historique', 'السجل', 'History')} · {historyProduct.name}
              </h3>
              <ModalCloseButton
                onClick={() => setHistoryProduct(null)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-2.5">
              {historyProduct.history.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] text-xs">
                  <div className="flex justify-between gap-2 font-semibold text-[#000000]">
                    <span>{h.action}</span>
                    <span className="tabular-nums text-[11px] font-normal text-[#64748B] shrink-0">{h.date}</span>
                  </div>
                  <div className="text-[#334155] mt-0.5 break-words">{h.details} — <span className="text-[#1A3A7A]">{h.by}</span></div>
                </div>
              ))}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Simulated Barcode Scanner Modal */}
      {scanOpen && (
        <ModalPortal
          onClose={() => setScanOpen(false)}
          ariaLabel={t('Scanner code-barres / QR', 'مسح الباركود / QR', 'Scan Barcode / QR')}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-sm max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ScanBarcode className="w-5 h-5 text-[#1A3A7A] shrink-0" />
                <h3 className="text-[15px] font-semibold text-[#0F2A4A] dark:text-white leading-snug text-start truncate">
                  {t('Scanner code-barres / QR', 'مسح الباركود / QR', 'Scan Barcode / QR')}
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setScanOpen(false)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 text-center">
              <p className="text-xs text-[#64748B]">
                {t('Sélectionnez un produit pour simuler la lecture caméra :', 'اختر منتجًا لمحاكاة قراءة الكاميرا:', 'Select a product to simulate camera scanning:')}
              </p>
              <div className="space-y-1.5 text-start">
                {state.products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSearch(p.barcode || p.sku);
                      setScanOpen(false);
                      showToast(`${t('Code scanné', 'تم مسح الرمز', 'Scanned code')} : ${p.name}`, 'success');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFD] hover:bg-[#E2EAF4] border border-[#D6E2F0] text-xs flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-medium text-[#000000] truncate">{p.name} ({p.size})</span>
                    <span className="tabular-nums text-[#64748B] shrink-0">{p.barcode ? p.barcode.slice(-5) : toComplete}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setScanOpen(false)} className="mx-btn-outline w-full py-2.5 text-xs font-semibold cursor-pointer">
                {t('Fermer', 'إغلاق', 'Close')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
      {/* Unified Official A4 PrintLayout — Liste Produits */}
      {printListOpen && (() => {
        const listPages = paginatePrintRows(filtered, {
          firstPageBudget: 560,
          contPageBudget: 620,
          signaturesHeight: 74,
          estimateRowHeight: (p) => 12 + Math.max(1, Math.ceil((p.name || '').length / 36)) * 12,
        });
        const totalPages = listPages.length;
        const printDate = new Date().toLocaleDateString('fr-FR');
        return (
          <PrintLayout
            isOpen={printListOpen}
            onClose={() => setPrintListOpen(false)}
            title="Liste des Produits · قائمة المنتجات"
            pageCountLabel={`${filtered.length} produit${filtered.length > 1 ? 's' : ''} · ${totalPages} page${totalPages > 1 ? 's' : ''} A4`}
            printButtonLabel={t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
          >
            {listPages.map((pg, pageIdx) => {
              const startNum = listPages
                .slice(0, pageIdx)
                .reduce((sum, prev) => sum + prev.rows.length, 0);
              return (
                <PrintLayoutSheet
                  key={`products-list-p${pageIdx + 1}`}
                  company={company}
                  pageNumber={pageIdx + 1}
                  totalPages={totalPages}
                  headerLeft={`Liste des Produits (${filtered.length})`}
                  headerCenter={`Agadir, Le : ${printDate}`}
                  title={pageIdx === 0 ? 'Catalogue & Liste des Produits · قائمة المنتجات' : undefined}
                  subtitle={
                    pageIdx === 0
                      ? `Total affiché : ${filtered.length} produit${filtered.length > 1 ? 's' : ''} · Date : ${printDate}`
                      : undefined
                  }
                  showSignatures={pg.showSignatures}
                >
                  {pg.rows.length > 0 && (
                    <table className="w-full border-collapse text-[9.5px] leading-[1.2]" style={{ color: '#000000' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F1F5F9' }}>
                          <th className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold w-8">#</th>
                          <th className="border border-[#94A3B8] px-2 py-[3px] text-start font-bold">Produit</th>
                          <th className="border border-[#94A3B8] px-2 py-[3px] text-start font-bold w-24">Catégorie</th>
                          <th className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold w-16">Taille</th>
                          <th className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold w-14">Stock</th>
                          <th className="border border-[#94A3B8] px-2 py-[3px] text-end font-bold w-22">Prix Vente</th>
                          <th className="border border-[#94A3B8] px-1.5 py-[3px] text-center font-bold w-20">Statut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((p, rIdx) => {
                          const vRows = getProductVariantRows(p);
                          const totalStock = vRows.reduce(
                            (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
                            0
                          );
                          const minPrice = vRows.length > 0
                            ? Math.min(...vRows.map((v) => Math.max(0, Number(v.price) || 0)))
                            : Math.max(0, Number(p.salePrice) || 0);
                          return (
                            <tr key={p.id} className="break-inside-avoid">
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-center tabular-nums">
                                {startNum + rIdx + 1}
                              </td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] font-semibold">
                                {p.name}
                              </td>
                              <td className="border border-[#94A3B8] px-2 py-[3px]">
                                {p.category}
                              </td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-center whitespace-nowrap">
                                {vRows.length > 1 ? `${vRows.length} tailles` : p.size}
                              </td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-center tabular-nums font-bold">
                                {totalStock}
                              </td>
                              <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums font-bold whitespace-nowrap">
                                {minPrice > 0 ? formatMAD(minPrice) : '—'}
                              </td>
                              <td className="border border-[#94A3B8] px-1.5 py-[3px] text-center whitespace-nowrap">
                                {p.status}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </PrintLayoutSheet>
              );
            })}
          </PrintLayout>
        );
      })()}

      {/* Floating Multi-Select Action Bar */}
      {selectedProducts.length > 0 && (
        <div
          id="barSelection"
          role="region"
          aria-label={t('Actions groupées produits', 'إجراءات المنتجات المحددة', 'Bulk product actions')}
          className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 bg-[#0F2A4A] text-white px-4 py-3 rounded-2xl shadow-2xl border border-white/15 z-[60] w-[95%] max-w-[780px]"
        >
          <div className="flex items-center justify-between flex-wrap gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2.5 py-1 rounded-full bg-[#FF7A00] text-white text-xs font-black tabular-nums shrink-0">
                {selectedProducts.length}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm leading-tight">
                    {selectedProducts.length}{' '}
                    {selectedProducts.length > 1
                      ? t('sélectionnés', 'محدد', 'selected')
                      : t('sélectionné', 'محدد', 'selected')}
                  </span>
                  <span className="text-[11px] text-white/70 hidden sm:inline whitespace-nowrap">
                    {t('PC: Ctrl + Clic · Échap', 'الحاسوب: Ctrl + ضغطة · Échap', 'PC: Ctrl + Click · Esc')}
                  </span>
                  <span className="text-[11px] text-white/70 sm:hidden whitespace-nowrap">
                    {t('Téléphone: Long Press', 'الهاتف: ضغطة مطولة', 'Phone: Long Press')}
                  </span>
                </div>
                <div className="text-[11px] text-white/70 truncate max-w-[180px] sm:max-w-[260px]">
                  {selectedProducts.slice(0, 2).map((p) => p.name).join(', ')}
                  {selectedProducts.length > 2 ? ` +${selectedProducts.length - 2}` : ''}
                </div>
              </div>
            </div>
            <div className="flex gap-1.5 flex-wrap items-center">
              {canCreateSale && (
                <button
                  type="button"
                  onClick={handleBulkSell}
                  className="bg-[#FF7A00] hover:bg-[#E56D00] text-white px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>{t('Vendre', 'بيع', 'Sell')}</span>
                </button>
              )}
              {canEditProduct && canEditPrices && (
                <button
                  type="button"
                  onClick={openBulkEditPrice}
                  className="bg-white hover:bg-slate-100 text-[#0F2A4A] px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('Modifier', 'تعديل', 'Edit')}</span>
                </button>
              )}
              {canCreateProduct && (
                <button
                  type="button"
                  onClick={handleBulkDuplicate}
                  className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t('Dupliquer', 'نسخ', 'Duplicate')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleBulkExportCsv}
                className="bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('Exporter', 'تصدير', 'Export')}</span>
              </button>
              {canDeleteProduct && (
                <button
                  type="button"
                  onClick={() => setBulkDeleteOpen(true)}
                  className="bg-red-500 hover:bg-red-600 text-white px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Supprimer la sélection', 'حذف المحدد', 'Delete selection')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={clearSelection}
                className="bg-white/15 hover:bg-white/25 text-white px-3 py-2 rounded-full text-xs font-black inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t('Annuler', 'إلغاء', 'Cancel')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Edit Price Modal */}
      {bulkEditOpen && (
        <ModalPortal
          onClose={() => setBulkEditOpen(false)}
          ariaLabel={t('Modifier le prix en lot', 'تعديل السعر للمجموعة', 'Bulk edit price')}
          overlayClassName="bg-[#0F2A4A]/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleBulkPriceSave}
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-md overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Edit3 className="w-5 h-5 text-[#FF7A00] shrink-0" />
                <h3 className="text-[15px] font-bold text-[#0F2A4A] dark:text-white truncate">
                  {t('Modifier le prix de vente', 'تعديل سعر البيع', 'Edit sale price')} ({selectedProducts.length})
                </h3>
              </div>
              <ModalCloseButton
                onClick={() => setBulkEditOpen(false)}
                label={t('Fermer', 'إغلاق', 'Close')}
              />
            </div>
            <div className="p-5 space-y-4">
              <div className="text-xs text-[#64748B] bg-[#F8FAFD] border border-[#E8ECF1] rounded-xl p-3 max-h-28 overflow-y-auto space-y-1">
                {selectedProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F2A4A] truncate">{p.name}</span>
                    <span className="tabular-nums text-[#64748B] shrink-0">{formatMAD(p.salePrice)}</span>
                  </div>
                ))}
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                  {t('Nouveau prix de vente (DH)', 'سعر البيع الجديد (درهم)', 'New sale price (MAD)')}
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  autoFocus
                  value={bulkPriceInput}
                  onChange={(e) => setBulkPriceInput(e.target.value)}
                  placeholder="Ex: 185"
                  className="mx-input w-full px-3.5 py-2.5 text-sm font-bold tabular-nums"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={bulkApplyAllVariants}
                  onChange={(e) => setBulkApplyAllVariants(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#FF7A00]"
                />
                <span>
                  {t(
                    'Appliquer aussi à toutes les tailles (variantes) des produits sélectionnés',
                    'تطبيق أيضًا على جميع الأحجام للمنتجات المحددة',
                    'Also apply to all sizes (variants) of selected products'
                  )}
                </span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkEditOpen(false)}
                  className="mx-btn-outline px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  {t('Annuler', 'إلغاء', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="mx-btn-primary px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  {t('Appliquer le prix', 'تطبيق السعر', 'Apply price')}
                </button>
              </div>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Bulk Delete Confirmation Modal (Moves to Corbeille) */}
      {bulkDeleteOpen && (
        <ModalPortal
          onClose={() => setBulkDeleteOpen(false)}
          ariaLabel={t('Confirmer la suppression vers la Corbeille', 'تأكيد النقل إلى سلة المحذوفات', 'Confirm move to Trash')}
          zIndexClass="z-[140]"
          overlayClassName="bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-card bg-white w-full max-w-[430px] rounded-3xl p-5 text-center shadow-2xl border border-[#E2EAF4]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
              <Trash2 className="w-7 h-7 text-red-600" />
            </div>
            <h3 className="font-black text-lg text-[#0F2A4A] mt-3">
              {t('Êtes-vous sûr de vouloir supprimer ?', 'واش متأكد بغيتي تمسح؟', 'Are you sure you want to delete?')}
            </h3>
            <p className="text-sm text-[#64748B] mt-1">
              {t(
                `${selectedProducts.length} produit(s) vont aller dans la Corbeille, pas de suppression définitive.`,
                `غادي يمشيو ${selectedProducts.length} منتوج لـ Corbeille، ماشي مسح نهائي`,
                `${selectedProducts.length} product(s) will move to Trash, not permanently deleted.`
              )}
            </p>
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3 text-sm text-start mt-3">
              <b className="text-[#9A3412] text-xs">
                {t('Produits concernés :', 'غادي يتمسحو:', 'Will be moved to Trash:')}
              </b>
              <div className="mt-1.5 text-[#334155] text-xs max-h-36 overflow-y-auto space-y-1">
                {selectedProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">• {p.name}</span>
                    <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">{p.id}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#9A3412]/80 mt-2.5 font-medium">
                {t(
                  'Astuce : vous pouvez les restaurer plus tard depuis Paramètres > Corbeille.',
                  'تقدر ترجعهم من بعد من الإعدادات > Corbeille',
                  'Tip: you can restore them later from Settings > Trash.'
                )}
              </p>
            </div>
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                className="flex-1 bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F2A4A] py-3 rounded-xl font-bold text-sm transition-colors cursor-pointer"
              >
                {t('Non, les garder', 'لا، خليهم', 'No, keep them')}
              </button>
              <button
                type="button"
                onClick={handleBulkDeleteConfirm}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white py-3 rounded-xl font-black text-sm transition-colors cursor-pointer"
              >
                {t('Oui, supprimer', 'اه، مسحهم', 'Yes, delete')}
              </button>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

/* ---------------- 3. STOCK ---------------- */
export { StockPage } from './StockPage';

/* ---------------- 4. SALES + QUICK SALE ---------------- */
export const SalesPage: React.FC = () => {
  const { state, setState, currentUser, rolesStore, canSeeFinance, canDo, logTaskActivity, focusTarget, clearFocusTarget, showToast, setPrintDoc, triggerBackup, language, t } = useApp();
  const canDeleteSale = canDo('delete_records');
  const canEditSale = canRoleDoAction(currentUser, 'sales', 'edit', rolesStore);
  const isCommercialScopedSales = resolveRoleIdForUser(currentUser, rolesStore) === 'commercial';
  const visibleSales = useMemo(
    () =>
      isCommercialScopedSales
        ? state.sales.filter((s) => s.commercialId === currentUser?.id)
        : state.sales,
    [state.sales, isCommercialScopedSales, currentUser?.id]
  );
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [selectedSaleIds, setSelectedSaleIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedSaleIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.sales.map((s) => s.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.sales]);

  const toggleSaleSelection = (id: string) => {
    setSelectedSaleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedSaleObjs = useMemo(
    () => visibleSales.filter((s) => selectedSaleIds.includes(s.id)),
    [visibleSales, selectedSaleIds]
  );

  const handleBulkDeleteSales = () => {
    if (!canDeleteSale || selectedSaleObjs.length === 0) return;
    const ids = new Set(selectedSaleIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedSaleObjs.map((s) => ({
        id: s.id,
        nom: `${formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)} — ${s.clientName}`,
        type: 'Vente',
        page: 'Ventes / Factures',
        data: s,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => !ids.has(s.id)),
    }));
    logTaskActivity(
      'Suppression Ventes (Corbeille)',
      `${currentUser?.name || 'Utilisateur'} a déplacé ${selectedSaleObjs.length} vente(s) vers la Corbeille`
    );
    setSelectedSaleIds([]);
    showToast(
      t(
        `✅ ${selectedSaleObjs.length} vente(s) déplacée(s) vers la Corbeille`,
        `✅ تمسحو ${selectedSaleObjs.length} فاتورة و مشاو لـ Corbeille`,
        `✅ ${selectedSaleObjs.length} sale(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportSales = () => {
    if (selectedSaleObjs.length === 0) return;
    exportRowsToCsv(
      'ventes-factures-belhaj-sud',
      ['ID', 'Facture', 'Date', 'Client', 'Paiement', 'Total (DH)'],
      selectedSaleObjs.map((s) => [
        s.id,
        formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
        s.date,
        s.clientName,
        normalizePaymentDisplay(s.payment),
        s.total,
      ])
    );
    showToast(
      t(
        `📤 ${selectedSaleObjs.length} vente(s) exportée(s) en CSV`,
        `📤 تم تصدير ${selectedSaleObjs.length} فاتورة فـ Excel/CSV`,
        `📤 ${selectedSaleObjs.length} sale(s) exported to CSV`
      ),
      'success'
    );
  };
  const [clientId, setClientId] = useState<string>(state.clients[0]?.id || '');
  const [payment, setPayment] = useState<PaymentMethod>('Espèces');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentRefError, setPaymentRefError] = useState<string | null>(null);
  const currentSaleYear = getDocYearFromDate(todayDate());
  const [invoiceNumberInput, setInvoiceNumberInput] = useState<string>(() =>
    peekNextDocNumber('Facture', state.documents, state.sales, currentSaleYear)
  );
  const [isInvoiceDirty, setIsInvoiceDirty] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const activeDeliveryZones = useMemo(
    () => getEffectiveDeliveryZones(state.settings.deliveryZones),
    [state.settings.deliveryZones]
  );
  const deliveryMode = getEffectiveDeliveryMode(state.settings);
  const [city, setCity] = useState<string>(() => {
    const zones = getEffectiveDeliveryZones(state.settings.deliveryZones);
    const firstClient = state.clients[0];
    if (firstClient?.city) {
      const m = findZoneForCity(zones, firstClient.city);
      if (m) return m.city;
    }
    return zones[0]?.city || 'Agadir Centre';
  });
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<string>(() => {
    const zones = getEffectiveDeliveryZones(state.settings.deliveryZones);
    const firstClient = state.clients[0];
    const km = firstClient?.distanceFromAgadirKm ?? estimateDistanceFromAgadir(zones, firstClient?.city || 'Agadir Centre');
    return String(km || 5);
  });
  const [scanCode, setScanCode] = useState('');
  const [plafondBlock, setPlafondBlock] = useState<string | null>(null);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [editSaleNumError, setEditSaleNumError] = useState<string | null>(null);
  const [editSalePayRefError, setEditSalePayRefError] = useState<string | null>(null);
  const [confirmDeleteSale, setConfirmDeleteSale] = useState<Sale | null>(null);
  const [confirmEditSale, setConfirmEditSale] = useState<Sale | null>(null);

  const suggestedNextInvoice = useMemo(
    () => peekNextDocNumber('Facture', state.documents, state.sales, currentSaleYear),
    [state.documents, state.sales, currentSaleYear]
  );
  const lastInvoiceNumber = useMemo(
    () => getLastDocNumber('Facture', state.documents, state.sales, currentSaleYear),
    [state.documents, state.sales, currentSaleYear]
  );

  useEffect(() => {
    if (!isInvoiceDirty) {
      setInvoiceNumberInput(suggestedNextInvoice);
    }
  }, [suggestedNextInvoice, isInvoiceDirty]);

  const paymentRefCfg = getPaymentRefConfig(payment);
  const liveInvoiceCandidate = normalizeDocNumberInput(
    'Facture',
    invoiceNumberInput.trim() || suggestedNextInvoice,
    currentSaleYear
  );
  const isInvoiceDuplicateLive = Boolean(
    invoiceNumberInput.trim() &&
      isDuplicateDocNumber(
        'Facture',
        liveInvoiceCandidate,
        state.documents,
        state.sales,
        undefined,
        undefined,
        currentSaleYear
      )
  );

  const executeDeleteSale = (sale: Sale) => {
    const displayNum = formatDocNumberDisplay('Facture', sale.invoiceNumber, sale.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== sale.id),
    }));
    logTaskActivity('Suppression Vente', `${currentUser?.name || 'Utilisateur'} a supprimé la vente ${displayNum} (${sale.clientName})`);
    if (detailSale?.id === sale.id) setDetailSale(null);
    showToast(`Vente ${displayNum} supprimée`, 'info');
  };

  const executeEditSale = (updated: Sale) => {
    const oldSale = state.sales.find((s) => s.id === updated.id);
    const editYear = getDocYearFromDate(updated.date);
    const normInv =
      normalizeDocNumberInput('Facture', updated.invoiceNumber, editYear) || updated.invoiceNumber;
    const cleanedSale: Sale = {
      ...updated,
      invoiceNumber: normInv,
      paymentReference: cleanPaymentRef(updated.payment, updated.paymentReference),
    };
    const oldDisplay = oldSale
      ? formatDocNumberDisplay('Facture', oldSale.invoiceNumber, oldSale.date)
      : '';
    const matchesOldDoc = (d: BusinessDocument) =>
      d.type === 'Facture' &&
      oldSale &&
      (d.number === oldSale.invoiceNumber ||
        formatDocNumberDisplay('Facture', d.number, d.date) === oldDisplay);
    const nextSales = state.sales.map((s) => (s.id === cleanedSale.id ? cleanedSale : s));
    const nextDocs = state.documents.map((d) =>
      matchesOldDoc(d)
        ? {
            ...d,
            number: cleanedSale.invoiceNumber,
            payment: cleanedSale.payment,
            paymentReference: cleanedSale.paymentReference,
            partyName: cleanedSale.clientName,
            city: cleanedSale.city,
          }
        : d
    );
    recordDocNumber('Facture', cleanedSale.invoiceNumber, nextDocs, nextSales, cleanedSale.date);
    triggerBackup('Cloud Auto', 'Avant modification');
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === cleanedSale.id ? cleanedSale : s)),
      documents: prev.documents.map((d) =>
        matchesOldDoc(d)
          ? {
              ...d,
              number: cleanedSale.invoiceNumber,
              payment: cleanedSale.payment,
              paymentReference: cleanedSale.paymentReference,
              partyName: cleanedSale.clientName,
              city: cleanedSale.city,
            }
          : d
      ),
    }));
    logTaskActivity('Modification Vente', `${currentUser?.name || 'Utilisateur'} a modifié la vente ${cleanedSale.invoiceNumber} (${cleanedSale.clientName})`);
    if (detailSale?.id === cleanedSale.id) setDetailSale(cleanedSale);
    setEditingSale(null);
    setEditSaleNumError(null);
    setEditSalePayRefError(null);
    showToast(`Vente ${cleanedSale.invoiceNumber} mise à jour`, 'success');
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'sales' || !focusTarget.id) return;
    const targetClient = state.clients.find((c) => c.id === focusTarget.id);
    clearFocusTarget();
    if (!targetClient) return;
    setClientId(targetClient.id);
    setPlafondBlock(null);
    if (targetClient.preferredPayment === 'Crédit') setPayment('Crédit');
    else if (targetClient.preferredPayment === 'Virement') setPayment('Virement');
    else if (targetClient.preferredPayment === 'Espèces') setPayment('Espèces');
    const matchedZone = findZoneForCity(activeDeliveryZones, targetClient.city);
    if (matchedZone) setCity(matchedZone.city);
    const nextDist = targetClient.distanceFromAgadirKm ?? estimateDistanceFromAgadir(activeDeliveryZones, targetClient.city);
    setDeliveryDistanceKm(String(nextDist));
    showToast(`Nouvelle vente pour : ${targetClient.name}`, 'info');
  }, [focusTarget, state.clients, activeDeliveryZones, clearFocusTarget, showToast]);

  const selectedClient = state.clients.find((c) => c.id === clientId);
  const subtotal = useMemo(() => cart.reduce((a, it) => a + it.qty * it.unitSalePrice, 0), [cart]);
  const costTotal = useMemo(() => cart.reduce((a, it) => a + it.qty * it.unitPurchasePrice, 0), [cart]);
  const deliveryCalc = useMemo(
    () =>
      computeDeliveryFee({
        settings: state.settings,
        subtotal,
        zoneCity: city,
        distanceKm: Number(deliveryDistanceKm) || 0,
      }),
    [state.settings, subtotal, city, deliveryDistanceKm]
  );
  const deliveryFee = deliveryCalc.fee;
  const tva = state.settings.tvaEnabled
    ? Math.round(subtotal * (state.settings.tvaRate / 100) * 100) / 100
    : 0;
  const total = Math.round((subtotal + deliveryFee + tva) * 100) / 100;
  const profit = subtotal - costTotal;
  const unitShort = t('u.', 'وحدة', 'u.');
  const toComplete = t('à compléter', 'قيد الاستكمال', 'to complete');

  const getSaleVariants = (p: Product): ProductVariant[] => {
    const rawVars = Array.isArray(p.variants) ? p.variants : [];
    const totalParentStock = Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
    if (rawVars.length === 0) return [];
    const list: ProductVariant[] = rawVars.map((v, idx) => ({
      ...v,
      id: v.id || `${p.id}-sv-${idx}`,
      size: (v.size || '').trim() || p.size,
      price: Math.max(0, parseNumericValue(v.price)),
      purchasePrice:
        v.purchasePrice !== undefined ? Math.max(0, parseNumericValue(v.purchasePrice)) : parseNumericValue(p.purchasePrice),
      stock: Math.max(0, parseNumericValue(v.stock)),
      barcode: v.barcode || '',
      sku: v.sku || '',
    }));
    if (p.size && !list.some((v) => normSize(v.size) === normSize(p.size))) {
      const sumVar = list.reduce((acc, v) => acc + Math.max(0, parseNumericValue(v.stock)), 0);
      list.unshift({
        id: `${p.id}-sv-main`,
        size: p.size,
        price: Math.max(0, parseNumericValue(p.salePrice)),
        purchasePrice: Math.max(0, parseNumericValue(p.purchasePrice)),
        stock: Math.max(0, totalParentStock - sumVar),
        barcode: p.barcode || '',
        sku: p.sku || '',
      });
    }
    return list;
  };

  const getCartKey = (productId: string, size: string) => `${productId}::${normSize(size)}`;

  const getVariantAvailStock = (p: Product, size: string): number => {
    const sv = getSaleVariants(p);
    if (sv.length > 0) {
      const matched = sv.find((v) => normSize(v.size) === normSize(size));
      return matched ? Math.max(0, parseNumericValue(matched.stock)) : 0;
    }
    return Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
  };

  const addProductToCart = (p: Product, variant?: ProductVariant) => {
    const targetSize = variant?.size || p.size;
    const rawVarPrice = variant ? parseNumericValue(variant.price) : 0;
    const parentFallback =
      !variant || normSize(variant.size) === normSize(p.size) ? parseNumericValue(p.salePrice) : 0;
    const unitSalePrice = Math.max(0, rawVarPrice > 0 ? rawVarPrice : parentFallback);
    const unitPurchasePrice = variant
      ? Math.max(0, parseNumericValue(variant.purchasePrice ?? p.purchasePrice))
      : Math.max(0, parseNumericValue(p.purchasePrice));
    const availStock = variant
      ? Math.max(0, parseNumericValue(variant.stock))
      : getVariantAvailStock(p, targetSize);

    if (unitSalePrice <= 0) {
      showToast(MISSING_PRICE_MESSAGE, 'error');
    }

    if (availStock <= 0) {
      showToast(
        t(
          `${p.name} (${targetSize}) est en rupture de stock`,
          `${p.name} (${targetSize}) غير متوفر بالمخزون`,
          `${p.name} (${targetSize}) is out of stock`
        ),
        'error'
      );
      return;
    }

    const key = getCartKey(p.id, targetSize);
    const existing = cart.find((i) => getCartKey(i.productId, i.size) === key);
    if (existing && existing.qty >= availStock) {
      showToast(
        t(
          `Stock maximum atteint pour ${p.name} (${targetSize}) : ${availStock} ${unitShort}`,
          `تم بلوغ الحد الأقصى للمخزون لـ ${p.name} (${targetSize}): ${availStock}`,
          `Maximum stock reached for ${p.name} (${targetSize}): ${availStock}`
        ),
        'info'
      );
      return;
    }

    setPlafondBlock(null);
    setCart((prev) => {
      const ex = prev.find((i) => getCartKey(i.productId, i.size) === key);
      if (ex) {
        return prev.map((i) =>
          getCartKey(i.productId, i.size) === key ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          size: targetSize as ProductSize,
          qty: 1,
          unitSalePrice,
          unitPurchasePrice,
        },
      ];
    });
  };

  // Pre-fill cart when navigated from Products multi-select bar ("Vendre")
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem('mx_sales_prefill_ids');
    } catch {
      return;
    }
    if (!raw || state.products.length === 0) return;
    try {
      sessionStorage.removeItem('mx_sales_prefill_ids');
    } catch {
      // ignore
    }
    let itemsToAdd: Array<{ id: string; size?: string }> = [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) itemsToAdd = parsed;
    } catch {
      return;
    }
    if (itemsToAdd.length === 0) return;

    const newSaleItems: SaleItem[] = [];
    let skippedOutOfStock = 0;

    for (const req of itemsToAdd) {
      const prod = state.products.find((p) => p.id === req.id);
      if (!prod) continue;
      const sv = getSaleVariants(prod);
      const preferredVariant =
        sv.length > 0
          ? sv.find((v) => req.size && normSize(v.size) === normSize(req.size)) ||
            sv.find((v) => Math.max(0, parseNumericValue(v.stock)) > 0) ||
            sv[0]
          : undefined;
      const targetSize = preferredVariant?.size || prod.size;
      const availStock = preferredVariant
        ? Math.max(0, parseNumericValue(preferredVariant.stock))
        : Math.max(0, (prod.stockShop || 0) + (prod.stockWarehouse || 0));
      if (availStock <= 0) {
        skippedOutOfStock += 1;
        continue;
      }
      const rawVarPrice = preferredVariant ? parseNumericValue(preferredVariant.price) : 0;
      const parentFallback =
        !preferredVariant || normSize(preferredVariant.size) === normSize(prod.size)
          ? parseNumericValue(prod.salePrice)
          : 0;
      const unitSalePrice = Math.max(0, rawVarPrice > 0 ? rawVarPrice : parentFallback);
      const unitPurchasePrice = preferredVariant
        ? Math.max(0, parseNumericValue(preferredVariant.purchasePrice ?? prod.purchasePrice))
        : Math.max(0, parseNumericValue(prod.purchasePrice));
      newSaleItems.push({
        productId: prod.id,
        name: prod.name,
        size: targetSize as ProductSize,
        qty: 1,
        unitSalePrice,
        unitPurchasePrice,
      });
    }

    if (newSaleItems.length > 0) {
      setPlafondBlock(null);
      setCart((prev) => {
        const next = [...prev];
        for (const it of newSaleItems) {
          const key = getCartKey(it.productId, it.size);
          if (!next.some((x) => getCartKey(x.productId, x.size) === key)) {
            next.push(it);
          }
        }
        return next;
      });
      showToast(
        skippedOutOfStock > 0
          ? t(
              `${newSaleItems.length} produit(s) ajouté(s) au panier (${skippedOutOfStock} en rupture ignoré(s))`,
              `تمت إضافة ${newSaleItems.length} منتج للسلة (تم تجاهل ${skippedOutOfStock} بدون مخزون)`,
              `${newSaleItems.length} product(s) added to cart (${skippedOutOfStock} out of stock skipped)`
            )
          : t(
              `${newSaleItems.length} produit(s) ajouté(s) au panier`,
              `تمت إضافة ${newSaleItems.length} منتج للسلة`,
              `${newSaleItems.length} product(s) added to cart`
            ),
        'success'
      );
    } else if (skippedOutOfStock > 0) {
      showToast(
        t(
          'Les produits sélectionnés sont en rupture de stock',
          'المنتجات المحددة غير متوفرة في المخزون',
          'Selected products are out of stock'
        ),
        'error'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.products]);

  const handleScanEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const code = scanCode.trim();
    if (!code) return;
    const codeLower = code.toLowerCase();

    // Check variant barcode / SKU first so scanning 1L vs 5L adds the exact variant
    for (const p of state.products) {
      const sv = getSaleVariants(p);
      const matchedVar = sv.find(
        (v) =>
          (v.barcode && v.barcode.trim() === code) ||
          (v.sku && v.sku.trim().toLowerCase() === codeLower)
      );
      if (matchedVar) {
        addProductToCart(p, matchedVar);
        setScanCode('');
        showToast(`${t('Ajouté', 'تمت الإضافة', 'Added')} : ${p.name} (${matchedVar.size})`, 'success');
        return;
      }
    }

    const p = state.products.find(
      (x) => x.barcode === code || x.sku.toLowerCase() === codeLower
    );
    if (p) {
      const sv = getSaleVariants(p);
      const defaultVar = sv.find((v) => normSize(v.size) === normSize(p.size)) || sv[0];
      addProductToCart(p, defaultVar);
      setScanCode('');
      showToast(
        `${t('Ajouté', 'تمت الإضافة', 'Added')} : ${p.name} (${defaultVar?.size || p.size})`,
        'success'
      );
    } else {
      showToast(t('Code-barres introuvable', 'الباركود غير موجود', 'Barcode not found'), 'error');
    }
  };

  const finalizeSale = (overridePayment?: PaymentMethod) => {
    if (cart.length === 0) return;
    const pay = overridePayment || payment;

    if (pay === 'Crédit' && selectedClient) {
      const nextDebt = selectedClient.debt + total;
      if (nextDebt > selectedClient.creditLimit) {
        setPlafondBlock(
          t(
            `Client dépasse le plafond (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). Il doit payer l'ancien d'abord.`,
            `تجاوز العميل سقف الائتمان (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). يجب سداد الدين السابق أولاً.`,
            `Client exceeds credit limit (${formatMAD(nextDebt)} > ${formatMAD(selectedClient.creditLimit)}). Previous balance must be settled first.`
          )
        );
        return;
      }
      if (nextDebt >= selectedClient.creditLimit * 0.8) {
        showToast(
          t(
            `Alerte 80% : ${selectedClient.name} proche du plafond (${formatMAD(selectedClient.creditLimit - nextDebt)} restants)`,
            `تنبيه 80%: ${selectedClient.name} قريب من السقف (متبقٍ ${formatMAD(selectedClient.creditLimit - nextDebt)})`,
            `80% Alert: ${selectedClient.name} is near limit (${formatMAD(selectedClient.creditLimit - nextDebt)} remaining)`
          ),
          'info'
        );
      }
    }

    const saleDateStr = todayDate();
    const saleYear = getDocYearFromDate(saleDateStr);
    const invNum = normalizeDocNumberInput(
      'Facture',
      invoiceNumberInput.trim() || suggestedNextInvoice,
      saleYear
    );
    if (!invNum) {
      setInvoiceError('Veuillez saisir un N° de facture');
      return;
    }
    if (isDuplicateDocNumber('Facture', invNum, state.documents, state.sales, undefined, undefined, saleYear)) {
      setInvoiceNumberInput(invNum);
      setInvoiceError('Ce numéro existe déjà !');
      showToast('Ce numéro existe déjà !', 'error');
      return;
    }
    const payErr = validatePaymentRef(pay, paymentRef);
    if (payErr) {
      setPaymentRefError(payErr);
      showToast(payErr, 'error');
      return;
    }
    setInvoiceError(null);
    setPaymentRefError(null);
    const cleanedRef = cleanPaymentRef(pay, paymentRef);

    const ts = nowTimestamp();
    const saleObj: Sale = {
      id: `s-${Date.now()}`,
      invoiceNumber: invNum,
      date: todayDate(),
      clientId: selectedClient?.id,
      clientName: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
      commercialId: currentUser?.id || 'u-owner',
      commercialName: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
      items: cart,
      subtotal,
      deliveryFee,
      tva,
      total,
      costTotal,
      profit,
      payment: pay,
      paymentReference: cleanedRef,
      city,
    };

    const doc: BusinessDocument = {
      id: `doc-${Date.now()}`,
      number: invNum,
      type: 'Facture',
      date: todayDate(),
      partyName: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
      partyType: 'Client',
      city,
      address: selectedClient?.address || t('Comptoir Magasin', 'المتجر', 'Shop Counter'),
      phone: selectedClient?.phone || state.settings.phone,
      items: cart.map((it) => ({ productId: it.productId, name: `${it.name} (${it.size})`, qty: it.qty, unitPrice: it.unitSalePrice })),
      subtotal,
      deliveryFee,
      tvaRate: state.settings.tvaEnabled ? state.settings.tvaRate : 0,
      tvaAmount: tva,
      total,
      payment: pay,
      paymentReference: cleanedRef,
      createdBy: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
    };

    const nextSales = [saleObj, ...state.sales];
    const nextDocs = [doc, ...state.documents];
    recordDocNumber('Facture', invNum, nextDocs, nextSales, saleDateStr);

    setState((prev) => ({
      ...prev,
      sales: [saleObj, ...prev.sales],
      documents: [doc, ...prev.documents],
      products: prev.products.map((p) => {
        const lines = cart.filter((c) => c.productId === p.id);
        if (lines.length === 0) return p;

        const totalQtySold = lines.reduce((sum, l) => sum + l.qty, 0);
        const fromShop = Math.min(p.stockShop, totalQtySold);
        const rem = totalQtySold - fromShop;

        let nextVariants = p.variants;
        if (Array.isArray(p.variants) && p.variants.length > 0) {
          nextVariants = p.variants.map((v) => {
            const qtyForVariant = lines
              .filter((l) => normSize(l.size) === normSize(v.size))
              .reduce((sum, l) => sum + l.qty, 0);
            if (qtyForVariant <= 0) return v;
            return {
              ...v,
              stock: Math.max(0, (Number(v.stock) || 0) - qtyForVariant),
            };
          });
        }

        return {
          ...p,
          variants: nextVariants,
          stockShop: Math.max(0, p.stockShop - fromShop),
          stockWarehouse: Math.max(0, p.stockWarehouse - rem),
          soldThisMonth: p.soldThisMonth + totalQtySold,
        };
      }),
      clients: prev.clients.map((c) =>
        c.id === selectedClient?.id
          ? {
              ...c,
              debt: pay === 'Crédit' ? c.debt + total : c.debt,
              debtSince: pay === 'Crédit' && !c.debtSince ? todayDate() : c.debtSince,
              purchasesCount: c.purchasesCount + 1,
              totalSpent: c.totalSpent + total,
              loyaltyPoints: c.loyaltyPoints + Math.floor(total / 100),
              lastPurchase: todayDate(),
            }
          : c
      ),
      stockMovements: [
        ...cart.map((it, idx) => ({
          id: `sm-${Date.now()}-${idx}-${it.productId}`,
          type: 'OUT' as const,
          productId: it.productId,
          productName: `${it.name} (${it.size})`,
          size: it.size,
          qty: it.qty,
          unitPrice: it.unitSalePrice,
          totalPrice: it.qty * it.unitSalePrice,
          who: currentUser?.name || t('Propriétaire', 'المالك', 'Owner'),
          party: selectedClient?.name || t('Client Passage', 'عميل عابر', 'Walk-in Client'),
          location: 'Magasin' as StockLocation,
          timestamp: ts,
          note: `${t('Vente rapide', 'بيع سريع', 'Quick sale')} ${invNum}`,
        })),
        ...prev.stockMovements,
      ],
    }));

    triggerBackup('Cloud Auto', 'Vente / Stock');
    setCart([]);
    setPlafondBlock(null);
    setPaymentRef('');
    setPaymentRefError(null);
    setInvoiceError(null);
    setIsInvoiceDirty(false);
    setInvoiceNumberInput(peekNextDocNumber('Facture', nextDocs, nextSales, saleYear));
    showToast(
      t(
        `Vente validée · Facture ${invNum} créée & stock mis à jour`,
        `تم تأكيد البيع · إنشاء الفاتورة ${invNum} وتحديث المخزون`,
        `Sale completed · Invoice ${invNum} created & stock updated`
      ),
      'success'
    );
    if (state.settings.autoPrintOnSale) {
      setPrintDoc(doc);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
          {t('Ventes & Vente Rapide', 'المبيعات والبيع السريع', 'Sales & Quick Sale')}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
          {t(
            'Scanner → Vendre → Facture auto · Stock déduit · Contrôle plafond crédit',
            'مسح → بيع → فاتورة تلقائية · خصم المخزون · مراقبة سقف الائتمان',
            'Scan → Sell → Auto Invoice · Stock deducted · Credit limit check'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Product Quick Pick */}
        <div className="lg:col-span-2 space-y-4">
          <form onSubmit={handleScanEnter} className="mx-card p-3 flex items-center gap-2">
            <ScanBarcode className="w-5 h-5 text-[#1A3A7A] ms-1 shrink-0" />
            <input
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder={t('Scanner code-barres ou taper SKU (ex: MX-SAE40-1L)...', 'امسح الباركود أو أدخل SKU...', 'Scan barcode or enter SKU (e.g. MX-SAE40-1L)...')}
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            <button type="submit" className="mx-btn-primary px-4 py-1.5 text-xs font-semibold">{t('Ajouter', 'إضافة', 'Add')}</button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {state.products.map((p) => {
              const saleVariants = getSaleVariants(p);
              const totalStock =
                saleVariants.length > 0
                  ? saleVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0)
                  : p.stockShop + p.stockWarehouse;

              if (saleVariants.length > 0) {
                return (
                  <div
                    key={p.id}
                    className={`mx-card p-3 text-start flex flex-col justify-between gap-2 ${
                      totalStock <= 0 ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-14 h-14 bg-[#F8FAFD] rounded-xl p-1 flex items-center justify-center shrink-0">
                        <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-[#000000] dark:text-white line-clamp-2 leading-snug">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                          {saleVariants.length} {t('tailles', 'أحجام', 'sizes')} · {totalStock} {unitShort}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {saleVariants.map((v) => {
                        const vStock = Math.max(0, Number(v.stock) || 0);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={vStock <= 0}
                            onClick={() => addProductToCart(p, v)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#F8FAFD] border border-[#E2EAF4] hover:border-[#FF7A00] hover:bg-[#FF7A00]/[0.06] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span className="px-1.5 py-0.5 rounded-md bg-[#0F2A4A] text-white text-[10px] font-bold shrink-0">
                                {v.size}
                              </span>
                              <span className="font-bold text-[#1A3A7A] tabular-nums truncate">
                                {v.price > 0 ? formatMAD(v.price) : '—'}
                              </span>
                            </span>
                            <span className="text-[10px] font-semibold text-[#64748B] tabular-nums shrink-0">
                              {vStock} {unitShort}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  disabled={totalStock <= 0}
                  className="mx-card p-3 text-start hover:border-[#1A3A7A] disabled:opacity-50 transition-all flex flex-col justify-between cursor-pointer"
                >
                  <div className="h-24 bg-[#F8FAFD] rounded-xl p-1.5 mb-2 flex items-center justify-center">
                    <ProductImage src={p.image} alt={p.name} className="h-full w-full object-contain" />
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-[#000000] dark:text-white line-clamp-1">{p.name}</div>
                    <div className="flex justify-between items-baseline mt-1">
                      <span className="text-sm font-bold tabular-nums text-[#1A3A7A]">
                        {p.salePrice > 0 ? formatMAD(p.salePrice) : '—'}
                      </span>
                      <span className="text-[10px] text-[#64748B] tabular-nums">{p.size} · {totalStock} {unitShort}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="mx-card p-5 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">{t('Panier rapide', 'السلة السريعة', 'Quick Cart')}</h2>
            <span className="text-xs font-semibold text-[#1A3A7A] tabular-nums">
              {cart.reduce((a, b) => a + b.qty, 0)} {t('art.', 'منتج', 'item(s)')}
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] border border-dashed border-[#D6E2F0] rounded-2xl">
              {t('Cliquez sur un produit ou scannez un code-barres', 'انقر على منتج أو امسح الباركود', 'Click a product or scan a barcode')}
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {cart.map((it) => {
                const key = getCartKey(it.productId, it.size);
                const prod = state.products.find((pr) => pr.id === it.productId);
                const maxAvail = prod ? getVariantAvailStock(prod, it.size) : it.qty;
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#F2F6FC]">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#000000] truncate">
                        {it.name} <span className="text-[#FF7A00]">({it.size})</span>
                      </div>
                      <div className="text-[#64748B] tabular-nums">{formatMAD(it.unitSalePrice)} / {unitShort}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((x) =>
                                getCartKey(x.productId, x.size) === key
                                  ? { ...x, qty: Math.max(0, x.qty - 1) }
                                  : x
                              )
                              .filter((x) => x.qty > 0)
                          )
                        }
                        className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-bold tabular-nums">{it.qty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (it.qty >= maxAvail) {
                            showToast(
                              t(
                                `Stock max atteint (${maxAvail})`,
                                `الحد الأقصى للمخزون (${maxAvail})`,
                                `Max stock reached (${maxAvail})`
                              ),
                              'info'
                            );
                            return;
                          }
                          setCart((prev) =>
                            prev.map((x) =>
                              getCartKey(x.productId, x.size) === key
                                ? { ...x, qty: x.qty + 1 }
                                : x
                            )
                          );
                        }}
                        className="w-6 h-6 rounded-full bg-[#F2F6FC] text-[#000000] font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-[#000000]">{t('Client', 'العميل', 'Client')}</span>
              <select
                value={clientId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setClientId(nextId);
                  setPlafondBlock(null);
                  const found = state.clients.find((c) => c.id === nextId);
                  if (found) {
                    const matched = findZoneForCity(activeDeliveryZones, found.city);
                    if (matched) setCity(matched.city);
                    const dist = found.distanceFromAgadirKm ?? estimateDistanceFromAgadir(activeDeliveryZones, found.city);
                    setDeliveryDistanceKm(String(dist));
                  }
                }}
                className="mx-input w-full px-3 py-2"
              >
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({t('Dette', 'الدين', 'Debt')}: {c.debt}/{c.creditLimit} {t('DH', 'د.م', 'MAD')})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#000000] flex items-center justify-between gap-2">
                <span>{t('Ville / Zone de livraison', 'المدينة / منطقة التوصيل', 'Delivery City / Zone')}</span>
                <span className="text-[10px] font-bold text-[#FF7A00]">
                  {deliveryMode === 'fixed'
                    ? t('Zone Fixe', 'منطقة ثابتة', 'Fixed Zone')
                    : deliveryMode === 'km'
                      ? t('Par Kilomètre', 'حسب الكيلومتر', 'Per Km')
                      : t('Hybride Zone + Km', 'هجين منطقة + كم', 'Hybrid')}
                </span>
              </span>
              <select
                value={city}
                onChange={(e) => {
                  const nextCity = e.target.value;
                  setCity(nextCity);
                  const matched = activeDeliveryZones.find((z) => z.city === nextCity);
                  const zDist = matched
                    ? Math.max(0, Number(matched.defaultDistanceKm) || 0)
                    : estimateDistanceFromAgadir(activeDeliveryZones, nextCity);
                  setDeliveryDistanceKm(String(zDist));
                }}
                className="mx-input w-full px-3 py-2"
              >
                {activeDeliveryZones.map((z) => (
                  <option key={z.id} value={z.city}>
                    {z.city} (
                    {deliveryMode === 'km'
                      ? `${Math.max(0, Number(z.defaultDistanceKm) || 0)} Km`
                      : `${z.price} ${t('DH', 'د.م', 'MAD')}`}
                    {deliveryMode === 'hybrid' && (z.includedKm || 0) > 0 ? ` · ${z.includedKm} Km incl.` : ''})
                  </option>
                ))}
              </select>
            </label>

            {(deliveryMode === 'km' || deliveryMode === 'hybrid') && (
              <label className="block space-y-1">
                <span className="font-semibold text-[#000000]">
                  {t('Distance depuis Agadir (Km)', 'المسافة من أكادير (كم)', 'Distance from Agadir (Km)')}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={deliveryDistanceKm}
                    onChange={(e) => setDeliveryDistanceKm(e.target.value)}
                    placeholder="Ex: 15"
                    className="mx-input w-full px-3 py-2 tabular-nums"
                  />
                  <span className="text-[11px] font-bold text-[#0F2A4A] shrink-0">Km</span>
                </div>
              </label>
            )}
          </div>

          {plafondBlock && (
            <div className="p-3 rounded-2xl bg-[#F2F6FC] border border-[#C7D6EA] text-xs text-[#1A3A7A] space-y-2">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {t('Crédit bloqué', 'تم حظر البيع الآجل', 'Credit Blocked')}
              </div>
              <p>{plafondBlock}</p>
              <button onClick={() => finalizeSale('Espèces')} className="px-3 py-1.5 rounded-full bg-[#FF7A00] text-white font-semibold">
                {t('Vendre Cash à la place', 'البيع نقدًا بدلاً من ذلك', 'Sell for Cash Instead')}
              </button>
            </div>
          )}

          <div className="border-t border-[#E2EAF4] pt-3 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between"><span>{t('Sous-total', 'المجموع الفرعي', 'Subtotal')}</span><span>{formatMAD(subtotal)}</span></div>
            <div className="flex justify-between items-start gap-2">
              <span className="min-w-0">
                {t('Livraison', 'التوصيل', 'Delivery')}{' '}
                {deliveryCalc.isFree ? t('(offerte)', '(مجاني)', '(free)') : ''}
                {deliveryCalc.detail && (
                  <span className="block text-[10px] text-[#5A6B7A] font-medium">
                    {deliveryCalc.detail}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-semibold">{formatMAD(deliveryFee)}</span>
            </div>
            {tva > 0 && <div className="flex justify-between"><span>{t('TVA', 'ضريبة القيمة المضافة', 'VAT')} ({state.settings.tvaRate}%)</span><span>{formatMAD(tva)}</span></div>}
            <div className="flex justify-between text-base font-bold text-[#000000] pt-1">
              <span>{t('TOTAL', 'الإجمالي', 'TOTAL')}</span><span>{formatMAD(total)}</span>
            </div>
            {canSeeFinance && cart.length > 0 && (
              <div className="flex justify-between text-[11px] text-[#1A3A7A] pt-1">
                <span>{t('Profit estimé', 'الربح المتوقع', 'Est. profit')} ({t('Achat', 'التكلفة', 'Cost')} {formatMAD(costTotal)})</span>
                <span className="font-bold">+{formatMAD(profit)}</span>
              </div>
            )}
          </div>

          {/* Unified N° Facture & Mode de paiement right above "Vendre & Créer Facture" */}
          <div className="border-t border-[#E2EAF4] pt-3 space-y-2.5 text-xs">
            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0F2A4A] dark:text-white">N° Facture</span>
                <span className="text-[10px] text-[#64748B] tabular-nums">
                  Dernière : {lastInvoiceNumber || 'Aucune'}
                </span>
              </div>
              <input
                type="text"
                value={invoiceNumberInput}
                onChange={(e) => {
                  setInvoiceNumberInput(e.target.value);
                  setIsInvoiceDirty(true);
                  setInvoiceError(null);
                }}
                onBlur={() => {
                  if (invoiceNumberInput.trim()) {
                    setInvoiceNumberInput(
                      normalizeDocNumberInput('Facture', invoiceNumberInput, currentSaleYear)
                    );
                  } else {
                    setInvoiceNumberInput(suggestedNextInvoice);
                    setIsInvoiceDirty(false);
                  }
                }}
                placeholder={suggestedNextInvoice}
                className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                  isInvoiceDuplicateLive || invoiceError ? 'border-red-500 ring-1 ring-red-400' : ''
                }`}
              />
              {(isInvoiceDuplicateLive || invoiceError) && (
                <span className="block text-[10px] font-bold text-red-600">
                  {invoiceError || 'Ce numéro existe déjà !'}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#0F2A4A] dark:text-white">Mode de paiement</span>
              <select
                value={normalizePaymentDisplay(payment)}
                onChange={(e) => {
                  const nextPay = e.target.value as PaymentMethod;
                  setPayment(nextPay);
                  setPlafondBlock(null);
                  setPaymentRefError(null);
                  if (nextPay === 'Espèces') setPaymentRef('');
                }}
                className="mx-input w-full px-3 py-2"
              >
                {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            {paymentRefCfg.show && (
              <label className="block space-y-1">
                <span className="font-semibold text-[#0F2A4A] dark:text-white">
                  {paymentRefCfg.label}{' '}
                  {paymentRefCfg.required && <span className="text-red-600">*</span>}
                </span>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => {
                    setPaymentRef(e.target.value);
                    setPaymentRefError(null);
                  }}
                  placeholder={paymentRefCfg.placeholder}
                  className={`mx-input w-full px-3 py-2 tabular-nums ${
                    paymentRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                {paymentRefError && (
                  <span className="block text-[10px] font-bold text-red-600">
                    {paymentRefError}
                  </span>
                )}
              </label>
            )}
          </div>

          <button
            disabled={cart.length === 0 || isInvoiceDuplicateLive}
            onClick={() => finalizeSale()}
            className="mx-btn-primary w-full py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" /> {t('Vendre & Créer Facture', 'بيع وإنشاء فاتورة', 'Complete Sale & Invoice')}
          </button>
        </div>
      </div>

      {/* Recent Sales — Cards on mobile, Table on desktop */}
      <div className="mx-card p-4 sm:p-5 min-w-0">
        <h2 className="text-[18px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.5] text-start mb-3">{t('Dernières ventes', 'آخر المبيعات', 'Recent Sales')}</h2>
        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {visibleSales.map((s) => (
            <div
              key={s.id}
              {...getSelectionGestureProps({
                onToggle: () => toggleSaleSelection(s.id),
                hasSelection: selectedSaleIds.length > 0,
              })}
              className={`rounded-2xl border p-3.5 space-y-2 text-xs ${selectedSaleIds.includes(s.id) ? 'border-[#FF7A00] ring-2 ring-[#FF7A00]/30 bg-[#FFF4E8]/40' : 'border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  {selectedSaleIds.length > 0 && (
                    <SelectCheckbox
                      checked={selectedSaleIds.includes(s.id)}
                      onToggle={() => toggleSaleSelection(s.id)}
                      label={`Sélectionner ${s.invoiceNumber}`}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)}</div>
                    <div className="text-[#64748B] tabular-nums">{s.date}</div>
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <div className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(s.total)}</div>
                  {canSeeFinance && <div className="text-[11px] font-semibold text-[#1A3A7A] dark:text-[#FF7A00] tabular-nums">+{formatMAD(s.profit)}</div>}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10">
                <div className="min-w-0 text-[#334155] dark:text-slate-200">
                  <span className="font-medium break-words">{s.clientName}</span> · {normalizePaymentDisplay(s.payment)}
                  {s.paymentReference?.trim() && (
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      {formatPaymentWithRef(s.payment, s.paymentReference, 'list')}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailSale(s)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0F2A4A] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditSaleNumError(null);
                      setEditSalePayRefError(null);
                      setEditingSale({
                        ...s,
                        invoiceNumber: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                        payment: normalizePaymentDisplay(s.payment) as PaymentMethod,
                      });
                    }}
                    className="p-1.5 rounded-lg bg-[#FF7A00]/10 text-[#FF7A00] hover:bg-[#FF7A00] hover:text-white cursor-pointer"
                    title="Modifier"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {canDeleteSale && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSale(s)}
                      className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-600 hover:text-white cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPrintDoc({
                        id: s.id,
                        number: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                        type: 'Facture',
                        date: s.date,
                        partyName: s.clientName,
                        partyType: 'Client',
                        city: s.city,
                        address: s.city,
                        phone: state.settings.phone,
                        items: s.items.map((i) => ({ productId: i.productId, name: `${i.name} (${i.size})`, qty: i.qty, unitPrice: i.unitSalePrice })),
                        subtotal: s.subtotal,
                        deliveryFee: s.deliveryFee,
                        tvaRate:
                          s.tva > 0 && s.subtotal > 0
                            ? Math.round((s.tva / s.subtotal) * 100)
                            : 0,
                        tvaAmount: s.tva,
                        total: s.total,
                        payment: s.payment,
                        paymentReference: s.paymentReference,
                        createdBy: s.commercialName,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[#1A3A7A] dark:text-white font-semibold hover:underline shrink-0 px-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EAF4] text-[#777777]">
                {selectedSaleIds.length > 0 && (
                  <th className="py-2 pe-2 w-9 text-center">
                    <SelectCheckbox
                      checked={visibleSales.length > 0 && visibleSales.every((s) => selectedSaleIds.includes(s.id))}
                      onToggle={() => {
                        const allSel = visibleSales.length > 0 && visibleSales.every((s) => selectedSaleIds.includes(s.id));
                        setSelectedSaleIds(allSel ? [] : visibleSales.map((s) => s.id));
                      }}
                      label={t('Tout sélectionner', 'تحديد الكل', 'Select all')}
                    />
                  </th>
                )}
                <th className="py-2 pe-2 text-start">{t('Facture', 'الفاتورة', 'Invoice')}</th>
                <th className="py-2 px-2 text-start">{t('Date', 'التاريخ', 'Date')}</th>
                <th className="py-2 px-2 text-start">{t('Client', 'العميل', 'Client')}</th>
                <th className="py-2 px-2 text-start">{t('Paiement', 'الدفع', 'Payment')}</th>
                <th className="py-2 px-2 text-end">{t('Total', 'الإجمالي', 'Total')}</th>
                {canSeeFinance && <th className="py-2 px-2 text-end">{t('Profit', 'الربح', 'Profit')}</th>}
                <th className="py-2 ps-2 text-end">{t('Action', 'إجراء', 'Action')}</th>
              </tr>
            </thead>
            <tbody>
              {visibleSales.map((s) => (
                <tr
                  key={s.id}
                  {...getSelectionGestureProps({
                    onToggle: () => toggleSaleSelection(s.id),
                    hasSelection: selectedSaleIds.length > 0,
                  })}
                  className={`border-b border-[#F2F6FC] last:border-0 ${selectedSaleIds.includes(s.id) ? 'bg-[#FFF4E8]/70' : ''}`}
                >
                  {selectedSaleIds.length > 0 && (
                    <td className="py-2.5 pe-2 text-center">
                      <SelectCheckbox
                        checked={selectedSaleIds.includes(s.id)}
                        onToggle={() => toggleSaleSelection(s.id)}
                        label={`Sélectionner ${s.invoiceNumber}`}
                      />
                    </td>
                  )}
                  <td className="py-2.5 pe-2 font-semibold text-[#000000] tabular-nums">{formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)}</td>
                  <td className="py-2.5 px-2 tabular-nums text-[#64748B]">{s.date}</td>
                  <td className="py-2.5 px-2">{s.clientName}</td>
                  <td className="py-2.5 px-2">
                    <div>{normalizePaymentDisplay(s.payment)}</div>
                    {s.paymentReference?.trim() && (
                      <div className="text-[11px] text-[#64748B] tabular-nums">
                        {formatPaymentWithRef(s.payment, s.paymentReference, 'list')}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-end tabular-nums font-bold">{formatMAD(s.total)}</td>
                  {canSeeFinance && <td className="py-2.5 px-2 text-end tabular-nums text-[#1A3A7A] font-semibold">+{formatMAD(s.profit)}</td>}
                  <td className="py-2.5 ps-2 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailSale(s)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F2A4A] hover:bg-[#163B66] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> {t('Voir Détails', 'عرض التفاصيل', 'View Details')}
                      </button>
                      {canEditSale && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditSaleNumError(null);
                            setEditSalePayRefError(null);
                            setEditingSale({
                              ...s,
                              invoiceNumber: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                              payment: normalizePaymentDisplay(s.payment) as PaymentMethod,
                            });
                          }}
                          title="Modifier"
                          className="p-1.5 rounded-lg bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDeleteSale && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSale(s)}
                          title="Supprimer"
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            id: s.id,
                            number: formatDocNumberDisplay('Facture', s.invoiceNumber, s.date),
                            type: 'Facture',
                            date: s.date,
                            partyName: s.clientName,
                            partyType: 'Client',
                            city: s.city,
                            address: s.city,
                            phone: state.settings.phone,
                            items: s.items.map((i) => ({ productId: i.productId, name: `${i.name} (${i.size})`, qty: i.qty, unitPrice: i.unitSalePrice })),
                            subtotal: s.subtotal,
                            deliveryFee: s.deliveryFee,
                            tvaRate:
                              s.tva > 0 && s.subtotal > 0
                                ? Math.round((s.tva / s.subtotal) * 100)
                                : 0,
                            tvaAmount: s.tva,
                            total: s.total,
                            payment: s.payment,
                            paymentReference: s.paymentReference,
                            createdBy: s.commercialName,
                          })
                        }
                        title={t('Imprimer', 'طباعة', 'Print')}
                        className="p-1.5 rounded-lg text-[#1A3A7A] hover:bg-[#F2F6FC] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sale Detail Modal */}
      {detailSale && (() => {
        const totalQty = detailSale.items.reduce((acc, it) => acc + it.qty, 0);
        const isPaid = detailSale.payment !== 'Crédit';
        return (
          <ModalPortal
            onClose={() => setDetailSale(null)}
            ariaLabel={`Détails vente ${formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date)}`}
            zIndexClass="z-[100]"
            overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-card w-full max-w-xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden text-xs shadow-2xl"
            >
              <div className="sticky top-0 z-10 shrink-0 px-5 py-4 bg-white border-b border-[#E8ECF1] flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0F2A4A]/10 text-[#0F2A4A] font-bold text-[11px]">
                      Vente · {formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border font-bold text-[11px] ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {isPaid ? 'Payé' : 'En attente'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#0F2A4A]">{detailSale.clientName}</h3>
                  <div className="text-[11px] text-[#64748B]">
                    Date : <strong>{detailSale.date}</strong> · Ville : <strong>{detailSale.city}</strong>
                  </div>
                </div>
                <ModalCloseButton onClick={() => setDetailSale(null)} label="Fermer" />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#F8FAFD] border border-[#E8ECF1] rounded-xl p-3.5 tabular-nums">
                  <div>
                    <div className="text-[#64748B]">Date</div>
                    <div className="font-bold text-[#0F2A4A]">{detailSale.date}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Quantité totale</div>
                    <div className="font-bold text-[#0F2A4A]">{totalQty} {unitShort}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Mode de paiement</div>
                    <div className="font-bold text-[#0F2A4A] tabular-nums">
                      {formatPaymentWithRef(detailSale.payment, detailSale.paymentReference, 'list')}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8ECF1] overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#0F2A4A]/[0.05] border-b border-[#E8ECF1] font-bold text-[#0F2A4A]">
                    Produits vendus ({detailSale.items.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#E8ECF1] text-[#64748B] bg-white">
                          <th className="px-3 py-2 text-start font-bold">Produit</th>
                          <th className="px-3 py-2 text-start font-bold">Taille</th>
                          <th className="px-3 py-2 text-end font-bold">Qté</th>
                          <th className="px-3 py-2 text-end font-bold">Prix unit.</th>
                          <th className="px-3 py-2 text-end font-bold">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F6]">
                        {detailSale.items.map((it, idx) => (
                          <tr key={idx} className="bg-white">
                            <td className="px-3 py-2 font-semibold text-[#0F2A4A]">{it.name}</td>
                            <td className="px-3 py-2">
                              <span className="px-1.5 py-0.5 rounded bg-[#0F2A4A] text-white font-bold text-[10px]">
                                {it.size}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-end tabular-nums font-bold">{it.qty}</td>
                            <td className="px-3 py-2 text-end tabular-nums">{formatMAD(it.unitSalePrice)}</td>
                            <td className="px-3 py-2 text-end tabular-nums font-bold text-[#FF7A00]">
                              {formatMAD(it.qty * it.unitSalePrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8ECF1] bg-[#F8FAFD] p-3.5 space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Sous-total</span>
                    <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.subtotal)}</span>
                  </div>
                  {detailSale.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Livraison</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.deliveryFee)}</span>
                    </div>
                  )}
                  {detailSale.tva > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">TVA</span>
                      <span className="font-semibold text-[#0F2A4A]">{formatMAD(detailSale.tva)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#E2EAF4] text-sm font-bold text-[#0F2A4A]">
                    <span>Total</span>
                    <span className="text-[#FF7A00]">{formatMAD(detailSale.total)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8ECF1]">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSale({
                        ...detailSale,
                        invoiceNumber: formatDocNumberDisplay('Facture', detailSale.invoiceNumber, detailSale.date),
                      })
                    }
                    className="mx-btn-outline px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#FF7A00]" /> Modifier
                  </button>
                  {canDeleteSale && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSale(detailSale)}
                      className="ms-auto px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                  )}
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Edit Sale Modal */}
      {editingSale && (
        <ModalPortal
          onClose={() => setEditingSale(null)}
          ariaLabel={`Modifier vente ${formatDocNumberDisplay('Facture', editingSale.invoiceNumber, editingSale.date)}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const editYear = getDocYearFromDate(editingSale.date);
              const normNum = normalizeDocNumberInput('Facture', editingSale.invoiceNumber, editYear);
              if (!normNum) {
                setEditSaleNumError('Veuillez saisir un N° de facture');
                return;
              }
              if (
                isDuplicateDocNumber(
                  'Facture',
                  normNum,
                  state.documents,
                  state.sales,
                  undefined,
                  editingSale.id,
                  editYear
                )
              ) {
                setEditingSale({ ...editingSale, invoiceNumber: normNum });
                setEditSaleNumError('Ce numéro existe déjà !');
                return;
              }
              const payErr = validatePaymentRef(editingSale.payment, editingSale.paymentReference);
              if (payErr) {
                setEditSalePayRefError(payErr);
                return;
              }
              setEditSaleNumError(null);
              setEditSalePayRefError(null);
              setConfirmEditSale({ ...editingSale, invoiceNumber: normNum });
            }}
            className="mx-card w-full max-w-sm overflow-hidden text-xs shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[#E8ECF1] flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0F2A4A]">
                Modifier {formatDocNumberDisplay('Facture', editingSale.invoiceNumber, editingSale.date)}
              </h3>
              <ModalCloseButton onClick={() => setEditingSale(null)} label="Annuler" />
            </div>
            <div className="p-5 space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">N° Facture</span>
                <input
                  value={editingSale.invoiceNumber}
                  onChange={(e) => {
                    setEditingSale({ ...editingSale, invoiceNumber: e.target.value });
                    setEditSaleNumError(null);
                  }}
                  onBlur={() => {
                    if (editingSale.invoiceNumber.trim()) {
                      setEditingSale({
                        ...editingSale,
                        invoiceNumber: normalizeDocNumberInput(
                          'Facture',
                          editingSale.invoiceNumber,
                          getDocYearFromDate(editingSale.date)
                        ),
                      });
                    }
                  }}
                  className={`mx-input w-full px-3 py-2 tabular-nums font-semibold ${
                    editSaleNumError ? 'border-red-500 ring-1 ring-red-400' : ''
                  }`}
                />
                <span className="block text-[10px] text-[#64748B] tabular-nums">
                  Dernière : {getLastDocNumber('Facture', state.documents, state.sales, getDocYearFromDate(editingSale.date)) || 'Aucune'}
                </span>
                {editSaleNumError && (
                  <span className="block text-[10px] font-bold text-red-600">{editSaleNumError}</span>
                )}
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Client</span>
                <input
                  value={editingSale.clientName}
                  onChange={(e) => setEditingSale({ ...editingSale, clientName: e.target.value })}
                  className="mx-input w-full px-3 py-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Mode de paiement</span>
                <select
                  value={normalizePaymentDisplay(editingSale.payment)}
                  onChange={(e) => {
                    const nextPay = e.target.value as PaymentMethod;
                    setEditSalePayRefError(null);
                    setEditingSale({
                      ...editingSale,
                      payment: nextPay,
                      paymentReference:
                        nextPay === 'Espèces' ? undefined : editingSale.paymentReference || '',
                    });
                  }}
                  className="mx-input w-full px-3 py-2"
                >
                  {UNIFIED_PAYMENT_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {!UNIFIED_PAYMENT_OPTIONS.includes(
                    normalizePaymentDisplay(editingSale.payment) as (typeof UNIFIED_PAYMENT_OPTIONS)[number]
                  ) && (
                    <option value={editingSale.payment}>{editingSale.payment}</option>
                  )}
                </select>
              </label>
              {(() => {
                const editRefCfg = getPaymentRefConfig(editingSale.payment);
                if (!editRefCfg.show) return null;
                return (
                  <label className="block space-y-1">
                    <span className="font-bold text-[#0F2A4A]">
                      {editRefCfg.label}{' '}
                      {editRefCfg.required && <span className="text-red-600">*</span>}
                    </span>
                    <input
                      type="text"
                      value={editingSale.paymentReference || ''}
                      onChange={(e) => {
                        setEditSalePayRefError(null);
                        setEditingSale({ ...editingSale, paymentReference: e.target.value });
                      }}
                      placeholder={editRefCfg.placeholder}
                      className={`mx-input w-full px-3 py-2 tabular-nums ${
                        editSalePayRefError ? 'border-red-500 ring-1 ring-red-400' : ''
                      }`}
                    />
                    {editSalePayRefError && (
                      <span className="block text-[10px] font-bold text-red-600">
                        {editSalePayRefError}
                      </span>
                    )}
                  </label>
                );
              })()}
              <label className="block space-y-1">
                <span className="font-bold text-[#0F2A4A]">Ville</span>
                <input
                  value={editingSale.city}
                  onChange={(e) => setEditingSale({ ...editingSale, city: e.target.value })}
                  className="mx-input w-full px-3 py-2"
                />
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E8ECF1] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSale(null)}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-[#0F2A4A] font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-4 py-2 font-bold">
                Sauvegarder
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Mandatory Confirmation Modals for Sales */}
      <ConfirmActionModal
        open={Boolean(confirmDeleteSale)}
        variant="danger"
        zIndexClass="z-[135]"
        title="Supprimer la vente ?"
        message={`Es-tu sûr de vouloir supprimer la vente ${confirmDeleteSale ? formatDocNumberDisplay('Facture', confirmDeleteSale.invoiceNumber, confirmDeleteSale.date) : ''} (${confirmDeleteSale?.clientName || ''}) ?`}
        details={
          confirmDeleteSale
            ? `Date : ${confirmDeleteSale.date} · Total : ${formatMAD(confirmDeleteSale.total)} · Paiement : ${confirmDeleteSale.payment}`
            : undefined
        }
        cancelLabel="Annuler"
        confirmLabel="Oui, Supprimer"
        onCancel={() => setConfirmDeleteSale(null)}
        onConfirm={() => {
          if (confirmDeleteSale) executeDeleteSale(confirmDeleteSale);
          setConfirmDeleteSale(null);
        }}
      />

      <ConfirmActionModal
        open={Boolean(confirmEditSale)}
        variant="primary"
        zIndexClass="z-[135]"
        title="Modifier la vente ?"
        message={`Es-tu sûr de vouloir modifier la vente ${confirmEditSale ? formatDocNumberDisplay('Facture', confirmEditSale.invoiceNumber, confirmEditSale.date) : ''} (${confirmEditSale?.clientName || ''}) ?`}
        details="Si tu cliques Annuler, aucune modification ne sera enregistrée."
        cancelLabel="Annuler"
        confirmLabel="Oui, Modifier"
        onCancel={() => setConfirmEditSale(null)}
        onConfirm={() => {
          if (confirmEditSale) executeEditSale(confirmEditSale);
          setConfirmEditSale(null);
        }}
      />

      <GlobalSelectionBar
        items={selectedSaleObjs.map((s) => ({
          id: s.id,
          nom: `${formatDocNumberDisplay('Facture', s.invoiceNumber, s.date)} — ${s.clientName}`,
        }))}
        pageLabel="Ventes / Factures"
        typeLabel="Vente"
        canDelete={canDeleteSale}
        onDeleteConfirm={handleBulkDeleteSales}
        onExport={handleBulkExportSales}
        onClear={() => setSelectedSaleIds([])}
      />
    </div>
  );
};
