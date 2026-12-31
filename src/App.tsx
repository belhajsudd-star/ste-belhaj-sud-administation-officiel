import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Inbox,
  Users,
  UserCheck,
  Building2,
  Truck,
  FileText,
  Wallet,
  RotateCcw,
  Receipt,
  CreditCard,
  MapPin,
  FileSignature,
  Tag,
  Trophy,
  BarChart3,
  RefreshCw,
  Bell,
  StickyNote,
  Cloud,
  Printer,
  Shield,
  Settings,
  Lightbulb,
  Menu,
  X,
  LogOut,
  Search,
  Sparkles,
  MessageSquare,
  CalendarCheck2,
  Lock,
  Eye,
  EyeOff,
  ClipboardCheck,
} from 'lucide-react';
import { AppProvider, useApp } from './erp/store';
import { PageId } from './erp/types';
import { getRoleLabel, getRoleShortLabel } from './erp/i18n';
import {
  canRoleDoAction,
  getFirstAccessiblePageForRole,
  resolveRoleIdForUser,
} from './erp/utils/rolesStore';
import {
  CommercialDashboardView,
  DriverDashboardView,
  GuardDashboardView,
  WarehouseDashboardView,
} from './erp/components/RoleDashboards';
import { LoginScreen } from './erp/components/LoginScreen';
import { LanguageSwitcher } from './erp/components/LanguageSwitcher';
import { MoroccanSidePattern } from './erp/components/Brand';
import { PrintModal } from './erp/components/PrintModal';
import { StandalonePrintView } from './erp/components/StandalonePrintView';
import { ProfileModal } from './erp/components/ProfileModal';
import { GlobalQuickAddButton } from './erp/components/GlobalQuickAddButton';
import { HideNumbersMask } from './erp/components/HideNumbersMask';
import { GlobalAiAssistant } from './erp/components/GlobalAiAssistant';
import { DashboardPage, ProductsPage, StockPage, SalesPage } from './erp/pages/DashboardAndOps';
import { OrdersPage, ClientsPage, WorkersPage, SuppliersPage, DistributorsPage } from './erp/pages/OrdersClientsPeople';
import { AttendancePage } from './erp/pages/AttendancePage';
import { DocumentsPage, CaissePage, ReturnsPage, ExpensesPage, DebtsPage } from './erp/pages/DocumentsAndFinance';
import { DeliveryPage, ContractsPage, OffersPage, TargetsPage, ReportsPage, PriceReviewPage } from './erp/pages/CommercialAndGrowth';
import { NotificationsPage, NotesPage, BackupPage, PrintingPage, SecurityPage, SettingsPage, AdvicePage } from './erp/pages/SystemAndSettings';
import { Growth2027Page } from './erp/pages/Growth2027Page';
import { AuditPage } from './erp/pages/AuditPage';
import { CompanyPage } from './erp/pages/CompanyPage';

interface NavEntry {
  id: PageId;
  fr: string;
  ar: string;
  en: string;
  icon: React.FC<{ className?: string }>;
  group: string;
}

const GROUP_LABELS: Record<string, { fr: string; ar: string; en: string }> = {
  Opérations: { fr: 'Opérations', ar: 'العمليات', en: 'Operations' },
  Relations: { fr: 'Relations', ar: 'العلاقات', en: 'Relations' },
  Finance: { fr: 'Finance', ar: 'المالية', en: 'Finance' },
  Croissance: { fr: 'Croissance', ar: 'النمو', en: 'Growth' },
  Système: { fr: 'Système', ar: 'النظام', en: 'System' },
};

const ALL_NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', fr: 'Tableau de bord', ar: 'لوحة التحكم', en: 'Dashboard', icon: LayoutDashboard, group: 'Opérations' },
  { id: 'sales', fr: 'Ventes / Rapide', ar: 'المبيعات السريعة', en: 'Quick Sales', icon: ShoppingCart, group: 'Opérations' },
  { id: 'orders', fr: 'Commandes Site 1', ar: 'طلبات الموقع 1', en: 'Website Orders', icon: Inbox, group: 'Opérations' },
  { id: 'products', fr: 'Produits', ar: 'المنتجات', en: 'Products', icon: Package, group: 'Opérations' },
  { id: 'stock', fr: 'Stock (IN / OUT)', ar: 'المخزون (دخول/خروج)', en: 'Stock (IN / OUT)', icon: Boxes, group: 'Opérations' },

  { id: 'clients', fr: 'Clients', ar: 'العملاء', en: 'Clients', icon: Users, group: 'Relations' },
  { id: 'attendance', fr: 'Présence / Absence', ar: 'الحضور والغياب', en: 'Attendance', icon: CalendarCheck2, group: 'Relations' },
  { id: 'workers', fr: 'Employés / Paie', ar: 'الموظفون والرواتب', en: 'Employees / Payroll', icon: UserCheck, group: 'Relations' },
  { id: 'suppliers', fr: 'Fournisseurs', ar: 'المورّدون', en: 'Suppliers', icon: Building2, group: 'Relations' },
  { id: 'distributors', fr: 'Distributeurs', ar: 'الموزّعون', en: 'Distributors', icon: Truck, group: 'Relations' },

  { id: 'documents', fr: 'Documents', ar: 'المستندات والفواتير', en: 'Documents & Invoices', icon: FileText, group: 'Finance' },
  { id: 'caisse', fr: 'Caisse', ar: 'الصندوق', en: 'Cash Register', icon: Wallet, group: 'Finance' },
  { id: 'returns', fr: 'Retours', ar: 'المرتجعات', en: 'Returns', icon: RotateCcw, group: 'Finance' },
  { id: 'expenses', fr: 'Dépenses', ar: 'المصاريف', en: 'Expenses', icon: Receipt, group: 'Finance' },
  { id: 'debts', fr: 'Dettes & Plafond', ar: 'الديون والسقف', en: 'Debts & Credit Limit', icon: CreditCard, group: 'Finance' },

  { id: 'delivery', fr: 'Livraisons', ar: 'التوصيل', en: 'Deliveries', icon: MapPin, group: 'Croissance' },
  { id: 'contracts', fr: 'Contrats', ar: 'العقود', en: 'Contracts', icon: FileSignature, group: 'Croissance' },
  { id: 'offers', fr: 'Offres Site 1', ar: 'العروض الترويجية', en: 'Offers', icon: Tag, group: 'Croissance' },
  { id: 'targets', fr: 'Objectifs', ar: 'الأهداف', en: 'Targets', icon: Trophy, group: 'Croissance' },
  { id: 'reports', fr: 'Rapports', ar: 'التقارير', en: 'Reports', icon: BarChart3, group: 'Croissance' },
  { id: 'price-review', fr: 'Révision Prix', ar: 'مراجعة الأسعار', en: 'Price Review', icon: RefreshCw, group: 'Croissance' },
  { id: 'growth-2027', fr: 'Pro 2027 (IA)', ar: 'النمو والذكاء 2027', en: 'Pro 2027 (AI)', icon: Sparkles, group: 'Croissance' },

  { id: 'notifications', fr: 'Notifications', ar: 'الإشعارات', en: 'Notifications', icon: Bell, group: 'Système' },
  { id: 'notes', fr: 'Mes Notes', ar: 'ملاحظاتي', en: 'My Notes', icon: StickyNote, group: 'Système' },
  { id: 'backup', fr: 'Backup Auto', ar: 'النسخ الاحتياطي', en: 'Auto Backup', icon: Cloud, group: 'Système' },
  { id: 'printing', fr: 'Impression', ar: 'الطباعة', en: 'Printing', icon: Printer, group: 'Système' },
  { id: 'security', fr: 'Sécurité', ar: 'الأمان', en: 'Security', icon: Shield, group: 'Système' },
  { id: 'company', fr: 'Mon Entreprise', ar: 'شركتي', en: 'My Company', icon: Building2, group: 'Système' },
  { id: 'settings', fr: 'Paramètres', ar: 'الإعدادات', en: 'Settings', icon: Settings, group: 'Système' },
  { id: 'audit', fr: 'تقييم الموقع / Audit', ar: 'تقييم الموقع / Audit', en: 'Site Audit', icon: ClipboardCheck, group: 'Système' },
  { id: 'advice', fr: 'Conseils Société', ar: 'نصائح الشركة', en: 'Business Advice', icon: Lightbulb, group: 'Système' },
];

const PageRenderer: React.FC<{ page: PageId; roleId: string }> = ({ page, roleId }) => {
  switch (page) {
    case 'dashboard':
      if (roleId === 'driver') return <DriverDashboardView />;
      if (roleId === 'worker') return <GuardDashboardView />;
      if (roleId === 'warehouse') return <WarehouseDashboardView />;
      if (roleId === 'commercial') return <CommercialDashboardView />;
      return <DashboardPage />;
    case 'products': return <ProductsPage />;
    case 'stock': return <StockPage />;
    case 'sales': return <SalesPage />;
    case 'orders': return <OrdersPage />;
    case 'clients': return <ClientsPage />;
    case 'attendance': return <AttendancePage />;
    case 'workers': return <WorkersPage />;
    case 'suppliers': return <SuppliersPage />;
    case 'distributors': return <DistributorsPage />;
    case 'documents': return <DocumentsPage />;
    case 'caisse': return <CaissePage />;
    case 'returns': return <ReturnsPage />;
    case 'expenses': return <ExpensesPage />;
    case 'debts': return <DebtsPage />;
    case 'delivery': return <DeliveryPage />;
    case 'contracts': return <ContractsPage />;
    case 'offers': return <OffersPage />;
    case 'targets': return <TargetsPage />;
    case 'reports': return <ReportsPage />;
    case 'price-review': return <PriceReviewPage />;
    case 'notifications': return <NotificationsPage />;
    case 'notes': return <NotesPage />;
    case 'backup': return <BackupPage />;
    case 'printing': return <PrintingPage />;
    case 'security': return <SecurityPage />;
    case 'settings': return <SettingsPage />;
    case 'company': return <CompanyPage />;
    case 'advice': return <AdvicePage />;
    case 'growth-2027': return <Growth2027Page />;
    case 'audit': return <AuditPage />;
  }
};

const ErpShell: React.FC = () => {
  const {
    currentUser,
    activePage,
    setActivePage,
    canAccessPage,
    rolesStore,
    activeRoleName,
    isOwner,
    logout,
    state,
    language,
    toast,
    printDoc,
    setPrintDoc,
    registerBackInterceptor,
    hideNumbers,
    toggleHideNumbers,
    t,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const scrollSpeedRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const stopAutoScroll = useCallback(() => {
    scrollSpeedRef.current = 0;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const startAutoScrollLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    const step = () => {
      const el = navRef.current;
      const speed = scrollSpeedRef.current;
      if (!el || speed === 0) {
        rafIdRef.current = null;
        return;
      }
      el.scrollTop += speed;
      rafIdRef.current = requestAnimationFrame(step);
    };
    rafIdRef.current = requestAnimationFrame(step);
  }, []);

  const handleNavMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const el = navRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const edge = 60;
      const y = e.clientY - rect.top;
      const distBottom = rect.height - y;

      if (y >= 0 && y < edge) {
        const intensity = 1 - y / edge;
        scrollSpeedRef.current = -(0.6 + intensity * 2.2);
        startAutoScrollLoop();
      } else if (distBottom >= 0 && distBottom < edge) {
        const intensity = 1 - distBottom / edge;
        scrollSpeedRef.current = 0.6 + intensity * 2.2;
        startAutoScrollLoop();
      } else {
        stopAutoScroll();
      }
    },
    [startAutoScrollLoop, stopAutoScroll]
  );

  useEffect(() => {
    return () => stopAutoScroll();
  }, [stopAutoScroll]);

  useEffect(() => {
    return registerBackInterceptor(() => {
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      return false;
    });
  }, [registerBackInterceptor, drawerOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  // Immediately redirect if the owner revokes access to the current page
  useEffect(() => {
    if (!currentUser) return;
    if (!canAccessPage(activePage)) {
      const next = getFirstAccessiblePageForRole(currentUser, rolesStore) || 'notifications';
      if (next !== activePage) {
        setActivePage(next);
      }
    }
  }, [currentUser, activePage, rolesStore, canAccessPage, setActivePage]);

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        {toast && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-[#1A3A7A] text-white text-xs font-semibold shadow-lg max-w-[calc(100vw-24px)] text-center whitespace-normal">
            {toast.message}
          </div>
        )}
      </>
    );
  }

  const allowedItems = ALL_NAV_ITEMS.filter((item) => canAccessPage(item.id));
  const navLabel = (item: NavEntry) => t(item.fr, item.ar, item.en);
  const groupLabel = (grp: string) => {
    const entry = GROUP_LABELS[grp];
    if (!entry) return grp;
    return t(entry.fr, entry.ar, entry.en);
  };
  const filteredNav = allowedItems.filter((item) => {
    const q = navSearch.toLowerCase();
    return (
      !q ||
      navLabel(item).toLowerCase().includes(q) ||
      item.fr.toLowerCase().includes(q) ||
      item.en.toLowerCase().includes(q) ||
      item.ar.includes(navSearch)
    );
  });
  const groups = Array.from(new Set(filteredNav.map((i) => i.group)));

  const unreadCount = state.notifications.filter(
    (n) => !n.read && (currentUser.role === 'owner' || n.roles.includes(currentUser.role))
  ).length;

  const mobileTabs = allowedItems.slice(0, 4);

  const navigate = (id: PageId) => {
    setActivePage(id);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const userInitials = currentUser.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleToggleMenu = () => {
    setDrawerOpen((open) => !open);
  };

  const handleCloseSidebar = () => {
    setDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full lg:max-h-[calc(100vh-96px)] bg-transparent text-white">
      {/* Menu Top: Centered transparent logo + STE BELHAJ SUD + close button */}
      <div className="relative px-5 pt-5 pb-4 bg-transparent border-b border-white/10 flex flex-col items-center text-center shrink-0">
        <button
          onClick={handleCloseSidebar}
          aria-label={t('Fermer le menu', 'إغلاق القائمة', 'Close menu')}
          title={t('Fermer le menu', 'إغلاق القائمة', 'Close menu')}
          className="absolute top-3 end-3 w-8 h-8 rounded-[10px] text-white/65 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex justify-center mt-1">
          <img
            src="/assets/ste-belhaj-sud-logo-on-dark.png"
            alt="STE BELHAJ SUD"
            className="mx-logo-img w-[104px] h-auto object-contain block"
          />
        </div>
        <div className="mt-3 text-[16px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
          STE BELHAJ SUD
        </div>
      </div>

      {/* Glass User Card */}
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={() => { setProfileOpen(true); setDrawerOpen(false); }}
          className="w-full flex items-center gap-3 p-3 rounded-[12px] bg-white/[0.08] hover:bg-white/[0.14] backdrop-blur-md border border-white/15 text-start transition-colors cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full bg-[#FF7A00]/85 text-white text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden shadow-[0_4px_12px_rgba(255,122,0,0.28)]">
            {currentUser.photo ? (
              <img src={currentUser.photo} alt={currentUser.name} className="w-full h-full object-cover" />
            ) : (
              userInitials || 'SB'
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white truncate">{currentUser.name}</div>
            <div className="text-xs text-white/70 truncate">
              {activeRoleName}
            </div>
          </div>
        </button>
      </div>

      {/* Glass Search Bar */}
      <div className="px-4 pt-4 pb-2">
        <div className="relative">
          <Search className="w-4 h-4 text-white/70 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder={t('Chercher une page...', 'ابحث عن صفحة...', 'Search a page...')}
            className="w-full bg-white/[0.08] backdrop-blur-md text-white placeholder:text-white/60 rounded-[12px] ps-10 pe-3.5 py-2.5 text-sm border border-white/15 focus:outline-none focus:bg-white/[0.14] focus:ring-2 focus:ring-[#FF7A00]/60 transition-all"
          />
        </div>
      </div>

      {/* Navigation Sections — scrollable with hidden scrollbar + smooth mouse-edge auto-scroll */}
      <nav
        ref={navRef}
        onMouseMove={handleNavMouseMove}
        onMouseLeave={stopAutoScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((grp) => (
          <div key={grp}>
            <div className="px-3 mb-2 text-[11px] font-medium uppercase text-white/50">
              {groupLabel(grp)}
            </div>
            <div className="space-y-1">
              {filteredNav
                .filter((i) => i.group === grp)
                .map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigate(item.id)}
                      className={`w-full px-3.5 py-2.5 rounded-[12px] text-[14px] flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#FF7A00]/85 text-white font-bold shadow-[0_6px_18px_rgba(255,122,0,0.3)]'
                          : 'bg-transparent text-white font-medium hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0 text-white" />
                      <span className="truncate">{navLabel(item)}</span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span
                          className={`ms-auto text-xs font-bold tabular-nums px-2 py-0.5 rounded-full ${
                            active ? 'bg-white/25 text-white' : 'bg-[#FF7A00]/85 text-white'
                          }`}
                        >
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Logout Button: glass outline, rounded */}
      <div className="p-4 border-t border-white/10">
        <button
          onClick={logout}
          className="w-full py-2.5 rounded-[12px] bg-transparent border border-white/30 text-sm font-medium text-white hover:bg-white/10 hover:border-white/50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('Déconnexion (PIN)', 'تسجيل الخروج (PIN)', 'Lock / Sign Out (PIN)')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`relative min-h-screen w-full max-w-full overflow-x-hidden mx-canvas flex ${
        activePage === 'dashboard' ? 'bg-[#F8F9FB] dark:bg-transparent' : ''
      }`}
    >
      <MoroccanSidePattern />

      {/* Corporate White Top Header Bar — fixed 64px mobile / 72px desktop, white #FFFFFF, soft shadow, always on top */}
      <header
        dir="ltr"
        className="no-print fixed top-0 left-0 right-0 z-50 h-[64px] lg:h-[72px] px-2 sm:px-6 bg-[#FFFFFF] border-b border-[#E5EBF2] shadow-[0_2px_18px_rgba(15,42,74,0.07)] flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-1 sm:gap-4"
      >
        {/* Left side on desktop / grouped before Hamburger on mobile: Avatar + Language + Messages (desktop) + Bell */}
        <div className="order-2 lg:order-1 flex items-center gap-1 sm:gap-2.5 min-w-0 shrink-0 lg:justify-self-start ms-auto lg:ms-0">
          {/* User avatar */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            title={t('Mon Profil', 'ملفي الشخصي', 'My Profile')}
            className="order-3 lg:order-1 flex items-center gap-2.5 lg:pe-2.5 lg:border-e lg:border-[#E5EBF2] min-w-0 text-start cursor-pointer shrink-0"
          >
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-[#0F2A4A] text-white text-[10px] sm:text-xs font-bold flex items-center justify-center shrink-0 ring-2 ring-[#FF7A00]/25 overflow-hidden">
              {currentUser.photo ? (
                <img src={currentUser.photo} alt={currentUser.name} className="w-full h-full object-cover" />
              ) : (
                userInitials || 'SB'
              )}
            </div>
            <div className="hidden lg:flex flex-col leading-tight min-w-0">
              <span className="text-[13px] font-semibold text-[#0F2A4A] truncate max-w-[300px]">
                {t('Connecté', 'متصل', 'Connected')} : {currentUser.name} - {activeRoleName}
              </span>
            </div>
          </button>

          {/* Language switcher dropdown FR | AR | EN */}
          <div className="order-1 lg:order-2 shrink-0">
            <LanguageSwitcher align="auto" />
          </div>

          {/* Messages icon */}
          <button
            onClick={() => navigate(canAccessPage('notes') ? 'notes' : 'notifications')}
            aria-label={t('Messages', 'الرسائل', 'Messages')}
            title={t('Messages', 'الرسائل', 'Messages')}
            className="hidden sm:inline-flex lg:order-3 w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A] items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-[18px] h-[18px]" />
          </button>

          {/* Notifications bell with orange dot */}
          <button
            onClick={() => navigate('notifications')}
            aria-label={t('Notifications', 'الإشعارات', 'Notifications')}
            title={t('Notifications', 'الإشعارات', 'Notifications')}
            className="order-2 lg:order-4 relative w-8 h-8 sm:w-10 sm:h-10 rounded-[10px] border border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Bell className="w-[15px] h-[15px] sm:w-[18px] sm:h-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] sm:min-w-[18px] sm:h-[18px] px-1 rounded-full bg-[#FF7A00] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Hide/Show numbers eye icon button — right next to Notifications */}
          <button
            type="button"
            onClick={toggleHideNumbers}
            aria-pressed={hideNumbers}
            aria-label={hideNumbers ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
            title={hideNumbers ? 'إظهار الأرقام' : 'إخفاء الأرقام'}
            className={`order-2 lg:order-5 w-8 h-8 sm:w-10 sm:h-10 rounded-[10px] border flex items-center justify-center transition-colors shrink-0 cursor-pointer shadow-[0_1px_4px_rgba(15,42,74,0.06)] ${
              hideNumbers
                ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#FF7A00]'
                : 'border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/25 text-[#0F2A4A]'
            }`}
          >
            {hideNumbers ? (
              <EyeOff className="w-[15px] h-[15px] sm:w-[18px] sm:h-[18px]" />
            ) : (
              <Eye className="w-[15px] h-[15px] sm:w-[18px] sm:h-[18px]" />
            )}
          </button>
        </div>

        {/* Center on desktop / Left on mobile: Official transparent logo + STE BELHAJ SUD */}
        <div className="order-1 lg:order-2 flex items-center justify-start lg:justify-center gap-1.5 sm:gap-3 min-w-0 lg:justify-self-center">
          <img
            src="/assets/ste-belhaj-sud-logo.png"
            alt="STE BELHAJ SUD"
            className="mx-logo-img h-7 sm:h-[44px] w-auto object-contain block shrink-0"
          />
          <span className="text-[11px] sm:text-[18px] font-bold text-[#0F2A4A] truncate max-w-[96px] sm:max-w-none">
            STE BELHAJ SUD
          </span>
        </div>

        {/* Right side (BOTH mobile AND PC): Hamburger ☰ always visible */}
        <div className="order-3 flex items-center justify-self-end shrink-0">
          <button
            onClick={handleToggleMenu}
            aria-expanded={drawerOpen}
            aria-controls="main-hamburger-menu"
            aria-label={drawerOpen ? t('Fermer le menu', 'إغلاق القائمة', 'Close menu') : t('Ouvrir le menu', 'فتح القائمة', 'Open menu')}
            title={drawerOpen ? t('Fermer le menu', 'إغلاق القائمة', 'Close menu') : t('Ouvrir le menu', 'فتح القائمة', 'Open menu')}
            className={`w-9 h-9 sm:w-[44px] sm:h-[44px] rounded-[10px] sm:rounded-[12px] border shadow-[0_1px_4px_rgba(15,42,74,0.06)] transition-colors flex items-center justify-center shrink-0 cursor-pointer ${
              drawerOpen
                ? 'border-[#FF7A00] bg-[#FFF4E8] text-[#0F2A4A]'
                : 'border-[#E2E8F0] bg-[#FFFFFF] hover:bg-[#F8FAFC] hover:border-[#0F2A4A]/30 text-[#0F2A4A]'
            }`}
          >
            {drawerOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" /> : <Menu className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />}
          </button>
        </div>
      </header>

      {/* Overlay Backdrop below header (dimmed on mobile drawer, transparent click-outside catcher on PC dropdown) */}
      <div
        onClick={handleCloseSidebar}
        aria-hidden="true"
        className={`no-print fixed top-[64px] lg:top-[72px] left-0 right-0 bottom-0 z-30 bg-[#0F172A]/35 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none transition-opacity duration-200 ease-out ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Right-side Hamburger Menu: 280px drawer on mobile, dropdown panel directly under ☰ on PC */}
      <aside
        id="main-hamburger-menu"
        aria-hidden={!drawerOpen}
        className={`no-print fixed top-[64px] right-0 bottom-0 lg:top-[78px] lg:right-6 lg:bottom-auto z-40 w-[280px] max-w-[85vw] lg:w-[320px] h-[calc(100vh-64px)] lg:h-auto lg:max-h-[calc(100vh-96px)] bg-[#0F2A4A]/55 backdrop-blur-[25px] border-l border-white/15 lg:border lg:border-white/20 rounded-bl-2xl lg:rounded-2xl shadow-[-8px_4px_32px_rgba(15,42,74,0.22)] lg:shadow-[0_18px_48px_rgba(15,42,74,0.28)] overflow-hidden transition-all duration-200 ease-out origin-top-right ${
          drawerOpen
            ? 'translate-x-0 lg:translate-y-0 lg:scale-100 opacity-100 pointer-events-auto'
            : 'translate-x-full lg:translate-x-0 lg:-translate-y-2 lg:scale-95 opacity-0 pointer-events-none'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden relative z-10 pt-[64px] lg:pt-[72px]">
        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-10 min-w-0 space-y-4">
          {!isOwner && !getFirstAccessiblePageForRole(currentUser, rolesStore) && (
            <div className="mx-card p-5 border-2 border-[#FF7A00]/35 bg-[#FFF4E8]/70 dark:bg-[#FF7A00]/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF7A00] text-white flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="font-bold text-sm text-[#0F2A4A] dark:text-white">
                    {t(
                      'Aucune tâche attribuée à votre rôle pour le moment',
                      'لم يتم إسناد أي مهمة لدورك بعد',
                      'No tasks assigned to your role yet'
                    )}
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300">
                    {t(
                      'Demandez au Gérant de cocher vos tâches dans Paramètres → Rôles & Permissions.',
                      'اطلب من المدير تفعيل مهامك من الإعدادات ← الأدوار والصلاحيات.',
                      'Ask the Manager to enable your tasks in Settings → Roles & Permissions.'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="mx-btn-outline px-3.5 py-2 text-xs font-semibold shrink-0 cursor-pointer"
              >
                {t('Changer de compte', 'تغيير الحساب', 'Switch Account')}
              </button>
            </div>
          )}
          <PageRenderer page={activePage} roleId={resolveRoleIdForUser(currentUser, rolesStore)} />
        </main>
      </div>

      {/* Compact Mobile Bottom Nav — quick page shortcuts only; main menu is ONLY from top-right hamburger */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 safe-pb bg-white/95 dark:bg-[#0D1E40]/95 backdrop-blur-md border-t border-[#D6E2F0] dark:border-white/10 grid grid-cols-4 items-center px-1">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`min-w-0 overflow-hidden flex flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] leading-tight font-medium ${
                active ? 'text-[#FF7A00] font-bold' : 'text-[#64748B] dark:text-white/70'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FF7A00]' : 'text-[#1A3A7A] dark:text-white/70'}`} />
              <span className="truncate max-w-full">
                {navLabel(item).split(' ')[0]}
              </span>
            </button>
          );
        })}
      </nav>

      <HideNumbersMask />
      {canRoleDoAction(currentUser, 'ai', 'view', rolesStore) && <GlobalAiAssistant />}
      <GlobalQuickAddButton />
      <PrintModal />
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onOpenCompany={() => navigate('company')}
      />

      {toast && (
        <div
          className={`no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[130] px-5 py-2.5 rounded-full text-xs font-semibold shadow-xl max-w-[calc(100vw-24px)] text-center whitespace-normal ${
            toast.type === 'error'
              ? 'bg-[#FF7A00] text-white'
              : 'bg-[#1A3A7A] text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default function App() {
  const isStandalonePrint =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('print') === '1';

  return (
    <AppProvider>
      {isStandalonePrint ? <StandalonePrintView /> : <ErpShell />}
    </AppProvider>
  );
}
