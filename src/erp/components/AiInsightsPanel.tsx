import React, { useState } from 'react';
import { Sparkles, Send, RefreshCw, AlertCircle } from 'lucide-react';
import { useApp } from '../store';
import { getLangOption } from '../i18n';

export const AiInsightsPanel: React.FC = () => {
  const { state, language, t } = useApp();
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    {
      label: t('Prévoir ruptures', 'توقع نفاد المخزون', 'Forecast Stockouts'),
      query: t(
        'Analyse le stock actuel magasin + dépôt et prédis quelles huiles risquent la rupture cette semaine.',
        'حلل المخزون الحالي في المتجر والمستودع وتوقع أي زيوت مهددة بالنفاد هذا الأسبوع.',
        'Analyze current shop and warehouse inventory and predict which oils risk running out this week.'
      ),
    },
    {
      label: t('Clients à relancer', 'العملاء الواجب متابعتهم', 'Clients to Follow Up'),
      query: t(
        'Liste les clients proches du plafond de crédit ou avec dettes anciennes à relancer en priorité.',
        'اعرض قائمة العملاء القريبين من سقف الائتمان أو ذوي الديون القديمة الواجب متابعتهم أولاً.',
        'List clients near their credit limit or with overdue balances to follow up on first.'
      ),
    },
    {
      label: t('Optimiser marges', 'تحسين الهوامش', 'Optimize Margins'),
      query: t(
        'Suggère les meilleurs ajustements de prix et packs promotionnels pour protéger la marge.',
        'اقترح أفضل تعديلات الأسعار والعروض الترويجية لحماية هامش الربح.',
        'Suggest the best price adjustments and promo packs to protect profit margins.'
      ),
    },
    {
      label: t('Résumé du jour', 'ملخص اليوم', 'Daily Summary'),
      query: t(
        'Fais un résumé exécutif rapide des ventes, profit net, commandes et actions urgentes du jour.',
        'قدّم ملخصًا تنفيذيًا سريعًا للمبيعات والربح الصافي والطلبات والإجراءات العاجلة لليوم.',
        'Give a quick executive summary of today’s sales, net profit, orders, and urgent actions.'
      ),
    },
  ];

  const askAi = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (!q || loading) return;
    setLoading(true);
    setError('');
    setReply('');
    try {
      const lowThreshold = Math.max(1, Number(state.settings.stockLowThreshold) || 10);
      const qLow = q.toLowerCase();
      const totalSales = state.sales.reduce((a, b) => a + (Number(b.total) || 0), 0);
      const totalProfit = state.sales.reduce((a, b) => a + (Number(b.profit) || 0), 0);
      const totalExpenses = state.expenses.reduce((a, b) => a + (Number(b.amount) || 0), 0);
      const netProfit = totalProfit - totalExpenses;
      const newOrders = state.orders.filter((o) => o.status === 'Nouveau').length;
      const lowStock = state.products
        .map((p) => ({
          name: `${p.name} ${p.size}`,
          total: (Number(p.stockShop) || 0) + (Number(p.stockWarehouse) || 0),
          sold: Number(p.soldThisMonth) || 0,
        }))
        .filter((x) => x.total <= lowThreshold)
        .sort((a, b) => a.total - b.total);
      const debtClients = state.clients
        .filter((c) => (Number(c.debt) || 0) > 0)
        .sort((a, b) => (Number(b.debt) || 0) - (Number(a.debt) || 0));
      const totalDebt = debtClients.reduce((a, c) => a + (Number(c.debt) || 0), 0);

      let result = '';
      if (qLow.includes('rupture') || qLow.includes('stock') || qLow.includes('نفاد') || qLow.includes('المخزون')) {
        result =
          lowStock.length === 0
            ? t('Aucune rupture détectée. Tous les produits sont au-dessus du seuil.', 'لا يوجد نفاد للمخزون حاليًا. كل المنتجات فوق الحد الأدنى.', 'No stockouts detected.')
            : [
                t(`Produits à surveiller (${lowStock.length}) :`, `منتجات يجب مراقبتها (${lowStock.length}) :`, `Products to watch (${lowStock.length}):`),
                ...lowStock.slice(0, 8).map((p, i) => `${i + 1}. ${p.name} — ${t('Reste', 'باقي', 'Left')}: ${p.total}`),
              ].join('\n');
      } else if (qLow.includes('client') || qLow.includes('dette') || qLow.includes('relance') || qLow.includes('العملاء') || qLow.includes('ديون')) {
        result =
          debtClients.length === 0
            ? t('Aucun client avec dette à relancer.', 'لا يوجد عملاء عليهم ديون للمتابعة.', 'No overdue clients.')
            : [
                t(`Clients prioritaires à relancer (Total : ${totalDebt.toLocaleString('fr-FR')} DH) :`, `العملاء ذوو الأولوية للمتابعة (المجموع : ${totalDebt.toLocaleString('fr-FR')} DH) :`, `Priority clients to follow up (Total: ${totalDebt.toLocaleString('fr-FR')} DH):`),
                ...debtClients.slice(0, 8).map((c, i) => `${i + 1}. ${c.name} — ${Number(c.debt).toLocaleString('fr-FR')} DH`),
              ].join('\n');
      } else if (qLow.includes('marge') || qLow.includes('prix') || qLow.includes('هوامش') || qLow.includes('الأسعار')) {
        const marginPct = totalSales > 0 ? Math.round((totalProfit / totalSales) * 100) : 0;
        const lowMarginProds = state.products
          .filter((p) => p.purchasePrice > 0 && p.salePrice > 0 && (p.salePrice - p.purchasePrice) / p.salePrice < 0.15)
          .slice(0, 5);
        result = [
          t(`Marge brute moyenne actuelle : ${marginPct}% (${totalProfit.toLocaleString('fr-FR')} DH).`, `متوسط هامش الربح الحالي : ${marginPct}% (${totalProfit.toLocaleString('fr-FR')} DH).`, `Current average gross margin: ${marginPct}%.`),
          lowMarginProds.length > 0
            ? t(`Produits à marge faible (<15%) : ${lowMarginProds.map((p) => p.name).join(', ')}.`, `منتجات بهامش ضعيف (<15%) : ${lowMarginProds.map((p) => p.name).join('، ')}.`, `Low margin products: ${lowMarginProds.map((p) => p.name).join(', ')}.`)
            : t('Toutes les marges enregistrées sont saines (>15%).', 'كل الهوامش المسجلة جيدة (>15%).', 'All recorded margins are healthy (>15%).'),
        ].join('\n');
      } else {
        result = [
          t(`Résumé local STE BELHAJ SUD :`, `ملخص محلي STE BELHAJ SUD :`, `Local Summary:`),
          `• ${t('Ventes totales', 'إجمالي المبيعات', 'Total sales')} : ${totalSales.toLocaleString('fr-FR')} DH`,
          `• ${t('Dépenses', 'المصاريف', 'Expenses')} : ${totalExpenses.toLocaleString('fr-FR')} DH`,
          `• ${t('Résultat net estimé', 'الربح الصافي التقريبي', 'Estimated net')} : ${netProfit.toLocaleString('fr-FR')} DH`,
          `• ${t('Dettes clients', 'ديون العملاء', 'Client debts')} : ${totalDebt.toLocaleString('fr-FR')} DH`,
          `• ${t('Alertes stock', 'تنبيهات المخزون', 'Stock alerts')} : ${lowStock.length} · ${t('Nouvelles commandes', 'طلبات جديدة', 'New orders')} : ${newOrders}`,
        ].join('\n');
      }
      setReply(result);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#0F3A66]/85 rounded-[16px] border border-[#E5E7EB] dark:border-[#1B8FE0]/70 shadow-[0_2px_12px_rgba(15,42,92,0.04)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF3E8] border border-[#FFD7B8] flex items-center justify-center text-[#FF6B00] shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-[19px] font-bold text-[#0F2A5C] dark:text-white leading-snug text-start">
              {t('Recommandations & Insights IA', 'توصيات وتحليلات ذكية', 'AI Recommendations & Insights')}
            </h2>
            <p className="text-[13px] text-[#6B7280] dark:text-neutral-300 mt-0.5">
              {t(
                'Analyse en temps réel des ventes, stocks, marges et dettes',
                'تحليل مباشر للمبيعات والمخزون والهوامش والديون',
                'Real-time analysis of sales, stock, margins, and receivables'
              )}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#F3F4F6] text-[12px] font-semibold text-[#0F2A5C]">
          {getLangOption(language).label}
        </span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        {quickPrompts.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setPrompt(qp.query);
              askAi(qp.query);
            }}
            className="px-4 py-2 rounded-xl bg-white dark:bg-white/10 border border-[#E5E7EB] dark:border-white/20 text-[#0F2A5C] dark:text-white text-[13px] font-semibold shadow-[0_1px_2px_rgba(15,42,92,0.04)] hover:border-[#FF6B00] hover:bg-[#FFF7F0] hover:text-[#FF6B00] transition disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {qp.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askAi();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t(
            'Posez une question sur votre activité...',
            'اسأل عن المخزون أو الأرباح أو العملاء...',
            'Ask a question about your business...'
          )}
          className="flex-1 h-12 px-4 rounded-xl bg-[#F8F9FB] dark:bg-white/10 border border-[#D1D5DB] dark:border-white/20 text-[14px] text-[#0F2A5C] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none focus:bg-white focus:border-[#FF6B00] focus:ring-2 focus:ring-[#FF6B00]/15 transition"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="h-12 px-6 rounded-xl bg-[#FF6B00] hover:bg-[#E86000] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_16px_-4px_rgba(255,107,0,0.38)] transition disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {t('Analyser', 'تحليل', 'Analyze')}
        </button>
      </form>

      {error && (
        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {reply && (
        <div className="p-4 rounded-xl bg-[#F8F9FB] dark:bg-[#1A1A1A] border border-[#E5E7EB] text-[13px] sm:text-[14px] leading-relaxed text-[#0F2A5C] dark:text-neutral-100 whitespace-pre-wrap">
          {reply}
        </div>
      )}
    </div>
  );
};
