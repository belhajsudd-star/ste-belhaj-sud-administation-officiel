import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Star,
  Plus,
  Phone,
  CheckCircle2,
  XCircle,
  FileText,
  Truck,
  Building2,
  Lock,
  Edit3,
  Trash2,
  MessageCircle,
  Eye,
  Search,
  Printer,
  KeyRound,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../store';
import {
  canRoleDoAction,
  resolveRoleIdForUser,
} from '../utils/rolesStore';
import {
  Client,
  ClientPaymentPreference,
  ClientType,
  EmployeeAccess,
  Order,
  OrderStatus,
  Worker,
  WorkerPaymentMode,
  WorkerStatus,
  WorkerType,
} from '../types';
import { formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { translateTerm } from '../i18n';
import { getDocYearFromDate, getNextDocNumber } from '../utils/docCounters';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import { ClientFormModal } from '../components/ClientFormModal';
import { ClientDeleteConfirmModal } from '../components/ClientDeleteConfirmModal';
import { ClientDetailModal } from '../components/ClientDetailModal';
import { PrintLayout, PrintLayoutSheet, paginatePrintRows } from '../components/PrintLayout';
import { getCompanyInfo } from '../utils/companyInfo';
import { WorkerFormModal } from '../components/WorkerFormModal';
import { WorkerDeleteConfirmModal } from '../components/WorkerDeleteConfirmModal';
import { WorkerDetailModal } from '../components/WorkerDetailModal';
import {
  getClientInitials,
  getDebtStatus,
  getLoyaltyTier,
  getWhatsAppHref,
} from '../utils/clientUtils';
import { GlobalSelectionBar, SelectCheckbox, getSelectionGestureProps } from '../components/GlobalSelectionBar';
import { exportRowsToCsv, moveItemsToGlobalTrash } from '../utils/globalTrash';
import {
  calcWorkerGross,
  calcWorkerNetDue,
  getWorkerCddAlert,
  getWorkerEffectiveStatus,
  getWorkerInitials,
  getWorkerStatusBadge,
} from '../utils/workerUtils';
import { PartnerPaymentMethod } from '../types';
import { PartnerFormModal } from '../components/PartnerFormModal';
import { PartnerDeleteConfirmModal } from '../components/PartnerDeleteConfirmModal';
import { PartnerDetailModal } from '../components/PartnerDetailModal';
import { PartnerOrderModal } from '../components/PartnerOrderModal';
import {
  distributorToUnified,
  getContractEndAlert,
  getPartnerInitials,
  getPartnerPendingOrdersCount,
  supplierToUnified,
  unifiedToDistributor,
  unifiedToSupplier,
  UnifiedPartnerRecord,
} from '../utils/partnerUtils';

/* ---------------- 5. ORDERS (Site 1 + Chat) ---------------- */
export { OrdersSite1Page as OrdersPage } from './OrdersSite1Page';

/* ---------------- 6. CLIENTS ---------------- */
const CLIENT_TYPE_FILTERS: Array<'ALL' | ClientType> = [
  'ALL',
  'Garage',
  'Distributeur',
  'Entreprise',
  'Particulier',
  'Atelier',
];

export const ClientsPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    rolesStore,
    canDo,
    logTaskActivity,
    focusTarget,
    setFocusTarget,
    clearFocusTarget,
    setActivePage,
    addSecurityLog,
    triggerBackup,
    showToast,
    t,
    language,
  } = useApp();
  const activeRoleId = resolveRoleIdForUser(currentUser, rolesStore);
  const isDriverOnly = activeRoleId === 'driver';
  const isCommercialScoped = activeRoleId === 'commercial';
  const canCreateClients = canRoleDoAction(currentUser, 'clients', 'create', rolesStore);
  const canEditClients = canRoleDoAction(currentUser, 'clients', 'edit', rolesStore);
  const canDeleteClients = canDo('delete_records');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ClientType>('ALL');
  const [formModal, setFormModal] = useState<{ mode: 'create' | 'edit'; client: Client | null } | null>(null);
  const [detailClientId, setDetailClientId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [highlightedClientId, setHighlightedClientId] = useState<string | null>(null);
  const [printingClient, setPrintingClient] = useState<Client | null>(null);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const clientRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setSelectedClientIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.clients.map((c) => c.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.clients]);

  const toggleClientSelection = (id: string) => {
    setSelectedClientIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedClientObjs = state.clients.filter((c) => selectedClientIds.includes(c.id));

  const handleBulkDeleteClients = () => {
    if (!canDeleteClients || selectedClientObjs.length === 0) return;
    const ids = new Set(selectedClientIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedClientObjs.map((c) => ({
        id: c.id,
        nom: c.name,
        type: 'Client',
        page: 'Clients',
        data: c,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => !ids.has(c.id)),
    }));
    logTaskActivity(
      'Suppression Clients (Corbeille)',
      `${currentUser?.name || 'Utilisateur'} a déplacé ${selectedClientObjs.length} client(s) vers la Corbeille`
    );
    setSelectedClientIds([]);
    showToast(
      t(
        `✅ ${selectedClientObjs.length} client(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedClientObjs.length} عميل و مشاو لـ Corbeille`,
        `✅ ${selectedClientObjs.length} client(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportClients = () => {
    if (selectedClientObjs.length === 0) return;
    exportRowsToCsv(
      'clients-belhaj-sud',
      ['ID', 'Nom', 'Type', 'Téléphone', 'Ville', 'Adresse', 'Dette (DH)', 'Plafond (DH)'],
      selectedClientObjs.map((c) => [
        c.id,
        c.name,
        c.type,
        c.phone,
        c.city,
        c.address || '',
        c.debt,
        c.creditLimit,
      ])
    );
    showToast(
      t(
        `📤 ${selectedClientObjs.length} client(s) exporté(s) en CSV`,
        `📤 تم تصدير ${selectedClientObjs.length} عميل فـ Excel/CSV`,
        `📤 ${selectedClientObjs.length} client(s) exported to CSV`
      ),
      'success'
    );
  };

  const detailClient = detailClientId
    ? state.clients.find((c) => c.id === detailClientId) || null
    : null;

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'clients') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setFormModal({ mode: 'create', client: null });
      return;
    }
    const matched =
      (focusTarget.id && state.clients.find((c) => c.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.clients.find((c) => c.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setSearch('');
    setTypeFilter('ALL');
    setHighlightedClientId(matched.id);
    setDetailClientId(matched.id);
    window.setTimeout(() => {
      clientRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.clients, clearFocusTarget]);

  const visibleClients = state.clients.filter((c) => {
    const allowed = isCommercialScoped ? c.commercialId === currentUser?.id : true;
    if (!allowed) return false;
    if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.contactName || '').toLowerCase().includes(q) ||
      (c.district || '').toLowerCase().includes(q) ||
      (c.ice || '').toLowerCase().includes(q) ||
      c.type.toLowerCase().includes(q)
    );
  });

  const handleSaveClient = (saved: Client) => {
    const isEdit = formModal?.mode === 'edit';
    setState((prev) => ({
      ...prev,
      clients: isEdit
        ? prev.clients.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev.clients],
    }));
    addSecurityLog(
      isEdit ? 'Modification Client' : 'Nouveau Client',
      `${saved.name} (${saved.type}) — ${saved.city || '—'}`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setFormModal(null);
    showToast(
      isEdit
        ? `Modifications enregistrées pour ${saved.name}`
        : `Client ${saved.name} ajouté avec succès`,
      'success'
    );
  };

  const handleConfirmDeleteClient = (target: Client) => {
    if (!canDeleteClients) {
      showToast(t('Seul le Gérant (ou rôle autorisé) peut supprimer un client', 'المدير فقط يمكنه حذف العميل', 'Only Manager (or authorized role) can delete a client'), 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== target.id),
    }));
    if (detailClientId === target.id) setDetailClientId(null);
    logTaskActivity(
      'Suppression Client',
      `${currentUser?.name || 'Utilisateur'} a supprimé le client ${target.name} (dette ${formatMAD(target.debt)})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setDeleteTarget(null);
    showToast(`Client ${target.name} supprimé définitivement`, 'success');
  };

  const handleRecordPayment = (
    client: Client,
    amount: number,
    method: ClientPaymentPreference,
    note: string
  ) => {
    const cleanAmt = Math.max(0, Number(amount) || 0);
    if (cleanAmt <= 0) return;
    const summary = `Règlement Dette (${method})${note ? ` · ${note}` : ''}`;
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.id === client.id
          ? {
              ...c,
              debt: Math.max(0, (c.debt || 0) - cleanAmt),
              history: [
                {
                  date: todayDate(),
                  summary,
                  amount: cleanAmt,
                  status: 'Encaissé',
                  kind: 'paiement',
                },
                ...(c.history || []),
              ],
            }
          : c
      ),
    }));
    addSecurityLog(
      'Règlement Dette Client',
      `${client.name} : -${formatMAD(cleanAmt)} (${method})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(`Règlement de ${formatMAD(cleanAmt)} enregistré pour ${client.name}`, 'success');
  };

  const handleNewSaleForClient = (client: Client) => {
    setDetailClientId(null);
    setFocusTarget({ page: 'sales', id: client.id });
    setActivePage('sales');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {t('Clients', 'العملاء', 'Clients')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {isDriverOnly
              ? t('Coordonnées de livraison (Nom, Téléphone, Adresse)', 'بيانات التوصيل فقط (الاسم، الهاتف، العنوان)', 'Delivery contacts only (Name, Phone, Address)')
              : t(
                  'Fiches complètes, fidélité, plafonds crédit, dettes et historique',
                  'السجل، نقاط الولاء، الملاحظات وتقييم العميل',
                  'Complete profiles, loyalty, credit limits, debts and history'
                )}
          </p>
        </div>
        {canCreateClients && (
          <button
            type="button"
            onClick={() => setFormModal({ mode: 'create', client: null })}
            className="mx-btn-primary px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t('Nouveau client', 'عميل جديد', 'New Client')}
          </button>
        )}
      </div>

      {/* Search + Type Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#94A3B8] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Rechercher par nom, ville, téléphone, ICE...',
              'البحث بالاسم أو المدينة أو الهاتف...',
              'Search by name, city, phone, ICE...'
            )}
            className="mx-input w-full ps-10 pe-4 py-2.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {CLIENT_TYPE_FILTERS.map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer ${
                typeFilter === tp
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-[#F2F4F7] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2E8F0]'
              }`}
            >
              {tp === 'ALL' ? t('Tous', 'الكل', 'All') : translateTerm(tp, language)}
            </button>
          ))}
        </div>
      </div>

      {visibleClients.length === 0 ? (
        <div className="mx-card py-14 text-center text-sm text-[#64748B]">
          {t('Aucun client trouvé', 'لم يتم العثور على أي عميل', 'No clients found')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleClients.map((c) => {
            const isHighlighted = highlightedClientId === c.id;
            const debtStatus = getDebtStatus(c.debt, c.creditLimit);
            const loyalty = getLoyaltyTier(c.loyaltyPoints);
            const waHref = getWhatsAppHref(c.whatsapp || c.phone, `Bonjour ${c.name}, `);
            if (isDriverOnly) {
              return (
                <div
                  key={c.id}
                  className="mx-card p-4 space-y-2 min-w-0"
                >
                  <div className="text-[15px] font-bold text-[#0F2A4A] dark:text-white break-words">
                    {c.name}
                  </div>
                  <div className="text-xs text-[#475569] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                    <span className="tabular-nums font-medium">{c.phone || '—'}</span>
                  </div>
                  <div className="text-xs text-[#475569] break-words">
                    {c.city || '—'}{c.address ? ` — ${c.address}` : ''}
                  </div>
                </div>
              );
            }
            return (
              <div
                key={c.id}
                ref={(el) => {
                  clientRefs.current[c.id] = el;
                }}
                {...getSelectionGestureProps({
                  onToggle: () => toggleClientSelection(c.id),
                  hasSelection: selectedClientIds.length > 0,
                })}
                onClick={() => {
                  if (isHighlighted) setHighlightedClientId(null);
                  setDetailClientId(c.id);
                }}
                className={`mx-card p-4 sm:p-5 space-y-3 min-w-0 cursor-pointer transition-all hover:border-[#FF7A00]/60 hover:shadow-[0_12px_28px_-12px_rgba(15,42,74,0.22)] ${
                  isHighlighted
                    ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/45 dark:bg-[#FF7A00]/10 shadow-[0_8px_24px_-8px_rgba(255,122,0,0.4)]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {selectedClientIds.length > 0 && (
                      <div className="pt-2 shrink-0">
                        <SelectCheckbox
                          checked={selectedClientIds.includes(c.id)}
                          onToggle={() => toggleClientSelection(c.id)}
                          label={t(`Sélectionner ${c.name}`, `تحديد ${c.name}`, `Select ${c.name}`)}
                        />
                      </div>
                    )}
                    <div className="w-11 h-11 rounded-[12px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                      {c.photo ? (
                        <img src={c.photo} alt={c.name} className="w-full h-full object-cover" />
                      ) : (
                        <span>{getClientInitials(c.name)}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold text-[#1A3A7A] dark:text-[#FF7A00]">
                          {translateTerm(c.type, language)}
                        </span>
                        <span className="text-[11px] text-[#64748B]">· {c.city || '—'}</span>
                        <span className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${loyalty.badgeClass}`}>
                          {loyalty.label}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-bold text-[#0F2A4A] dark:text-white leading-snug text-start break-words mt-0.5">
                        {c.name}
                      </h3>
                      <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-1 mt-0.5 min-w-0">
                        <Phone className="w-3 h-3 shrink-0" />
                        <span className="truncate">{c.phone || '—'}</span>
                      </div>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-0.5 text-[#FF7A00] shrink-0"
                    aria-label={t(`${c.rating} étoiles`, `${c.rating} نجوم`, `${c.rating} stars`)}
                  >
                    {Array.from({ length: c.rating }).map((_, i) => (
                      <Star key={i} className="w-3 h-3 fill-current" />
                    ))}
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#F2F6FC] dark:border-white/10 text-xs tabular-nums">
                  <div className="min-w-0">
                    <div className="text-[#64748B] text-[10px]">
                      {t('Achats', 'المشتريات', 'Purchases')} ({c.purchasesCount})
                    </div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white truncate">
                      {formatMAD(c.totalSpent)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[#64748B] text-[10px]">
                      {t('Fidélité', 'الولاء', 'Loyalty')}
                    </div>
                    <div className="font-bold text-[#1A3A7A] dark:text-[#FF7A00] truncate">
                      {c.loyaltyPoints} {t('pts', 'نقطة', 'pts')}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[#64748B] text-[10px]">
                      {t('Dette / Plafond', 'الدين / السقف', 'Debt / Limit')}
                    </div>
                    <div className={`font-bold truncate ${debtStatus.textClass}`}>
                      {formatMAD(c.debt)}
                    </div>
                  </div>
                </div>

                {/* Mini debt progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] tabular-nums text-[#64748B]">
                    <span>
                      Plafond : {formatMAD(c.creditLimit)}
                    </span>
                    <span className={`font-bold ${debtStatus.textClass}`}>{debtStatus.rawPct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E8ECF1] dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${debtStatus.barClass}`}
                      style={{ width: `${debtStatus.pct}%` }}
                    />
                  </div>
                </div>

                {c.notes && (
                  <div className="text-[11px] text-[#475569] dark:text-slate-300 bg-[#F8FAFD] dark:bg-white/5 rounded-xl px-3 py-2 line-clamp-2 break-words">
                    {c.notes}
                  </div>
                )}

                {/* Quick Card Actions */}
                <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#F2F6FC] dark:border-white/10">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailClientId(c.id);
                      }}
                      className="px-2.5 py-1.5 rounded-[9px] bg-[#0F2A4A]/[0.07] hover:bg-[#0F2A4A] text-[#0F2A4A] dark:text-white hover:text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> Voir Détails
                    </button>
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="WhatsApp"
                        className="p-1.5 rounded-[9px] bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPrintingClient(c);
                      }}
                      title={t('Imprimer', 'طباعة', 'Print')}
                      aria-label={`Imprimer ${c.name}`}
                      className="p-1.5 rounded-[9px] bg-[#0F2A4A]/[0.07] hover:bg-[#0F2A4A] text-[#0F2A4A] dark:text-white hover:text-white transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    {canEditClients && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormModal({ mode: 'edit', client: c });
                        }}
                        title="Modifier"
                        aria-label={`Modifier ${c.name}`}
                        className="p-1.5 rounded-[9px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDeleteClients && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(c);
                        }}
                        title="Supprimer"
                        aria-label={`Supprimer ${c.name}`}
                        className="p-1.5 rounded-[9px] bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Nouveau / Modifier Client complet */}
      {formModal && (
        <ClientFormModal
          mode={formModal.mode}
          initialClient={formModal.client}
          defaultCommercialId={currentUser?.id || 'u-owner'}
          onClose={() => setFormModal(null)}
          onSave={handleSaveClient}
        />
      )}

      {/* Modal: Fiche Complète Client */}
      {detailClient && (
        <ClientDetailModal
          client={detailClient}
          sales={state.sales}
          orders={state.orders}
          documents={state.documents}
          returns={state.returns}
          onClose={() => setDetailClientId(null)}
          onEdit={(c) => setFormModal({ mode: 'edit', client: c })}
          canDelete={canDeleteClients}
          onDelete={(c) => setDeleteTarget(c)}
          onNewSale={handleNewSaleForClient}
          onRecordPayment={handleRecordPayment}
        />
      )}

      {/* Modal: Confirmation suppression obligatoire */}
      <ClientDeleteConfirmModal
        client={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDeleteClient}
      />

      {/* Unified Official A4 PrintLayout — Fiche Client */}
      {printingClient && (() => {
        const company = getCompanyInfo(state.settings);
        const history = Array.isArray(printingClient.history) ? printingClient.history : [];
        const historyPages = paginatePrintRows(history, {
          firstPageBudget: 430,
          contPageBudget: 620,
          signaturesHeight: 74,
          estimateRowHeight: (h) => 12 + Math.max(1, Math.ceil((h.summary || '').length / 46)) * 13,
        });
        const totalPages = historyPages.length;
        const printDate = new Date().toLocaleDateString('fr-FR');
        return (
          <PrintLayout
            isOpen={Boolean(printingClient)}
            onClose={() => setPrintingClient(null)}
            title={`Fiche Client — ${printingClient.name}`}
            pageCountLabel={`${totalPages} page${totalPages > 1 ? 's' : ''} A4`}
            printButtonLabel={t('Imprimer / PDF', 'طباعة / PDF', 'Print / PDF')}
          >
            {historyPages.map((pg, idx) => (
              <PrintLayoutSheet
                key={`client-print-${printingClient.id}-p${idx + 1}`}
                company={company}
                pageNumber={idx + 1}
                totalPages={totalPages}
                headerLeft={`Fiche Client — ${printingClient.name}`}
                headerCenter={`Agadir, Le : ${printDate}`}
                title={idx === 0 ? 'Fiche Client · بطاقة العميل' : undefined}
                subtitle={idx === 0 ? `${printingClient.name} · ${printingClient.type}` : undefined}
                showSignatures={pg.showSignatures}
                leftSignatureLabel="Signature Client · توقيع العميل"
              >
                <div className="space-y-3" style={{ color: '#000000' }}>
                  {idx === 0 && (
                    <>
                      <div className="grid grid-cols-2 gap-2.5 text-[11px] leading-[1.3]">
                        <div className="rounded-md border border-[#94A3B8] px-3 py-2 space-y-1">
                          <div><strong>Nom / الاسم :</strong> {printingClient.name}</div>
                          <div><strong>Type :</strong> {printingClient.type}</div>
                          <div><strong>Ville :</strong> {printingClient.city || '—'}</div>
                          <div><strong>Adresse :</strong> {printingClient.address || '—'}</div>
                        </div>
                        <div className="rounded-md border border-[#94A3B8] px-3 py-2 space-y-1 tabular-nums">
                          <div><strong>Tél :</strong> {printingClient.phone || '—'}</div>
                          <div><strong>WhatsApp :</strong> {printingClient.whatsapp || printingClient.phone || '—'}</div>
                          <div><strong>ICE :</strong> {printingClient.ice || '—'}</div>
                          <div><strong>Email :</strong> {printingClient.email || '—'}</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center text-[10.5px] leading-[1.25] tabular-nums">
                        <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#EEF4FC' }}>
                          <div className="font-bold">Total Achats</div>
                          <div className="text-[12.5px] font-black mt-0.5">{formatMAD(printingClient.totalSpent)}</div>
                        </div>
                        <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#F8FAFD' }}>
                          <div className="font-bold">Nb Achats</div>
                          <div className="text-[12.5px] font-black mt-0.5">{printingClient.purchasesCount}</div>
                        </div>
                        <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#FFF4E8' }}>
                          <div className="font-bold">Dette Actuelle</div>
                          <div className="text-[12.5px] font-black mt-0.5">{formatMAD(printingClient.debt)}</div>
                        </div>
                        <div className="rounded-md border border-[#94A3B8] px-2 py-1.5" style={{ backgroundColor: '#ECFDF5' }}>
                          <div className="font-bold">Plafond / Points</div>
                          <div className="text-[11.5px] font-black mt-0.5">
                            {formatMAD(printingClient.creditLimit)} · {printingClient.loyaltyPoints} pts
                          </div>
                        </div>
                      </div>

                      {printingClient.notes && (
                        <div className="rounded-md border border-[#94A3B8] px-3 py-1.5 text-[10.5px] leading-[1.3]">
                          <strong>Notes :</strong> {printingClient.notes}
                        </div>
                      )}
                    </>
                  )}

                  {(pg.rows.length > 0 || idx === 0) && (
                    <div>
                      <div className="text-[11px] font-bold mb-1">
                        Historique des opérations · سجل المعاملات{idx > 0 ? ' (suite)' : ''}
                      </div>
                      <table className="w-full border-collapse text-[10px] leading-[1.25]" style={{ color: '#000000' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#F1F5F9' }}>
                            <th className="border border-[#94A3B8] px-2 py-[3px] text-start font-bold w-24">Date</th>
                            <th className="border border-[#94A3B8] px-2 py-[3px] text-start font-bold">Opération</th>
                            <th className="border border-[#94A3B8] px-2 py-[3px] text-end font-bold w-24">Montant</th>
                            <th className="border border-[#94A3B8] px-2 py-[3px] text-center font-bold w-20">Statut</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pg.rows.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="border border-[#94A3B8] px-2 py-2 text-center">
                                Aucune opération enregistrée
                              </td>
                            </tr>
                          ) : (
                            pg.rows.map((h, rIdx) => (
                              <tr key={`${h.date}-${rIdx}`} className="break-inside-avoid">
                                <td className="border border-[#94A3B8] px-2 py-[3px] tabular-nums whitespace-nowrap">{h.date}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px]">{h.summary}</td>
                                <td className="border border-[#94A3B8] px-2 py-[3px] text-end tabular-nums font-bold whitespace-nowrap">
                                  {formatMAD(h.amount)}
                                </td>
                                <td className="border border-[#94A3B8] px-2 py-[3px] text-center font-semibold">{h.status}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </PrintLayoutSheet>
            ))}
          </PrintLayout>
        );
      })()}

      <GlobalSelectionBar
        items={selectedClientObjs.map((c) => ({ id: c.id, nom: c.name }))}
        pageLabel="Clients"
        typeLabel="Client"
        canDelete={canDeleteClients}
        onDeleteConfirm={handleBulkDeleteClients}
        onExport={handleBulkExportClients}
        onClear={() => setSelectedClientIds([])}
      />
    </div>
  );
};

/* ---------------- 7. WORKERS (HR + Self-Sheet for Worker/Guard) ---------------- */
const WORKER_TYPE_FILTERS: Array<'ALL' | WorkerType> = [
  'ALL',
  'Ouvrier',
  'Employé',
  'Chauffeur',
  'Gardien',
  'Vendeur',
  'Gérant',
];

export const WorkersPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    isOwner,
    canDo,
    canSeeSalaries,
    requireOwner,
    focusTarget,
    clearFocusTarget,
    addSecurityLog,
    logTaskActivity,
    triggerBackup,
    showToast,
    t,
    language,
    employeeCodes,
    nextEmployeeCode,
    createEmployeeAccess,
    updateEmployeeAccess,
    deleteEmployeeAccess,
  } = useApp();
  const canMarkAttendance = canDo('attendance');

  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [empCreating, setEmpCreating] = useState(false);
  const [empError, setEmpError] = useState('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [confirmDeleteAccess, setConfirmDeleteAccess] = useState<EmployeeAccess | null>(null);
  const [editingAccess, setEditingAccess] = useState<EmployeeAccess | null>(null);
  const [editEmpName, setEditEmpName] = useState('');
  const [editEmpEmail, setEditEmpEmail] = useState('');
  const [editEmpCode, setEditEmpCode] = useState('');
  const [editEmpRole, setEditEmpRole] = useState<EmployeeAccess['role']>('commercial');
  const [editEmpError, setEditEmpError] = useState('');
  const [editEmpSaving, setEditEmpSaving] = useState(false);

  const employeeRoleLabel = (role: EmployeeAccess['role']) => {
    switch (role) {
      case 'secretary':
        return t('Secrétaire', 'سكرتيرة', 'Secretary');
      case 'commercial':
        return t('Commercial', 'تجاري', 'Sales');
      case 'driver':
        return t('Chauffeur', 'سائق', 'Driver');
      case 'warehouse':
        return t('Magasinier', 'أمين المخزن', 'Warehouse');
      default:
        return t('Gardien', 'حارس', 'Guard');
    }
  };

  const openEditAccess = (item: EmployeeAccess) => {
    setEditingAccess(item);
    setEditEmpName(item.name);
    setEditEmpEmail(item.email || '');
    setEditEmpCode(item.code);
    setEditEmpRole(item.role);
    setEditEmpError('');
  };

  const handleSaveEditAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccess || !requireOwner()) return;
    setEditEmpError('');
    const cleanName = editEmpName.trim();
    const cleanCode = editEmpCode.trim().toUpperCase();
    if (cleanName.length < 2) {
      setEditEmpError(t('Entrez le nom de l’employé.', 'أدخل اسم الموظف.', 'Enter the employee name.'));
      return;
    }
    if (cleanCode.length < 2) {
      setEditEmpError(t('Entrez le code employé (ex: EMP-001).', 'أدخل رمز الموظف (مثال: EMP-001).', 'Enter the employee code (e.g. EMP-001).'));
      return;
    }
    setEditEmpSaving(true);
    const res = await updateEmployeeAccess(editingAccess.id, {
      name: cleanName,
      email: editEmpEmail.trim() || undefined,
      code: cleanCode,
      role: editEmpRole,
    });
    setEditEmpSaving(false);
    if (!res.ok) {
      setEditEmpError(res.error || 'Erreur lors de la modification.');
      return;
    }
    setEditingAccess(null);
  };

  const handleCreateEmployeeCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireOwner()) return;
    setEmpError('');
    const cleanName = empName.trim();
    if (cleanName.length < 2) {
      setEmpError(t('Entrez le nom de l’employé.', 'أدخل اسم الموظف.', 'Enter the employee name.'));
      return;
    }
    setEmpCreating(true);
    const res = await createEmployeeAccess({
      name: cleanName,
      email: empEmail.trim() || undefined,
      code: empCode.trim().toUpperCase() || undefined,
      role: 'commercial',
    });
    setEmpCreating(false);
    if (!res.ok) {
      setEmpError(res.error || 'Erreur création du code.');
      return;
    }
    setEmpName('');
    setEmpEmail('');
    setEmpCode('');
  };

  const handleCopyEmpCode = (item: EmployeeAccess) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(item.code).catch(() => {});
    }
    setCopiedCodeId(item.id);
    showToast(t(`Code ${item.code} copié`, `تم نسخ الرمز ${item.code}`, `Code ${item.code} copied`), 'info');
    window.setTimeout(() => {
      setCopiedCodeId((prev) => (prev === item.id ? null : prev));
    }, 1800);
  };

  const handleConfirmDeleteAccess = async () => {
    if (!confirmDeleteAccess) return;
    await deleteEmployeeAccess(confirmDeleteAccess.id);
    setConfirmDeleteAccess(null);
  };

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | WorkerType>('ALL');
  const [formModal, setFormModal] = useState<{ mode: 'create' | 'edit'; worker: Worker | null } | null>(null);
  const [detailWorkerId, setDetailWorkerId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Worker | null>(null);
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedWorkerIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.workers.map((w) => w.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.workers]);

  const toggleWorkerSelection = (id: string) =>
    setSelectedWorkerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedWorkerObjs = state.workers.filter((w) => selectedWorkerIds.includes(w.id));

  const handleBulkDeleteWorkers = () => {
    if (!isOwner || selectedWorkerObjs.length === 0) return;
    const ids = new Set(selectedWorkerIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedWorkerObjs.map((w) => ({
        id: w.id,
        nom: w.name,
        type: 'Employé',
        page: 'Employés / RH',
        data: w,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({ ...prev, workers: prev.workers.filter((w) => !ids.has(w.id)) }));
    setSelectedWorkerIds([]);
    showToast(
      t(
        `✅ ${selectedWorkerObjs.length} employé(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedWorkerObjs.length} عامل و مشاو لـ Corbeille`,
        `✅ ${selectedWorkerObjs.length} worker(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportWorkers = () => {
    if (selectedWorkerObjs.length === 0) return;
    exportRowsToCsv(
      'employes-belhaj-sud',
      ['ID', 'Nom', 'Poste', 'Téléphone', 'Ville', 'Contrat', 'Mode Paie'],
      selectedWorkerObjs.map((w) => [w.id, w.name, w.type, w.phone || '', w.city || '', w.contractType, w.salaryMode])
    );
    showToast(`📤 ${selectedWorkerObjs.length} employé(s) exporté(s)`, 'success');
  };
  const [contractConfirmTarget, setContractConfirmTarget] = useState<Worker | null>(null);

  // Advance modal + mandatory confirm
  const [advanceModal, setAdvanceModal] = useState<Worker | null>(null);
  const [confirmDiscardAdvance, setConfirmDiscardAdvance] = useState(false);
  const [confirmAdvanceSubmit, setConfirmAdvanceSubmit] = useState(false);
  const [advAmount, setAdvAmount] = useState(200);
  const defaultAdvReason = translateTerm('Avance salaire', language);
  const [advReason, setAdvReason] = useState(defaultAdvReason);
  const isAdvanceDirty = advAmount !== 200 || (advReason.trim() !== '' && advReason !== defaultAdvReason);
  const requestCloseAdvance = () => {
    if (isAdvanceDirty) {
      setConfirmDiscardAdvance(true);
    } else {
      setAdvanceModal(null);
    }
  };

  const [highlightedWorkerId, setHighlightedWorkerId] = useState<string | null>(null);
  const workerRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const detailWorker = detailWorkerId
    ? state.workers.find((w) => w.id === detailWorkerId) || null
    : null;

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'workers') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setFormModal({ mode: 'create', worker: null });
      return;
    }
    const matched =
      (focusTarget.id && state.workers.find((w) => w.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.workers.find((w) => w.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setSearch('');
    setRoleFilter('ALL');
    setHighlightedWorkerId(matched.id);
    setDetailWorkerId(matched.id);
    window.setTimeout(() => {
      workerRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.workers, clearFocusTarget]);

  const isWorkerRole = currentUser?.role === 'worker';
  const workersToShow = (
    isWorkerRole ? state.workers.filter((w) => w.id === currentUser.workerId) : state.workers
  ).filter((w) => {
    if (roleFilter !== 'ALL' && w.type !== roleFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      w.name.toLowerCase().includes(q) ||
      w.type.toLowerCase().includes(q) ||
      (w.phone || '').toLowerCase().includes(q) ||
      (w.cin || '').toLowerCase().includes(q) ||
      (w.city || '').toLowerCase().includes(q)
    );
  });

  const handleSaveWorker = (saved: Worker) => {
    if (!requireOwner()) return;
    const isEdit = formModal?.mode === 'edit';
    setState((prev) => ({
      ...prev,
      workers: isEdit
        ? prev.workers.map((w) => (w.id === saved.id ? saved : w))
        : [saved, ...prev.workers],
    }));
    addSecurityLog(
      isEdit ? 'Modification Employé' : 'Nouvel Employé',
      `${saved.name} (${saved.type} · ${saved.contractType})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setFormModal(null);
    showToast(
      isEdit
        ? `Modifications enregistrées pour ${saved.name}`
        : `Employé ${saved.name} ajouté avec succès`,
      'success'
    );
  };

  const handleConfirmDeleteWorker = (target: Worker) => {
    if (!requireOwner()) return;
    setState((prev) => ({
      ...prev,
      workers: prev.workers.filter((w) => w.id !== target.id),
    }));
    if (detailWorkerId === target.id) setDetailWorkerId(null);
    addSecurityLog('Suppression Employé', `${target.name} (${target.type})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setDeleteTarget(null);
    showToast(`Employé ${target.name} supprimé définitivement`, 'success');
  };

  const setWorkerStatus = (worker: Worker, nextStatus: WorkerStatus) => {
    if (!canMarkAttendance) {
      showToast(t('Accès refusé — tâche Présence / Absence non attribuée', 'تم رفض الوصول — مهمة الحضور غير مسندة', 'Access denied — Attendance task not assigned'), 'error');
      return;
    }
    const today = todayDate();
    const now = new Date();
    const shortTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const actor = currentUser ? `${currentUser.roleLabel} ${currentUser.name}` : 'Utilisateur';
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => {
        if (w.id !== worker.id) return w;
        const prevStatus = getWorkerEffectiveStatus(w);
        const daysDelta =
          prevStatus !== 'Présent' && nextStatus === 'Présent'
            ? 1
            : prevStatus === 'Présent' && nextStatus !== 'Présent'
              ? -1
              : 0;
        const prevLog = (w.attendanceLog || []).filter((e) => e.date !== today);
        return {
          ...w,
          status: nextStatus,
          presentToday: nextStatus === 'Présent',
          daysWorked: Math.max(0, (w.daysWorked || 0) + daysDelta),
          attendanceLog: [
            {
              date: today,
              status: nextStatus,
              time: shortTime,
              markedBy: currentUser?.name,
              markedByRole: currentUser?.roleLabel,
            },
            ...prevLog,
          ],
        };
      }),
    }));
    const logMsg = `${actor} a marqué ${worker.name} ${nextStatus} à ${shortTime}`;
    logTaskActivity('Présence / Absence', logMsg);
    showToast(logMsg, 'info');
  };

  const commitAdvance = () => {
    if (!requireOwner() || !advanceModal || advAmount <= 0) return;
    const target = advanceModal;
    const cleanAmt = Math.max(0, Math.round(advAmount));
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === target.id
          ? {
              ...w,
              advances: (w.advances || 0) + cleanAmt,
              salaryPaid: false,
              advanceHistory: [
                {
                  date: todayDate(),
                  amount: cleanAmt,
                  reason: advReason.trim() || 'Avance salaire',
                  type: 'Avance',
                },
                ...w.advanceHistory,
              ],
            }
          : w
      ),
    }));
    addSecurityLog('Avance Salaire', `${target.name} : -${formatMAD(cleanAmt)}`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(`Avance de ${formatMAD(cleanAmt)} enregistrée pour ${target.name}`, 'success');
    setConfirmAdvanceSubmit(false);
    setAdvanceModal(null);
  };

  const handlePaySalary = (
    worker: Worker,
    amount: number,
    mode: WorkerPaymentMode,
    note: string
  ) => {
    if (!requireOwner()) return;
    const today = todayDate();
    const monthLabel = today.slice(0, 7);
    const gross = calcWorkerGross(worker);
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === worker.id
          ? {
              ...w,
              advances: 0,
              salaryPaid: true,
              payrollHistory: [
                {
                  id: `pay-${Date.now()}`,
                  date: today,
                  monthLabel,
                  gross,
                  deplacement: w.deplacement || 0,
                  primes: w.primes || 0,
                  advancesDeducted: w.advances || 0,
                  netPaid: amount,
                  paymentMode: mode,
                  note: note || undefined,
                },
                ...(w.payrollHistory || []),
              ],
            }
          : w
      ),
    }));
    addSecurityLog('Paiement Salaire', `${worker.name} : ${formatMAD(amount)} (${mode})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(`Salaire de ${formatMAD(amount)} payé à ${worker.name}`, 'success');
  };

  const handleRepayAdvance = (worker: Worker, amount: number) => {
    if (!requireOwner() || amount <= 0) return;
    const cleanAmt = Math.min(worker.advances, Math.round(amount));
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) =>
        w.id === worker.id
          ? {
              ...w,
              advances: Math.max(0, (w.advances || 0) - cleanAmt),
              advanceHistory: [
                {
                  date: todayDate(),
                  amount: cleanAmt,
                  reason: 'Remboursement avance',
                  type: 'Remboursement',
                  repaid: true,
                },
                ...w.advanceHistory,
              ],
            }
          : w
      ),
    }));
    addSecurityLog('Remboursement Avance', `${worker.name} : +${formatMAD(cleanAmt)}`);
    showToast(`Remboursement de ${formatMAD(cleanAmt)} enregistré`, 'success');
  };

  const handleSubmitLeave = (
    worker: Worker,
    days: number,
    reason: string,
    approveImmediately: boolean
  ) => {
    const label = `${days} jour(s)${reason ? ` : ${reason}` : ''} (${todayDate()})`;
    setState((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => {
        if (w.id !== worker.id) return w;
        if (approveImmediately) {
          return {
            ...w,
            leaveDaysLeft: Math.max(0, (w.leaveDaysLeft || 0) - days),
            leaveDaysTaken: (w.leaveDaysTaken || 0) + days,
            leaveRequest: `Validé · ${label}`,
            status: 'Congé',
            presentToday: false,
          };
        }
        return {
          ...w,
          leaveRequest: `Demande · ${label}`,
        };
      }),
    }));
    showToast(
      approveImmediately
        ? `Congé de ${days} jour(s) validé pour ${worker.name}`
        : 'Demande de congé envoyée au Propriétaire',
      'success'
    );
  };

  const handleContractAction = (worker: Worker) => {
    showToast(
      t(
        `Contrat ${worker.contractType} PDF prêt pour ${worker.name}`,
        `عقد ${worker.contractType} بصيغة PDF جاهز لـ ${worker.name}`,
        `${worker.contractType} contract PDF ready for ${worker.name}`
      ),
      'info'
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.5] text-start">
            {isWorkerRole
              ? t('Ma Fiche Employé', 'ملفي الوظيفي', 'My Employee Sheet')
              : t('Employés & Paie', 'الموظفون والرواتب', 'Employees & Payroll')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] dark:text-neutral-300">
            {isWorkerRole
              ? canSeeSalaries
                ? t('Jours travaillés, avances, reste à payer et congés', 'أيام العمل، السلف، الصافي المستحق والإجازات', 'Days worked, advances, net balance due and leave')
                : t('Informations personnelles, jours travaillés et congés', 'المعلومات الشخصية، أيام العمل والإجازات', 'Personal info, days worked and leave')
              : 'Fiches complètes, paie auto, avances, congés, présences, documents et accès'}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => setFormModal({ mode: 'create', worker: null })}
            className="mx-btn-primary px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Nouvel employé
          </button>
        )}
      </div>

      {!isOwner ? (
        <div className="mx-card px-4 py-3 bg-[#FFF4E8] border border-[#FF7A00]/35 text-xs font-semibold text-[#0F2A4A] flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#FF7A00] shrink-0" />
          <span>{t('Accès réservé à l’Admin seulement.', 'الوصول مخصص للإدارة فقط.', 'Admin access only.')}</span>
        </div>
      ) : (
        <div className="mx-card p-5 sm:p-6 space-y-5 border-[#D6E2F0]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#1A3A7A] text-white flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
                  {t('Codes d’accès Employés (Admin seulement)', 'رموز دخول الموظفين (الإدارة فقط)', 'Employee Access Codes (Admin only)')}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-neutral-300 mt-0.5">
                  {t(
                    'Créez un employé avec un code auto. Supprimer un code bloque immédiatement son accès.',
                    'أنشئ موظفًا برمز تلقائي. حذف الرمز يمنعه فورًا من الدخول.',
                    'Create an employee with an auto code. Deleting a code immediately revokes access.'
                  )}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F2F6FC] border border-[#D6E2F0] text-xs font-bold text-[#1A3A7A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF7A00]" />
              {t('Prochain code', 'الرمز القادم', 'Next code')}: <span className="text-[#FF7A00] tabular-nums">{nextEmployeeCode}</span>
            </span>
          </div>

          <form onSubmit={handleCreateEmployeeCode} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-[#1A3A7A] dark:text-slate-200 uppercase mb-1.5">
                {t('Nom employé', 'اسم الموظف', 'Employee name')}
              </label>
              <input
                type="text"
                value={empName}
                onChange={(e) => {
                  setEmpError('');
                  setEmpName(e.target.value);
                }}
                placeholder="Ahmed"
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-[#1A3A7A] dark:text-slate-200 uppercase mb-1.5">
                {t('Email employé', 'بريد الموظف', 'Employee email')}
              </label>
              <input
                type="email"
                value={empEmail}
                onChange={(e) => {
                  setEmpError('');
                  setEmpEmail(e.target.value);
                }}
                placeholder="ahmed@gmail.com"
                dir="ltr"
                className="mx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-[#1A3A7A] dark:text-slate-200 uppercase mb-1.5">
                {t('Code employé', 'رمز الموظف', 'Employee code')}
              </label>
              <input
                type="text"
                value={empCode}
                onChange={(e) => {
                  setEmpError('');
                  setEmpCode(e.target.value.toUpperCase());
                }}
                placeholder={nextEmployeeCode || 'EMP-001'}
                dir="ltr"
                className="mx-input w-full px-3.5 py-2.5 text-sm font-bold text-[#1A3A7A] text-center tabular-nums"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={empCreating}
                className="w-full mx-btn-primary py-2.5 px-3 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{empCreating ? '...' : t('Ajouter Employé', 'إضافة موظف', 'Add Employee')}</span>
              </button>
            </div>
          </form>

          {empError && (
            <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl px-3.5 py-2">
              {empError}
            </p>
          )}

          {employeeCodes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6E2F0] bg-[#F8FAFD] dark:bg-white/5 py-7 px-4 text-center text-xs font-medium text-[#64748B]">
              {t(
                'Aucun code employé actif. Créez votre premier employé ci-dessus (EMP-001).',
                'لا يوجد أي رمز موظف نشط حاليًا. أنشئ أول موظف أعلاه (EMP-001).',
                'No active employee codes yet. Create your first employee above (EMP-001).'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {employeeCodes.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-[#F8FAFD] dark:bg-white/5 border border-[#E2EAF4] dark:border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#1A3A7A] text-white text-xs font-bold tabular-nums shrink-0">
                        {item.code}
                      </span>
                      <span className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                        {item.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF4E8] text-[#C2410C] border border-[#FF7A00]/30 text-[10px] font-bold shrink-0">
                        {employeeRoleLabel(item.role)}
                      </span>
                    </div>
                    {item.email && (
                      <div className="text-xs text-[#64748B] truncate mt-1" dir="ltr">
                        {item.email}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyEmpCode(item)}
                      title={t('Copier le code', 'نسخ الرمز', 'Copy code')}
                      className="p-2 rounded-xl bg-white dark:bg-white/10 border border-[#D6E2F0] hover:border-[#FF7A00] text-[#1A3A7A] dark:text-white hover:text-[#FF7A00] transition-colors cursor-pointer"
                    >
                      {copiedCodeId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditAccess(item)}
                      title={t('Modifier Nom / Email / Code', 'تعديل الاسم / البريد / الرمز', 'Edit Name / Email / Code')}
                      className="p-2 rounded-xl bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccess(item)}
                      title={t('Supprimer ce code', 'حذف هذا الرمز', 'Delete code')}
                      className="p-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {editingAccess && (
            <ModalPortal onClose={() => setEditingAccess(null)}>
              <div className="fixed inset-0 z-[120] bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4">
                <form
                  onSubmit={handleSaveEditAccess}
                  className="bg-white rounded-[20px] border border-[#E2EAF4] max-w-md w-full p-6 space-y-4 shadow-2xl"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-bold text-[#0F2A4A]">
                      {t('Modifier l’accès employé', 'تعديل بيانات دخول الموظف', 'Edit employee access')}
                    </h3>
                    <ModalCloseButton onClick={() => setEditingAccess(null)} />
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-1.5">
                        {t('Nom employé', 'اسم الموظف', 'Employee name')}
                      </label>
                      <input
                        type="text"
                        value={editEmpName}
                        onChange={(e) => {
                          setEditEmpError('');
                          setEditEmpName(e.target.value);
                        }}
                        placeholder="Ahmed"
                        className="mx-input w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-1.5">
                        {t('Email employé', 'بريد الموظف', 'Employee email')}
                      </label>
                      <input
                        type="email"
                        value={editEmpEmail}
                        onChange={(e) => {
                          setEditEmpError('');
                          setEditEmpEmail(e.target.value);
                        }}
                        placeholder="ahmed@gmail.com"
                        dir="ltr"
                        className="mx-input w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-1.5">
                        {t('Code employé', 'رمز الموظف', 'Employee code')}
                      </label>
                      <input
                        type="text"
                        value={editEmpCode}
                        onChange={(e) => {
                          setEditEmpError('');
                          setEditEmpCode(e.target.value.toUpperCase());
                        }}
                        placeholder="EMP-001"
                        dir="ltr"
                        className="mx-input w-full px-3.5 py-2.5 text-sm font-bold text-[#1A3A7A] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1A3A7A] uppercase mb-1.5">
                        {t('Rôle', 'الدور', 'Role')}
                      </label>
                      <select
                        value={editEmpRole}
                        onChange={(e) => setEditEmpRole(e.target.value as EmployeeAccess['role'])}
                        className="mx-input w-full px-3.5 py-2.5 text-sm"
                      >
                        <option value="secretary">{t('Secrétaire', 'سكرتيرة', 'Secretary')}</option>
                        <option value="commercial">{t('Commercial / Vente', 'تجاري / مبيعات', 'Commercial / Sales')}</option>
                        <option value="driver">{t('Chauffeur', 'سائق', 'Driver')}</option>
                        <option value="warehouse">{t('Magasinier', 'أمين المخزن', 'Warehouse')}</option>
                        <option value="worker">{t('Gardien', 'حارس', 'Guard')}</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-xs text-[#64748B] leading-relaxed">
                    {t(
                      'Si vous changez l’Email ou le Code, l’ancien ne fonctionnera plus et le nouveau sera actif immédiatement.',
                      'عند تغيير البريد أو الرمز يتوقف القديم فورًا ويعمل الجديد مباشرة.',
                      'If you change the Email or Code, the old one stops working and the new one works immediately.'
                    )}
                  </p>

                  {editEmpError && (
                    <p className="text-xs text-[#C2410C] font-semibold bg-[#FFF4E8] border border-[#FF7A00]/35 rounded-xl px-3.5 py-2">
                      {editEmpError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingAccess(null)}
                      className="px-4 py-2.5 rounded-xl bg-[#F2F6FC] text-[#1A3A7A] text-sm font-semibold hover:bg-[#E2EAF4] cursor-pointer"
                    >
                      {t('Annuler', 'إلغاء', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={editEmpSaving}
                      className="mx-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-60"
                    >
                      {editEmpSaving ? '...' : t('Enregistrer', 'حفظ', 'Save')}
                    </button>
                  </div>
                </form>
              </div>
            </ModalPortal>
          )}

          {confirmDeleteAccess && (
            <ModalPortal onClose={() => setConfirmDeleteAccess(null)}>
              <div className="fixed inset-0 z-[120] bg-[#0F2A4A]/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-[20px] border border-[#E2EAF4] max-w-md w-full p-6 space-y-4 shadow-2xl">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-lg font-bold text-[#0F2A4A]">
                      {t('Supprimer ce code employé ?', 'حذف رمز الموظف؟', 'Delete employee code?')}
                    </h3>
                    <ModalCloseButton onClick={() => setConfirmDeleteAccess(null)} />
                  </div>
                  <p className="text-sm text-[#5A6B7A] leading-relaxed">
                    {t(
                      `Voulez-vous supprimer le code ${confirmDeleteAccess.code} (${confirmDeleteAccess.name}) ? Cet employé ne pourra plus se connecter immédiatement.`,
                      `هل تريد حذف الرمز ${confirmDeleteAccess.code} (${confirmDeleteAccess.name})؟ لن يتمكن من الدخول فورًا.`,
                      `Delete code ${confirmDeleteAccess.code} (${confirmDeleteAccess.name})? This employee will immediately lose access.`
                    )}
                  </p>
                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccess(null)}
                      className="px-4 py-2.5 rounded-xl bg-[#F2F6FC] text-[#1A3A7A] text-sm font-semibold hover:bg-[#E2EAF4] cursor-pointer"
                    >
                      {t('Annuler', 'إلغاء', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteAccess}
                      className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
                    >
                      {t('Supprimer', 'حذف', 'Delete')}
                    </button>
                  </div>
                </div>
              </div>
            </ModalPortal>
          )}
        </div>
      )}

      {!isWorkerRole && (
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par nom, poste, téléphone, CIN..."
              className="mx-input w-full ps-10 pe-4 py-2.5 text-sm"
            />
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {WORKER_TYPE_FILTERS.map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setRoleFilter(tp)}
                className={`px-3 py-1.5 rounded-[10px] text-xs font-bold transition-colors cursor-pointer ${
                  roleFilter === tp
                    ? 'bg-[#0F2A4A] text-white'
                    : 'bg-[#F2F4F7] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 hover:bg-[#E2E8F0]'
                }`}
              >
                {tp === 'ALL' ? 'Tous' : translateTerm(tp, language)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {workersToShow.map((w) => {
          const gross = calcWorkerGross(w);
          const netDue = calcWorkerNetDue(w);
          const status = getWorkerEffectiveStatus(w);
          const statusBadge = getWorkerStatusBadge(status);
          const cddAlert = getWorkerCddAlert(w);
          const waHref = getWhatsAppHref(w.whatsapp || w.phone, `Bonjour ${w.name}, `);
          return (
            <div
              key={w.id}
              ref={(el) => {
                workerRefs.current[w.id] = el;
              }}
              {...getSelectionGestureProps({
                onToggle: () => toggleWorkerSelection(w.id),
                hasSelection: selectedWorkerIds.length > 0,
                enabled: isOwner,
              })}
              onClick={() => {
                if (highlightedWorkerId === w.id) setHighlightedWorkerId(null);
                setDetailWorkerId(w.id);
              }}
              className={`mx-card p-4 sm:p-5 space-y-3.5 cursor-pointer transition-all hover:border-[#FF7A00]/60 hover:shadow-[0_12px_28px_-12px_rgba(15,42,74,0.22)] ${
                highlightedWorkerId === w.id
                  ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10'
                  : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {isOwner && selectedWorkerIds.length > 0 && (
                    <div className="pt-2 shrink-0">
                      <SelectCheckbox
                        checked={selectedWorkerIds.includes(w.id)}
                        onToggle={() => toggleWorkerSelection(w.id)}
                        label={`Sélectionner ${w.name}`}
                      />
                    </div>
                  )}
                  <div className="w-12 h-12 rounded-[13px] bg-[#0F2A4A] text-white flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                    {w.photo ? (
                      <img src={w.photo} alt={w.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{getWorkerInitials(w.name)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold">
                      <span className="text-[#1A3A7A] dark:text-[#FF7A00]">
                        {translateTerm(w.type, language)}
                      </span>
                      <span className="text-[#64748B]">
                        · {w.contractType}
                        {w.contractEnd ? ` (${w.contractEnd})` : ''}
                      </span>
                      <span className="text-[#64748B]">
                        · {w.cnss ? 'CNSS' : 'Sans CNSS'}
                      </span>
                    </div>
                    <h3 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white leading-snug text-start break-words">
                      {w.name}
                    </h3>
                    <div className="text-xs text-[#64748B] flex items-center gap-2 flex-wrap">
                      <span>{w.phone}</span>
                      {w.cin && <span>· CIN {w.cin}</span>}
                    </div>
                  </div>
                </div>
                {canMarkAttendance ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWorkerStatus(w, status === 'Présent' ? 'Absent' : 'Présent');
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 shrink-0 cursor-pointer ${statusBadge}`}
                  >
                    {status === 'Présent' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    {status}
                  </button>
                ) : (
                  <span className={`px-3 py-1 rounded-full text-[11px] font-bold border shrink-0 ${statusBadge}`}>
                    {status}
                  </span>
                )}
              </div>

              <div
                className={`grid ${canSeeSalaries ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-xs tabular-nums bg-[#F8FAFD] dark:bg-[#1A1A1A] rounded-2xl p-3`}
              >
                <div>
                  <div className="text-[#64748B]">{t('Jours', 'الأيام', 'Days')}</div>
                  <div className="font-bold text-[#0F2A4A] dark:text-white">{w.daysWorked} j</div>
                </div>
                {canSeeSalaries && (
                  <div>
                    <div className="text-[#64748B]">
                      {t('Brut', 'الإجمالي', 'Gross')} ({translateTerm(w.salaryMode, language)})
                    </div>
                    <div className="font-bold text-[#0F2A4A] dark:text-white">{formatMAD(gross)}</div>
                  </div>
                )}
                <div>
                  <div className="text-[#64748B]">{t('Congé restant', 'رصيد الإجازة', 'Leave Left')}</div>
                  <div className="font-bold text-[#1A3A7A] dark:text-[#FF9B3D]">{w.leaveDaysLeft} j</div>
                </div>
                {canSeeSalaries && (
                  <>
                    <div>
                      <div className="text-[#64748B]">{t('Déplacement', 'بدل التنقل', 'Travel')}</div>
                      <div className="font-semibold">+{formatMAD(w.deplacement)}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">{t('Primes', 'المكافآت', 'Bonuses')}</div>
                      <div className="font-semibold">+{formatMAD(w.primes)}</div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">{t('Avances', 'السلف', 'Advances')}</div>
                      <div className="font-semibold text-[#FF7A00]">−{formatMAD(w.advances)}</div>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {canSeeSalaries ? (
                  <div>
                    <div className="text-[11px] text-[#64748B]">
                      {t('Reste à payer net', 'الصافي المستحق للدفع', 'Net Balance Due')}
                    </div>
                    <div className="text-xl font-bold tabular-nums text-[#0F2A4A] dark:text-white">
                      {formatMAD(netDue)}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> {t('Salaire masqué', 'الراتب مخفي', 'Salary hidden')}
                  </div>
                )}

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetailWorkerId(w.id);
                    }}
                    className="px-2.5 py-1.5 rounded-[9px] bg-[#0F2A4A]/[0.07] hover:bg-[#0F2A4A] text-[#0F2A4A] dark:text-white hover:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Détail
                  </button>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="WhatsApp"
                      className="p-1.5 rounded-[9px] bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {isOwner && (
                    <>
                      <button
                        type="button"
                        disabled={w.advancesAllowed === false}
                        onClick={(e) => {
                          e.stopPropagation();
                          setAdvAmount(200);
                          setAdvReason(translateTerm('Avance salaire', language));
                          setAdvanceModal(w);
                        }}
                        className="mx-btn-outline px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                      >
                        + Avance
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setContractConfirmTarget(w);
                        }}
                        className="mx-btn-primary px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" /> Contrat
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormModal({ mode: 'edit', worker: w });
                        }}
                        title="Modifier"
                        aria-label={`Modifier ${w.name}`}
                        className="p-1.5 rounded-[9px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(w);
                        }}
                        title="Supprimer"
                        aria-label={`Supprimer ${w.name}`}
                        className="p-1.5 rounded-[9px] bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(cddAlert || w.leaveRequest) && (
                <div className="text-[11px] text-[#1A3A7A] bg-[#FFF4E8] border border-[#FF7A00]/25 rounded-xl px-3 py-2 space-y-0.5">
                  {cddAlert && <div className="font-bold text-amber-800">{cddAlert.text}</div>}
                  {w.leaveRequest && <div>Congé : {w.leaveRequest}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: Nouvel / Modifier Employé complet */}
      {formModal && (
        <WorkerFormModal
          mode={formModal.mode}
          initialWorker={formModal.worker}
          onClose={() => setFormModal(null)}
          onSave={handleSaveWorker}
        />
      )}

      {/* Modal: Fiche Employé Complète */}
      {detailWorker && (
        <WorkerDetailModal
          worker={detailWorker}
          isOwner={isOwner}
          canMarkAttendance={canMarkAttendance}
          canSeeSalaries={canSeeSalaries}
          isWorkerSelf={isWorkerRole && detailWorker.id === currentUser?.workerId}
          onClose={() => setDetailWorkerId(null)}
          onEdit={(w) => setFormModal({ mode: 'edit', worker: w })}
          onDelete={(w) => setDeleteTarget(w)}
          onToggleStatus={setWorkerStatus}
          onRequestAdvance={(w) => {
            setAdvAmount(200);
            setAdvReason(translateTerm('Avance salaire', language));
            setAdvanceModal(w);
          }}
          onPaySalary={handlePaySalary}
          onContractAction={handleContractAction}
          onSubmitLeave={handleSubmitLeave}
          onRepayAdvance={handleRepayAdvance}
        />
      )}

      {/* Modal: Suppression obligatoire avec blocage solde impayé */}
      <WorkerDeleteConfirmModal
        worker={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDeleteWorker}
      />

      {/* Modal: Nouvelle avance */}
      {advanceModal && (
        <ModalPortal
          onClose={requestCloseAdvance}
          ariaLabel={`Nouvelle avance · ${advanceModal.name}`}
          zIndexClass="z-[110]"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!requireOwner() || advAmount <= 0) return;
              setConfirmAdvanceSubmit(true);
            }}
            onClick={(e) => e.stopPropagation()}
            className="mx-card w-full max-w-sm p-5 sm:p-6 space-y-3.5 text-xs shadow-2xl max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#0F2A4A] dark:text-white leading-[1.4] text-start min-w-0 flex-1 break-words">
                Nouvelle avance · {advanceModal.name}
              </h3>
              <ModalCloseButton onClick={requestCloseAdvance} label="Fermer" />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-[#0F2A4A] dark:text-white block">Montant (DH)</label>
              <input
                type="number"
                min={1}
                value={advAmount}
                onChange={(e) => setAdvAmount(Number(e.target.value))}
                className="mx-input w-full px-3 py-2 tabular-nums text-sm font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-[#0F2A4A] dark:text-white block">Motif</label>
              <input
                value={advReason}
                onChange={(e) => setAdvReason(e.target.value)}
                className="mx-input w-full px-3 py-2 text-sm"
                placeholder="Motif"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={requestCloseAdvance}
                className="mx-btn-outline px-4 py-2 font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button type="submit" className="mx-btn-primary px-4 py-2 font-semibold cursor-pointer">
                Déduire du salaire
              </button>
            </div>
          </form>
        </ModalPortal>
      )}

      {/* Confirm Avance */}
      {confirmAdvanceSubmit && advanceModal && (
        <ModalPortal
          onClose={() => setConfirmAdvanceSubmit(false)}
          role="alertdialog"
          ariaLabel="Confirmer l'avance"
          zIndexClass="z-[125]"
          overlayClassName="bg-[#0F2A4A]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                Confirmer l&apos;avance de {formatMAD(advAmount)} pour {advanceModal.name} ?
              </h3>
              <ModalCloseButton onClick={() => setConfirmAdvanceSubmit(false)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAdvanceSubmit(false)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={commitAdvance}
                className="px-5 py-2 rounded-[10px] bg-[#FF7A00] text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Contrat from card */}
      {contractConfirmTarget && (
        <ModalPortal
          onClose={() => setContractConfirmTarget(null)}
          role="alertdialog"
          ariaLabel="Confirmer contrat"
          zIndexClass="z-[120]"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl border border-[#E2E8F0] dark:border-white/10 w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                Générer le contrat {contractConfirmTarget.contractType} pour{' '}
                {contractConfirmTarget.name} ?
              </h3>
              <ModalCloseButton onClick={() => setContractConfirmTarget(null)} label="Non" />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContractConfirmTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-[#CBD5E1] text-xs font-bold cursor-pointer"
              >
                Non
              </button>
              <button
                type="button"
                onClick={() => {
                  const w = contractConfirmTarget;
                  setContractConfirmTarget(null);
                  handleContractAction(w);
                }}
                className="px-5 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer"
              >
                Oui
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      <DiscardConfirmDialog
        open={confirmDiscardAdvance}
        onCancel={() => setConfirmDiscardAdvance(false)}
        onConfirm={() => {
          setConfirmDiscardAdvance(false);
          setAdvAmount(200);
          setAdvReason(defaultAdvReason);
          setAdvanceModal(null);
        }}
      />

      <GlobalSelectionBar
        items={selectedWorkerObjs.map((w) => ({ id: w.id, nom: w.name }))}
        pageLabel="Employés / RH"
        typeLabel="Employé"
        canDelete={isOwner}
        onDeleteConfirm={handleBulkDeleteWorkers}
        onExport={handleBulkExportWorkers}
        onClear={() => setSelectedWorkerIds([])}
      />
    </div>
  );
};

/* ---------------- 8. SUPPLIERS ---------------- */
export const SuppliersPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    isOwner,
    focusTarget,
    clearFocusTarget,
    addSecurityLog,
    triggerBackup,
    showToast,
    t,
  } = useApp();
  const [search, setSearch] = useState('');
  const [highlightedSupplierId, setHighlightedSupplierId] = useState<string | null>(null);
  const [detailSupplierId, setDetailSupplierId] = useState<string | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<UnifiedPartnerRecord | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedPartnerRecord | null>(null);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [orderTarget, setOrderTarget] = useState<{
    partner: UnifiedPartnerRecord;
    productName?: string;
  } | null>(null);
  const supplierRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setSelectedSupplierIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.suppliers.map((s) => s.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.suppliers]);

  const toggleSupplierSelection = (id: string) =>
    setSelectedSupplierIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedSupplierObjs = state.suppliers.filter((s) => selectedSupplierIds.includes(s.id));

  const handleBulkDeleteSuppliers = () => {
    if (!isOwner || selectedSupplierObjs.length === 0) return;
    const ids = new Set(selectedSupplierIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedSupplierObjs.map((s) => ({
        id: s.id,
        nom: s.name,
        type: 'Fournisseur',
        page: 'Fournisseurs',
        data: s,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({ ...prev, suppliers: prev.suppliers.filter((s) => !ids.has(s.id)) }));
    setSelectedSupplierIds([]);
    showToast(
      t(
        `✅ ${selectedSupplierObjs.length} fournisseur(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedSupplierObjs.length} مورد و مشاو لـ Corbeille`,
        `✅ ${selectedSupplierObjs.length} supplier(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportSuppliers = () => {
    if (selectedSupplierObjs.length === 0) return;
    exportRowsToCsv(
      'fournisseurs-belhaj-sud',
      ['ID', 'Nom', 'Ville', 'Téléphone', 'À payer (DH)'],
      selectedSupplierObjs.map((s) => [s.id, s.name, s.city, s.phone, s.amountWeOwe || 0])
    );
    showToast(`📤 ${selectedSupplierObjs.length} fournisseur(s) exporté(s)`, 'success');
  };

  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'suppliers') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setShowCreateForm(true);
      return;
    }
    const matched =
      (focusTarget.id && state.suppliers.find((s) => s.id === focusTarget.id)) ||
      (focusTarget.query &&
        state.suppliers.find((s) => s.name.toLowerCase().includes(focusTarget.query!.toLowerCase()))) ||
      undefined;
    clearFocusTarget();
    if (!matched) return;
    setHighlightedSupplierId(matched.id);
    setDetailSupplierId(matched.id);
    window.setTimeout(() => {
      supplierRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.suppliers, clearFocusTarget]);

  const activeDetailPartner = detailSupplierId
    ? state.suppliers.find((s) => s.id === detailSupplierId)
    : undefined;

  const filteredSuppliers = state.suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      (s.products || []).some((p) => p.name.toLowerCase().includes(q))
    );
  });

  const handleSavePartner = (partner: UnifiedPartnerRecord, isEdit: boolean) => {
    if (partner.kind === 'distributor' && !isEdit) {
      const distRecord = unifiedToDistributor(partner);
      setState((prev) => ({
        ...prev,
        distributors: [distRecord, ...prev.distributors],
      }));
      addSecurityLog('Distributeur créé', `${partner.name} (${partner.city})`);
      triggerBackup('Cloud Auto', 'Vente / Stock');
      setShowCreateForm(false);
      showToast(`Distributeur ${partner.name} ajouté`, 'success');
      return;
    }

    const supRecord = unifiedToSupplier(partner);
    setState((prev) => ({
      ...prev,
      suppliers: isEdit
        ? prev.suppliers.map((s) => (s.id === supRecord.id ? supRecord : s))
        : [supRecord, ...prev.suppliers],
    }));
    addSecurityLog(
      isEdit ? 'Fournisseur modifié' : 'Fournisseur créé',
      `${partner.name} (${partner.city})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setShowCreateForm(false);
    setEditingSupplier(null);
    showToast(
      isEdit
        ? `Modifications enregistrées pour ${partner.name}`
        : `Fournisseur ${partner.name} ajouté`,
      'success'
    );
  };

  const handleConfirmDelete = (partner: UnifiedPartnerRecord) => {
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== partner.id),
    }));
    addSecurityLog('Fournisseur supprimé', partner.name);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setDeleteTarget(null);
    if (detailSupplierId === partner.id) setDetailSupplierId(null);
    showToast(`Fournisseur ${partner.name} supprimé`, 'info');
  };

  const handleConfirmOrder = (payload: {
    partner: UnifiedPartnerRecord;
    items: { name: string; qty: number; unitPrice: number }[];
    deliveryFee: number;
    note: string;
  }) => {
    const subtotal = payload.items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
    const totalQty = payload.items.reduce((sum, it) => sum + it.qty, 0);
    const total = subtotal + payload.deliveryFee;
    const dateStr = todayDate();
    const docNum = getNextDocNumber('Bon Commande', state.documents, state.sales, getDocYearFromDate(dateStr));
    const summary = payload.items.map((it) => `${it.qty}× ${it.name}`).join(', ');

    setState((prev) => ({
      ...prev,
      documents: [
        {
          id: `doc-${Date.now()}`,
          number: docNum,
          type: 'Bon Commande',
          date: dateStr,
          partyName: payload.partner.name,
          partyType: 'Fournisseur',
          city: payload.partner.city,
          address: payload.partner.address || 'Livraison Dépôt Sidi Ghanem',
          phone: payload.partner.phone || state.settings.phone,
          items: payload.items.map((it, idx) => ({
            productId: `sup-${idx}`,
            name: it.name,
            qty: it.qty,
            unitPrice: it.unitPrice,
          })),
          subtotal,
          deliveryFee: payload.deliveryFee,
          tvaRate: 0,
          tvaAmount: 0,
          total,
          payment: payload.partner.paymentTerms === 'Comptant' ? 'Cash' : 'Virement',
          notes: payload.note || undefined,
          createdBy: currentUser?.name || 'Owner',
        },
        ...prev.documents,
      ],
      suppliers: prev.suppliers.map((s) =>
        s.id === payload.partner.id
          ? {
              ...s,
              lastOrderDate: dateStr,
              orderHistory: [
                {
                  id: `ord-${Date.now()}`,
                  number: docNum,
                  date: dateStr,
                  summary,
                  totalQty,
                  totalAmount: total,
                  status: 'En cours',
                },
                ...(s.orderHistory || []),
              ],
            }
          : s
      ),
    }));
    addSecurityLog('Commande fournisseur', `${docNum} — ${payload.partner.name} (${formatMAD(total)})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setOrderTarget(null);
    showToast(`Bon de commande ${docNum} envoyé à ${payload.partner.name}`, 'success');
  };

  const handleRecordPayment = (
    partner: UnifiedPartnerRecord,
    payload: { amount: number; method: PartnerPaymentMethod; note: string }
  ) => {
    const dateStr = todayDate();
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) =>
        s.id === partner.id
          ? {
              ...s,
              amountWeOwe: Math.max(0, (Number(s.amountWeOwe) || 0) - payload.amount),
              paymentHistory: [
                {
                  id: `pay-${Date.now()}`,
                  date: dateStr,
                  amount: payload.amount,
                  method: payload.method,
                  note: payload.note || undefined,
                },
                ...(s.paymentHistory || []),
              ],
            }
          : s
      ),
    }));
    addSecurityLog(
      'Règlement fournisseur',
      `${partner.name} — ${formatMAD(payload.amount)} (${payload.method})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(`Règlement de ${formatMAD(payload.amount)} enregistré pour ${partner.name}`, 'success');
  };

  const handleMarkOrderDelivered = (supplierId: string, orderId: string, orderNumber?: string) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === orderId || (orderNumber && d.number === orderNumber)
          ? { ...d, deliveryStatus: 'Livré' }
          : d
      ),
      suppliers: prev.suppliers.map((s) =>
        s.id === supplierId
          ? {
              ...s,
              orderHistory: (s.orderHistory || []).map((o) =>
                o.id === orderId || (orderNumber && o.number === orderNumber)
                  ? { ...o, status: 'Livré' }
                  : o
              ),
            }
          : s
      ),
    }));
    showToast('Commande marquée comme livrée', 'success');
  };

  const totalDebt = state.suppliers.reduce((sum, s) => sum + (Number(s.amountWeOwe) || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.3] text-start">
            {t('Fournisseurs', 'المورّدون', 'Suppliers')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {t(
              'Fiches complètes, comparaison des prix, commandes et règlements',
              'البطاقات الكاملة، مقارنة الأسعار، الطلبات والدفعات',
              'Full dossiers, price comparison, orders and settlements'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="mx-btn-primary px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('Nouveau fournisseur', 'مورّد جديد', 'New Supplier')}
        </button>
      </div>

      {/* Summary + Search */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Total fournisseurs', 'إجمالي المورّدين', 'Total suppliers')}</div>
          <div className="text-xl font-extrabold text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
            {state.suppliers.length}
          </div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Total À payer', 'إجمالي المستحق', 'Total due')}</div>
          <div
            className={`text-xl font-extrabold tabular-nums mt-0.5 ${
              totalDebt > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatMAD(totalDebt)}
          </div>
        </div>
        <div className="mx-card p-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Rechercher société, ville, produit...', 'ابحث عن شركة، مدينة، منتج...', 'Search name, city, product...')}
            className="w-full bg-transparent text-sm text-[#0F2A4A] dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {filteredSuppliers.length === 0 ? (
        <div className="mx-card p-8 text-center text-sm text-[#64748B]">
          Aucun fournisseur trouvé.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSuppliers.map((s) => {
            const unified = supplierToUnified(s);
            const pendingCount = getPartnerPendingOrdersCount(unified, state.documents);
            return (
              <div
                key={s.id}
                ref={(el) => {
                  supplierRefs.current[s.id] = el;
                }}
                {...getSelectionGestureProps({
                  onToggle: () => toggleSupplierSelection(s.id),
                  hasSelection: selectedSupplierIds.length > 0,
                  enabled: isOwner,
                })}
                onClick={() => {
                  if (highlightedSupplierId === s.id) setHighlightedSupplierId(null);
                  setDetailSupplierId(s.id);
                }}
                className={`mx-card p-5 space-y-3 transition-all cursor-pointer hover:border-[#FF7A00]/60 ${
                  highlightedSupplierId === s.id
                    ? 'ring-2 ring-[#FF7A00] border-[#FF7A00] bg-[#FFF4E8]/40 dark:bg-[#FF7A00]/10'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isOwner && selectedSupplierIds.length > 0 && (
                      <div className="pt-1.5 shrink-0">
                        <SelectCheckbox
                          checked={selectedSupplierIds.includes(s.id)}
                          onToggle={() => toggleSupplierSelection(s.id)}
                          label={`Sélectionner ${s.name}`}
                        />
                      </div>
                    )}
                    <div className="w-10 h-10 rounded-[12px] bg-[#0F2A4A] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {getPartnerInitials(s.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#1A3A7A] dark:text-sky-300 inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" /> {s.city}
                      </div>
                      <h3 className="text-[16px] font-bold text-[#0F2A4A] dark:text-white leading-[1.35] truncate">
                        {s.name}
                      </h3>
                      <div className="text-xs text-[#64748B] tabular-nums">{s.phone}</div>
                    </div>
                  </div>
                  <div className="text-end text-xs shrink-0">
                    <div className="text-[#64748B]">{t('À payer', 'المستحق', 'Due')}</div>
                    <div
                      className={`font-extrabold tabular-nums ${
                        s.amountWeOwe > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatMAD(s.amountWeOwe)}
                    </div>
                    {pendingCount > 0 && (
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                        {pendingCount} cmd en cours
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-3.5 h-3.5 ${
                        star <= Math.round(s.rating || 4)
                          ? 'fill-[#FF7A00] text-[#FF7A00]'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  ))}
                  {s.paymentTerms && (
                    <span className="ms-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#F2F6FC] dark:bg-white/10 text-[#1A3A7A] dark:text-sky-200">
                      {s.paymentTerms}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-[#F2F6FC] dark:border-white/10 pt-3">
                  {(s.products || []).slice(0, 3).map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-xs bg-[#F8FAFD] dark:bg-white/5 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0F2A4A] dark:text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">
                          MOQ: {p.moq} · {formatMAD(p.unitPrice)}/{t('u.', 'وحدة', 'u.')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOrderTarget({ partner: unified, productName: p.name });
                        }}
                        className="mx-btn-primary px-2.5 py-1 text-[11px] font-bold shrink-0"
                      >
                        {t('Commander', 'طلب', 'Order')}
                      </button>
                    </div>
                  ))}
                  {(!s.products || s.products.length === 0) && (
                    <div className="text-xs text-[#64748B] italic py-1">Aucun produit tarifé</div>
                  )}
                </div>

                {/* Card quick action bar */}
                <div
                  className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#F2F6FC] dark:border-white/10"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailSupplierId(s.id)}
                      className="p-2 rounded-[10px] bg-[#F2F6FC] hover:bg-[#E2EAF4] dark:bg-white/10 text-[#0F2A4A] dark:text-white cursor-pointer"
                      title="Voir fiche complète"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={getWhatsAppHref(s.whatsapp || s.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setEditingSupplier(unified)}
                      className="p-2 rounded-[10px] bg-[#F2F6FC] hover:bg-[#E2EAF4] dark:bg-white/10 text-[#0F2A4A] dark:text-white cursor-pointer"
                      title="Modifier"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(unified)}
                    className="p-2 rounded-[10px] bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {activeDetailPartner && (
        <PartnerDetailModal
          partner={supplierToUnified(activeDetailPartner)}
          documents={state.documents}
          onClose={() => setDetailSupplierId(null)}
          onEdit={(p) => setEditingSupplier(p)}
          onOrder={(p, productName) => setOrderTarget({ partner: p, productName })}
          onDelete={(p) => setDeleteTarget(p)}
          onRecordPayment={handleRecordPayment}
          onMarkOrderDelivered={(orderId, orderNumber) =>
            handleMarkOrderDelivered(activeDetailPartner.id, orderId, orderNumber)
          }
        />
      )}

      {(showCreateForm || editingSupplier) && (
        <PartnerFormModal
          defaultKind="supplier"
          initialPartner={editingSupplier}
          onClose={() => {
            setShowCreateForm(false);
            setEditingSupplier(null);
          }}
          onSave={handleSavePartner}
        />
      )}

      {orderTarget && (
        <PartnerOrderModal
          partner={orderTarget.partner}
          initialProductName={orderTarget.productName}
          onClose={() => setOrderTarget(null)}
          onConfirmOrder={handleConfirmOrder}
        />
      )}

      <PartnerDeleteConfirmModal
        partner={deleteTarget}
        pendingOrdersCount={
          deleteTarget ? getPartnerPendingOrdersCount(deleteTarget, state.documents) : 0
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDelete}
      />

      <GlobalSelectionBar
        items={selectedSupplierObjs.map((s) => ({ id: s.id, nom: s.name }))}
        pageLabel="Fournisseurs"
        typeLabel="Fournisseur"
        canDelete={isOwner}
        onDeleteConfirm={handleBulkDeleteSuppliers}
        onExport={handleBulkExportSuppliers}
        onClear={() => setSelectedSupplierIds([])}
      />
    </div>
  );
};

/* ---------------- 9. DISTRIBUTORS ---------------- */
export const DistributorsPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    isOwner,
    addSecurityLog,
    triggerBackup,
    showToast,
    t,
  } = useApp();
  const [search, setSearch] = useState('');
  const [detailDistId, setDetailDistId] = useState<string | null>(null);
  const [editingDist, setEditingDist] = useState<UnifiedPartnerRecord | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UnifiedPartnerRecord | null>(null);
  const [selectedDistIds, setSelectedDistIds] = useState<string[]>([]);
  const [orderTarget, setOrderTarget] = useState<{
    partner: UnifiedPartnerRecord;
    productName?: string;
  } | null>(null);

  useEffect(() => {
    setSelectedDistIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(state.distributors.map((d) => d.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [state.distributors]);

  const toggleDistSelection = (id: string) =>
    setSelectedDistIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const selectedDistObjs = state.distributors.filter((d) => selectedDistIds.includes(d.id));

  const handleBulkDeleteDists = () => {
    if (!isOwner || selectedDistObjs.length === 0) return;
    const ids = new Set(selectedDistIds);
    triggerBackup('Cloud Auto', 'Avant modification');
    moveItemsToGlobalTrash(
      selectedDistObjs.map((d) => ({
        id: d.id,
        nom: d.name,
        type: 'Distributeur',
        page: 'Distributeurs',
        data: d,
      })),
      currentUser?.name || 'Utilisateur'
    );
    setState((prev) => ({ ...prev, distributors: prev.distributors.filter((d) => !ids.has(d.id)) }));
    setSelectedDistIds([]);
    showToast(
      t(
        `✅ ${selectedDistObjs.length} distributeur(s) déplacé(s) vers la Corbeille`,
        `✅ تمسحو ${selectedDistObjs.length} موزع و مشاو لـ Corbeille`,
        `✅ ${selectedDistObjs.length} distributor(s) moved to Trash`
      ),
      'info'
    );
  };

  const handleBulkExportDists = () => {
    if (selectedDistObjs.length === 0) return;
    exportRowsToCsv(
      'distributeurs-belhaj-sud',
      ['ID', 'Nom', 'Zone', 'Ville', 'Téléphone', 'Remise (%)', 'À payer (DH)'],
      selectedDistObjs.map((d) => [d.id, d.name, d.territory || '', d.city, d.phone, d.specialDiscountPct, d.amountWeOwe || 0])
    );
    showToast(`📤 ${selectedDistObjs.length} distributeur(s) exporté(s)`, 'success');
  };

  const activeDetailDist = detailDistId
    ? state.distributors.find((d) => d.id === detailDistId)
    : undefined;

  const filteredDistributors = state.distributors.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      d.city.toLowerCase().includes(q) ||
      (d.territory || '').toLowerCase().includes(q) ||
      d.phone.toLowerCase().includes(q)
    );
  });

  const totalCA = state.distributors.reduce((sum, d) => sum + (Number(d.salesMonthly) || 0), 0);
  const totalVol = state.distributors.reduce((sum, d) => sum + (Number(d.qtyMonthly) || 0), 0);

  const handleSavePartner = (partner: UnifiedPartnerRecord, isEdit: boolean) => {
    if (partner.kind === 'supplier' && !isEdit) {
      const supRecord = unifiedToSupplier(partner);
      setState((prev) => ({
        ...prev,
        suppliers: [supRecord, ...prev.suppliers],
      }));
      addSecurityLog('Fournisseur créé', `${partner.name} (${partner.city})`);
      triggerBackup('Cloud Auto', 'Vente / Stock');
      setShowCreateForm(false);
      showToast(`Fournisseur ${partner.name} ajouté`, 'success');
      return;
    }

    const distRecord = unifiedToDistributor(partner);
    setState((prev) => ({
      ...prev,
      distributors: isEdit
        ? prev.distributors.map((d) => (d.id === distRecord.id ? distRecord : d))
        : [distRecord, ...prev.distributors],
    }));
    addSecurityLog(
      isEdit ? 'Distributeur modifié' : 'Distributeur créé',
      `${partner.name} (${partner.city})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setShowCreateForm(false);
    setEditingDist(null);
    showToast(
      isEdit
        ? `Modifications enregistrées pour ${partner.name}`
        : `Distributeur ${partner.name} ajouté`,
      'success'
    );
  };

  const handleConfirmDelete = (partner: UnifiedPartnerRecord) => {
    setState((prev) => ({
      ...prev,
      distributors: prev.distributors.filter((d) => d.id !== partner.id),
    }));
    addSecurityLog('Distributeur supprimé', partner.name);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setDeleteTarget(null);
    if (detailDistId === partner.id) setDetailDistId(null);
    showToast(`Distributeur ${partner.name} supprimé`, 'info');
  };

  const handleConfirmOrder = (payload: {
    partner: UnifiedPartnerRecord;
    items: { name: string; qty: number; unitPrice: number }[];
    deliveryFee: number;
    note: string;
  }) => {
    const subtotal = payload.items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
    const totalQty = payload.items.reduce((sum, it) => sum + it.qty, 0);
    const total = subtotal + payload.deliveryFee;
    const dateStr = todayDate();
    const docNum = getNextDocNumber('Bon Commande', state.documents, state.sales, getDocYearFromDate(dateStr));
    const summary = payload.items.map((it) => `${it.qty}× ${it.name}`).join(', ');

    setState((prev) => ({
      ...prev,
      documents: [
        {
          id: `doc-${Date.now()}`,
          number: docNum,
          type: 'Bon Commande',
          date: dateStr,
          partyName: payload.partner.name,
          partyType: 'Fournisseur',
          city: payload.partner.city,
          address: payload.partner.address || payload.partner.city,
          phone: payload.partner.phone || state.settings.phone,
          items: payload.items.map((it, idx) => ({
            productId: `dist-${idx}`,
            name: it.name,
            qty: it.qty,
            unitPrice: it.unitPrice,
          })),
          subtotal,
          deliveryFee: payload.deliveryFee,
          tvaRate: 0,
          tvaAmount: 0,
          total,
          payment: payload.partner.paymentTerms === 'Comptant' ? 'Cash' : 'Virement',
          notes: payload.note || undefined,
          createdBy: currentUser?.name || 'Owner',
        },
        ...prev.documents,
      ],
      distributors: prev.distributors.map((d) =>
        d.id === payload.partner.id
          ? {
              ...d,
              lastOrderDate: dateStr,
              orderHistory: [
                {
                  id: `ord-${Date.now()}`,
                  number: docNum,
                  date: dateStr,
                  summary,
                  totalQty,
                  totalAmount: total,
                  status: 'En cours',
                },
                ...(d.orderHistory || []),
              ],
            }
          : d
      ),
    }));
    addSecurityLog('Commande distributeur', `${docNum} — ${payload.partner.name} (${formatMAD(total)})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    setOrderTarget(null);
    showToast(`Commande ${docNum} créée pour ${payload.partner.name}`, 'success');
  };

  const handleRecordPayment = (
    partner: UnifiedPartnerRecord,
    payload: { amount: number; method: PartnerPaymentMethod; note: string }
  ) => {
    const dateStr = todayDate();
    setState((prev) => ({
      ...prev,
      distributors: prev.distributors.map((d) =>
        d.id === partner.id
          ? {
              ...d,
              amountWeOwe: Math.max(0, (Number(d.amountWeOwe) || 0) - payload.amount),
              paymentHistory: [
                {
                  id: `pay-${Date.now()}`,
                  date: dateStr,
                  amount: payload.amount,
                  method: payload.method,
                  note: payload.note || undefined,
                },
                ...(d.paymentHistory || []),
              ],
            }
          : d
      ),
    }));
    addSecurityLog(
      'Règlement distributeur',
      `${partner.name} — ${formatMAD(payload.amount)} (${payload.method})`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast(`Règlement de ${formatMAD(payload.amount)} enregistré pour ${partner.name}`, 'success');
  };

  const handleMarkOrderDelivered = (distId: string, orderId: string, orderNumber?: string) => {
    setState((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === orderId || (orderNumber && d.number === orderNumber)
          ? { ...d, deliveryStatus: 'Livré' }
          : d
      ),
      distributors: prev.distributors.map((d) =>
        d.id === distId
          ? {
              ...d,
              orderHistory: (d.orderHistory || []).map((o) =>
                o.id === orderId || (orderNumber && o.number === orderNumber)
                  ? { ...o, status: 'Livré' }
                  : o
              ),
            }
          : d
      ),
    }));
    showToast('Commande marquée comme livrée', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-[1.3] text-start">
            {t('Distributeurs', 'الموزّعون', 'Distributors')}
          </h1>
          <p className="text-xs sm:text-sm text-[#777777]">
            {t(
              'Tarifs spéciaux, objectifs, fiches complètes et suivi contrats',
              'الأسعار الخاصة، الأهداف، البطاقات الكاملة ومتابعة العقود',
              'Special pricing, targets, full dossiers and contract tracking'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="mx-btn-primary px-4 py-2.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('Nouveau distributeur', 'موزّع جديد', 'New Distributor')}
        </button>
      </div>

      {/* KPIs + Search */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('CA mensuel total', 'إجمالي المبيعات الشهرية', 'Monthly Revenue')}</div>
          <div className="text-xl font-extrabold text-[#0F2A4A] dark:text-white tabular-nums mt-0.5">
            {formatMAD(totalCA)}
          </div>
        </div>
        <div className="mx-card p-4">
          <div className="text-xs text-[#64748B]">{t('Volume mensuel', 'الحجم الشهري', 'Monthly Volume')}</div>
          <div className="text-xl font-extrabold text-[#FF7A00] tabular-nums mt-0.5">
            {totalVol} {t('u.', 'وحدة', 'u.')}
          </div>
        </div>
        <div className="mx-card p-3 flex items-center gap-2">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Rechercher distributeur, zone...', 'ابحث عن موزّع، منطقة...', 'Search distributor, zone...')}
            className="w-full bg-transparent text-sm text-[#0F2A4A] dark:text-white focus:outline-none"
          />
        </div>
      </div>

      <div className="mx-card p-4 sm:p-5 min-w-0">
        {filteredDistributors.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#64748B]">Aucun distributeur trouvé.</div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredDistributors.map((d) => {
                const unified = distributorToUnified(d);
                const alert = getContractEndAlert(d.contractEnd);
                return (
                  <div
                    key={d.id}
                    {...getSelectionGestureProps({
                      onToggle: () => toggleDistSelection(d.id),
                      hasSelection: selectedDistIds.length > 0,
                      enabled: isOwner,
                    })}
                    onClick={() => setDetailDistId(d.id)}
                    className="rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2.5 text-xs cursor-pointer hover:border-[#FF7A00]/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        {isOwner && selectedDistIds.length > 0 && (
                          <SelectCheckbox
                            checked={selectedDistIds.includes(d.id)}
                            onToggle={() => toggleDistSelection(d.id)}
                            label={`Sélectionner ${d.name}`}
                          />
                        )}
                        <div className="w-9 h-9 rounded-[10px] bg-[#0F2A4A] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                          {getPartnerInitials(d.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F2A4A] dark:text-white truncate">{d.name}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {d.territory || d.city} · {d.phone}
                          </div>
                        </div>
                      </div>
                      <span className="font-extrabold text-[#FF7A00] tabular-nums shrink-0">
                        −{d.specialDiscountPct}%
                      </span>
                    </div>

                    {alert && (
                      <div className="rounded-lg bg-amber-50 dark:bg-amber-500/15 border border-amber-300 text-amber-800 dark:text-amber-200 px-2.5 py-1 text-[10px] font-bold">
                        {alert.text}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 tabular-nums">
                      <div>
                        <div className="text-[#64748B] text-[10px]">Volume</div>
                        <div className="font-bold text-[#0F2A4A] dark:text-white">{d.qtyMonthly} u.</div>
                      </div>
                      <div>
                        <div className="text-[#64748B] text-[10px]">CA mensuel</div>
                        <div className="font-bold text-[#0F2A4A] dark:text-white">{formatMAD(d.salesMonthly)}</div>
                      </div>
                      <div className="text-end">
                        <div className="text-[#64748B] text-[10px]">Fin contrat</div>
                        <div className="font-semibold text-[#475569] dark:text-slate-300">{d.contractEnd || '—'}</div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between gap-1.5 pt-2 border-t border-[#E2EAF4] dark:border-white/10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailDistId(d.id)}
                          className="p-2 rounded-[10px] bg-white dark:bg-white/10 text-[#0F2A4A] dark:text-white"
                          title="Détail"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={getWhatsAppHref(d.whatsapp || d.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-[10px] bg-emerald-50 text-emerald-700"
                          title="WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setEditingDist(unified)}
                          className="p-2 rounded-[10px] bg-white dark:bg-white/10 text-[#0F2A4A] dark:text-white"
                          title="Modifier"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(unified)}
                        className="p-2 rounded-[10px] bg-red-50 text-red-600"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2EAF4] dark:border-white/10 text-[#777777]">
                    {isOwner && selectedDistIds.length > 0 && (
                      <th className="py-2.5 pe-2 w-9 text-center">
                        <SelectCheckbox
                          checked={filteredDistributors.length > 0 && filteredDistributors.every((d) => selectedDistIds.includes(d.id))}
                          onToggle={() => {
                            const allSel = filteredDistributors.length > 0 && filteredDistributors.every((d) => selectedDistIds.includes(d.id));
                            setSelectedDistIds(allSel ? [] : filteredDistributors.map((d) => d.id));
                          }}
                          label="Tout sélectionner"
                        />
                      </th>
                    )}
                    <th className="py-2.5 pe-3 text-start">{t('Distributeur', 'الموزّع', 'Distributor')}</th>
                    <th className="py-2.5 px-2 text-start">{t('Zone / Ville', 'المنطقة / المدينة', 'Zone / City')}</th>
                    <th className="py-2.5 px-2 text-start">{t('Remise', 'الخصم', 'Discount')}</th>
                    <th className="py-2.5 px-2 text-end">{t('Volume / mois', 'الحجم / شهر', 'Volume / mo')}</th>
                    <th className="py-2.5 px-2 text-end">{t('CA mensuel', 'المبيعات الشهرية', 'Monthly Revenue')}</th>
                    <th className="py-2.5 px-2 text-end">{t('À payer', 'المستحق', 'Due')}</th>
                    <th className="py-2.5 px-2 text-end">{t('Fin contrat', 'نهاية العقد', 'Contract End')}</th>
                    <th className="py-2.5 ps-2 text-end">{t('Actions', 'إجراءات', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDistributors.map((d) => {
                    const unified = distributorToUnified(d);
                    const due = Number(d.amountWeOwe) || 0;
                    const alert = getContractEndAlert(d.contractEnd);
                    return (
                      <tr
                        key={d.id}
                        {...getSelectionGestureProps({
                          onToggle: () => toggleDistSelection(d.id),
                          hasSelection: selectedDistIds.length > 0,
                          enabled: isOwner,
                        })}
                        onClick={() => setDetailDistId(d.id)}
                        className={`border-b border-[#F2F6FC] dark:border-white/10 last:border-0 hover:bg-[#F8FAFD] dark:hover:bg-white/5 cursor-pointer transition-colors ${selectedDistIds.includes(d.id) ? 'bg-[#FFF4E8]/70' : ''}`}
                      >
                        {isOwner && selectedDistIds.length > 0 && (
                          <td className="py-3 pe-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <SelectCheckbox
                              checked={selectedDistIds.includes(d.id)}
                              onToggle={() => toggleDistSelection(d.id)}
                              label={`Sélectionner ${d.name}`}
                            />
                          </td>
                        )}
                        <td className="py-3 pe-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-[10px] bg-[#0F2A4A] text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                              {getPartnerInitials(d.name)}
                            </div>
                            <div>
                              <div className="font-bold text-[#0F2A4A] dark:text-white">{d.name}</div>
                              <div className="text-[11px] text-[#64748B] tabular-nums">{d.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2">{d.territory || d.city}</td>
                        <td className="py-3 px-2 font-extrabold text-[#FF7A00] tabular-nums">
                          −{d.specialDiscountPct}%
                        </td>
                        <td className="py-3 px-2 text-end tabular-nums">
                          {d.qtyMonthly} {t('u.', 'وحدة', 'u.')}
                        </td>
                        <td className="py-3 px-2 text-end tabular-nums font-bold text-[#0F2A4A] dark:text-white">
                          {formatMAD(d.salesMonthly)}
                        </td>
                        <td
                          className={`py-3 px-2 text-end tabular-nums font-bold ${
                            due > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatMAD(due)}
                        </td>
                        <td className="py-3 px-2 text-end tabular-nums">
                          <span className={alert ? 'text-amber-700 dark:text-amber-300 font-bold' : 'text-[#64748B]'}>
                            {d.contractEnd || '—'}
                          </span>
                        </td>
                        <td className="py-3 ps-2 text-end" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailDistId(d.id)}
                              className="p-1.5 rounded-lg hover:bg-[#E2EAF4] dark:hover:bg-white/10 text-[#0F2A4A] dark:text-white cursor-pointer"
                              title="Détail"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={getWhatsAppHref(d.whatsapp || d.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-700"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setEditingDist(unified)}
                              className="p-1.5 rounded-lg hover:bg-[#E2EAF4] dark:hover:bg-white/10 text-[#0F2A4A] dark:text-white cursor-pointer"
                              title="Modifier"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(unified)}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {activeDetailDist && (
        <PartnerDetailModal
          partner={distributorToUnified(activeDetailDist)}
          documents={state.documents}
          onClose={() => setDetailDistId(null)}
          onEdit={(p) => setEditingDist(p)}
          onOrder={(p, productName) => setOrderTarget({ partner: p, productName })}
          onDelete={(p) => setDeleteTarget(p)}
          onRecordPayment={handleRecordPayment}
          onMarkOrderDelivered={(orderId, orderNumber) =>
            handleMarkOrderDelivered(activeDetailDist.id, orderId, orderNumber)
          }
        />
      )}

      {(showCreateForm || editingDist) && (
        <PartnerFormModal
          defaultKind="distributor"
          initialPartner={editingDist}
          onClose={() => {
            setShowCreateForm(false);
            setEditingDist(null);
          }}
          onSave={handleSavePartner}
        />
      )}

      {orderTarget && (
        <PartnerOrderModal
          partner={orderTarget.partner}
          initialProductName={orderTarget.productName}
          onClose={() => setOrderTarget(null)}
          onConfirmOrder={handleConfirmOrder}
        />
      )}

      <PartnerDeleteConfirmModal
        partner={deleteTarget}
        pendingOrdersCount={
          deleteTarget ? getPartnerPendingOrdersCount(deleteTarget, state.documents) : 0
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDelete}
      />

      <GlobalSelectionBar
        items={selectedDistObjs.map((d) => ({ id: d.id, nom: d.name }))}
        pageLabel="Distributeurs"
        typeLabel="Distributeur"
        canDelete={isOwner}
        onDeleteConfirm={handleBulkDeleteDists}
        onExport={handleBulkExportDists}
        onClear={() => setSelectedDistIds([])}
      />
    </div>
  );
};
