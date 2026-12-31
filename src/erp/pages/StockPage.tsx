import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  MapPin,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { useApp } from '../store';
import {
  canRoleDoAction,
  canSeePurchasePrice,
} from '../utils/rolesStore';
import { Product, ProductVariant, StockMovement, Supplier } from '../types';
import { ProductImage, formatMAD, nowTimestamp, todayDate } from '../components/Brand';
import { DiscardConfirmDialog, ModalCloseButton, ModalPortal } from '../components/ModalPortal';
import {
  buildStockTotalsBreakdown,
  findVariantBySize,
  formatUnitsAndCartons,
  getDefaultPiecesPerCarton,
  normSize,
  resolvePiecesPerCarton,
} from '../utils/variantStock';
import {
  StockEntryCommitPayload,
  StockEntryWizard,
  formatStagedLineQty,
} from '../components/StockEntryWizard';
import { StockDetailModal, StockDetailMode } from '../components/StockDetailModal';

const SIZE_CHOICES_BASE = [
  '1L',
  '1.8L',
  '4L',
  '5L',
  '20L',
  '200L',
  '208L',
  '500GM',
  '1KGS',
  '5KGS',
  '15KGS',
  '180KGS',
] as const;

const PAGE_SIZE = 8;

const formatMovementQtyDisplay = (m: StockMovement): string => {
  const sz = extractSizeFromMovement(m);
  if (m.entryMode === 'barrel') {
    const cap = m.barrelLitres && m.barrelLitres > 0 ? m.barrelLitres : normSize(sz) === '208L' ? 208 : normSize(sz) === '180KGS' ? 180 : 200;
    return formatStagedLineQty({
      size: sz,
      mode: 'barrel',
      count: m.qty,
      piecesPerCarton: 1,
      barrelLitres: cap,
      totalUnits: m.qty,
    });
  }
  if (m.entryMode === 'carton' && m.cartons && m.piecesPerCarton) {
    return formatStagedLineQty({
      size: sz,
      mode: 'carton',
      count: m.cartons,
      piecesPerCarton: m.piecesPerCarton,
      barrelLitres: 0,
      totalUnits: m.qty,
    });
  }
  if (m.cartons && m.piecesPerCarton) {
    return formatUnitsAndCartons(sz, m.qty, m.piecesPerCarton, m.cartons);
  }
  return `${m.qty} pièce${m.qty > 1 ? 's' : ''}`;
};

const mapProductSizeToFormat = (size: string): string => {
  if (!size) return '5L';
  const match = SIZE_CHOICES_BASE.find((s) => normSize(s) === normSize(size));
  return match || size;
};

const extractSizeFromMovement = (m: StockMovement): string => {
  if (m.size) return m.size;
  const match = m.productName.match(/\(([^)]+)\)\s*$/);
  return match ? match[1] : '—';
};

const stripSizeFromName = (name: string): string => name.replace(/\s*\([^)]+\)\s*$/, '').trim();

const getProductTotalStock = (p: Product): number => {
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock) || 0), 0);
  }
  return Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0));
};

const getVariantRowsForProduct = (
  p: Product
): Array<{ size: string; stock: number; piecesPerCarton: number; price: number; purchasePrice: number }> => {
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    return p.variants.map((v) => ({
      size: v.size,
      stock: Math.max(0, Number(v.stock) || 0),
      piecesPerCarton:
        v.piecesPerCarton && v.piecesPerCarton > 0
          ? Math.floor(v.piecesPerCarton)
          : getDefaultPiecesPerCarton(v.size),
      price: Math.max(0, Number(v.price) || 0),
      purchasePrice: Math.max(0, Number(v.purchasePrice) || 0),
    }));
  }
  return [
    {
      size: p.size,
      stock: Math.max(0, (p.stockShop || 0) + (p.stockWarehouse || 0)),
      piecesPerCarton:
        p.piecesPerCarton && p.piecesPerCarton > 0
          ? Math.floor(p.piecesPerCarton)
          : getDefaultPiecesPerCarton(p.size),
      price: Math.max(0, Number(p.salePrice) || 0),
      purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
    },
  ];
};

const applyVariantStockDelta = (
  p: Product,
  targetSize: string,
  qtyDelta: number,
  options?: {
    purchasePrice?: number;
    piecesPerCarton?: number;
    updatePriceIfOwner?: boolean;
  }
): Product => {
  const cleanTarget = mapProductSizeToFormat(targetSize);
  const targetKey = normSize(cleanTarget);
  const prevVariants: ProductVariant[] = Array.isArray(p.variants) ? [...p.variants] : [];
  const existingIdx = prevVariants.findIndex((v) => normSize(v.size) === targetKey);
  const hasPrevMainStock = (p.stockShop || 0) + (p.stockWarehouse || 0);

  let nextVariants: ProductVariant[];
  if (existingIdx !== -1) {
    nextVariants = prevVariants.map((v, idx) => {
      if (idx !== existingIdx) return v;
      return {
        ...v,
        stock: Math.max(0, (Number(v.stock) || 0) + qtyDelta),
        purchasePrice:
          options?.updatePriceIfOwner && options.purchasePrice && options.purchasePrice > 0
            ? options.purchasePrice
            : v.purchasePrice,
        piecesPerCarton:
          options?.piecesPerCarton && options.piecesPerCarton > 0
            ? Math.floor(options.piecesPerCarton)
            : v.piecesPerCarton,
      };
    });
  } else {
    // Preserve existing legacy stock on main size if product had no variant rows yet
    if (prevVariants.length === 0 && hasPrevMainStock > 0 && normSize(p.size) !== targetKey) {
      prevVariants.push({
        id: `var-main-${p.id}`,
        size: p.size,
        price: Math.max(0, Number(p.salePrice) || 0),
        purchasePrice: Math.max(0, Number(p.purchasePrice) || 0),
        stock: hasPrevMainStock,
        barcode: p.barcode || '',
        piecesPerCarton: resolvePiecesPerCarton(p, p.size),
      });
    }
    const baseStock =
      prevVariants.length === 0 && normSize(p.size) === targetKey ? hasPrevMainStock : 0;
    nextVariants = [
      ...prevVariants,
      {
        id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        size: cleanTarget,
        price: normSize(p.size) === targetKey ? Math.max(0, Number(p.salePrice) || 0) : 0,
        purchasePrice:
          options?.updatePriceIfOwner && options.purchasePrice && options.purchasePrice > 0
            ? options.purchasePrice
            : normSize(p.size) === targetKey
              ? Math.max(0, Number(p.purchasePrice) || 0)
              : 0,
        stock: Math.max(0, baseStock + qtyDelta),
        barcode: normSize(p.size) === targetKey ? p.barcode || '' : '',
        piecesPerCarton:
          options?.piecesPerCarton && options.piecesPerCarton > 0
            ? Math.floor(options.piecesPerCarton)
            : getDefaultPiecesPerCarton(cleanTarget),
      },
    ];
  }

  return {
    ...p,
    variants: nextVariants,
    purchasePrice:
      options?.updatePriceIfOwner &&
      options.purchasePrice &&
      options.purchasePrice > 0 &&
      normSize(p.size) === targetKey
        ? options.purchasePrice
        : p.purchasePrice,
    piecesPerCarton:
      options?.piecesPerCarton &&
      options.piecesPerCarton > 0 &&
      normSize(p.size) === targetKey
        ? Math.floor(options.piecesPerCarton)
        : p.piecesPerCarton,
  };
};

export const StockPage: React.FC = () => {
  const {
    state,
    setState,
    currentUser,
    rolesStore,
    isOwner,
    showToast,
    triggerBackup,
    exportReportExcel,
    addSecurityLog,
    focusTarget,
    setFocusTarget,
    clearFocusTarget,
    setActivePage,
  } = useApp();
  const canCreateStock = canRoleDoAction(currentUser, 'stock', 'create', rolesStore);
  const showCostPrice = canSeePurchasePrice(currentUser, rolesStore);

  const lowThreshold = Math.max(1, state.settings.stockLowThreshold || 10);
  const formRef = useRef<HTMLDivElement>(null);

  // ---- Form State ----
  const [moveType, setMoveType] = useState<'IN' | 'OUT'>('IN');
  // 6-step Entrée IN / Sortie OUT wizard hand-off (Inventaire click & Notification deep-link)
  const [wizardSelection, setWizardSelection] = useState<{
    productId: string;
    size?: string;
    nonce: number;
  } | null>(null);
  const [latestSupplierName, setLatestSupplierName] = useState<string>('');

  // ---- Quick Add Supplier Modal ----
  const [addSupplierOpen, setAddSupplierOpen] = useState<boolean>(false);
  const [confirmDiscardSupplier, setConfirmDiscardSupplier] = useState<boolean>(false);
  const [newSupName, setNewSupName] = useState<string>('');
  const [newSupPhone, setNewSupPhone] = useState<string>('');
  const [newSupCity, setNewSupCity] = useState<string>('Marrakech');

  const isSupplierDirty =
    newSupName.trim().length > 0 ||
    newSupPhone.trim().length > 0 ||
    (newSupCity.trim().length > 0 && newSupCity.trim() !== 'Marrakech');

  const requestCloseSupplierModal = () => {
    if (isSupplierDirty) {
      setConfirmDiscardSupplier(true);
    } else {
      setAddSupplierOpen(false);
    }
  };

  // ---- Confirm Modals ----
  const [cancelTarget, setCancelTarget] = useState<StockMovement | null>(null);
  const [viewMovement, setViewMovement] = useState<StockMovement | null>(null);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState<boolean>(false);
  const [detailModalMode, setDetailModalMode] = useState<StockDetailMode | null>(null);

  // ---- Inventaire Filters ----
  const [invSearch, setInvSearch] = useState<string>('');
  const [invFilter, setInvFilter] = useState<'ALL' | 'LOW' | 'OUT' | 'LOCATION'>('ALL');
  const [invLocation, setInvLocation] = useState<'Dépôt' | 'Magasin'>('Dépôt');

  // ---- Historique Filters & Pagination ----
  const [histDate, setHistDate] = useState<string>('');
  const [histType, setHistType] = useState<'ALL' | 'IN' | 'OUT' | 'DAMAGED' | 'RETURN'>('ALL');
  const [histProduct, setHistProduct] = useState<string>('ALL');
  const [histPage, setHistPage] = useState<number>(1);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const invItemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Reset pagination when history filters change
  useEffect(() => {
    setHistPage(1);
  }, [histDate, histType, histProduct]);

  // Handle deep-link focus from Notifications (e.g. "Rupture de stock — 15W-40 (4L)")
  useEffect(() => {
    if (!focusTarget || focusTarget.page !== 'stock') return;
    if (focusTarget.query === '__QUICK_ADD__') {
      clearFocusTarget();
      setMoveType('IN');
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    const byId = focusTarget.id
      ? state.products.find((p) => p.id === focusTarget.id)
      : undefined;
    const q = (focusTarget.query || '').trim().toLowerCase();
    const matched =
      byId ||
      (q
        ? state.products.find(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.sku.toLowerCase().includes(q) ||
              (p.viscosityGrades && q.includes(p.viscosityGrades.toLowerCase()))
          )
        : undefined);
    clearFocusTarget();
    if (!matched) return;

    setInvFilter('ALL');
    setInvSearch('');
    const sz = mapProductSizeToFormat(matched.size);
    setMoveType('IN');
    setWizardSelection({ productId: matched.id, size: sz, nonce: Date.now() });
    setHighlightedProductId(matched.id);
    window.setTimeout(() => {
      invItemRefs.current[matched.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [focusTarget, state.products, clearFocusTarget]);

  // ---- Top Stats (accurate per-variant breakdown) ----
  const stats = useMemo(
    () => buildStockTotalsBreakdown(state.products, lowThreshold),
    [state.products, lowThreshold]
  );

  // ---- Inventaire Filtered List ----
  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return state.products.filter((p) => {
      const total = getProductTotalStock(p);
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.size.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (Array.isArray(p.variants) && p.variants.some((v) => v.size.toLowerCase().includes(q)));
      if (!matchesSearch) return false;
      if (invFilter === 'LOW') return total > 0 && total < lowThreshold;
      if (invFilter === 'OUT') return total === 0;
      if (invFilter === 'LOCATION') {
        return invLocation === 'Magasin' ? p.stockShop > 0 : p.stockWarehouse > 0;
      }
      return true;
    });
  }, [state.products, invSearch, invFilter, invLocation, lowThreshold]);

  // ---- Historique Filtered List ----
  const filteredMovements = useMemo(() => {
    return state.stockMovements.filter((m) => {
      if (histType !== 'ALL' && m.type !== histType) return false;
      if (histDate && !m.timestamp.startsWith(histDate)) return false;
      if (histProduct !== 'ALL' && m.productId !== histProduct) return false;
      return true;
    });
  }, [state.stockMovements, histType, histDate, histProduct]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const currentPage = Math.min(histPage, totalPages);
  const paginatedMovements = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredMovements.slice(start, start + PAGE_SIZE);
  }, [filteredMovements, currentPage]);

  // ---- Handlers ----
  const selectProduct = (
    p: Product,
    forceType?: 'IN' | 'OUT',
    scrollToForm = false,
    forcedSize?: string
  ) => {
    const sz = mapProductSizeToFormat(forcedSize || p.size);
    if (forceType) {
      setMoveType(forceType);
    }
    setWizardSelection({ productId: p.id, size: sz, nonce: Date.now() });
    showToast(`Sélectionné : ${p.name} (${sz})`, 'info');

    if (scrollToForm && window.innerWidth < 1024) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const switchMoveType = (nextType: 'IN' | 'OUT') => {
    if (nextType === moveType) return;
    setMoveType(nextType);
    setWizardSelection(null);
  };

  const handleCommitWizardEntry = (payload: StockEntryCommitPayload) => {
    if (payload.lines.length === 0) return;

    const timePart = nowTimestamp().slice(11, 19);
    const timestamp = `${payload.date || todayDate()} ${timePart}`;
    const partyLabel = payload.supplierName.trim();
    const bonRef = payload.invoiceRef.trim() || undefined;
    const baseId = Date.now();

    const newMovements: StockMovement[] = [];
    const linesToApply: Array<{
      productId: string;
      size: string;
      qty: number;
      ppc?: number;
      unitPrice: number;
    }> = [];

    let totalUnitsAdded = 0;

    payload.lines.forEach((line, idx) => {
      const prod = state.products.find((p) => p.id === line.productId);
      if (!prod) return;
      const cleanQty = Math.max(0, Math.floor(line.totalUnits));
      if (cleanQty <= 0) return;

      const unitPrice = isOwner
        ? Math.max(0, Number(line.purchasePrice) || 0)
        : Math.max(
            0,
            Number(findVariantBySize(prod, line.size)?.purchasePrice ?? prod.purchasePrice) || 0
          );
      const shopDelta = payload.location === 'Magasin' ? cleanQty : 0;
      const warehouseDelta = payload.location === 'Magasin' ? 0 : cleanQty;

      totalUnitsAdded += cleanQty;
      linesToApply.push({
        productId: prod.id,
        size: line.size,
        qty: cleanQty,
        ppc: line.mode === 'carton' ? line.piecesPerCarton : line.mode === 'barrel' ? 1 : undefined,
        unitPrice,
      });

      const qtyText = formatStagedLineQty(line);

      newMovements.push({
        id: `sm-${baseId}-${idx}`,
        type: 'IN',
        productId: prod.id,
        productName: `${prod.name} (${line.size})`,
        size: line.size,
        qty: cleanQty,
        entryMode: line.mode,
        cartons: line.mode === 'carton' ? line.count : undefined,
        piecesPerCarton:
          line.mode === 'carton' ? line.piecesPerCarton : line.mode === 'barrel' ? 1 : undefined,
        barrelLitres: line.mode === 'barrel' ? line.barrelLitres : undefined,
        unitPrice,
        totalPrice: unitPrice * cleanQty,
        who: currentUser?.name || 'Utilisateur',
        party: partyLabel,
        location: payload.location,
        timestamp,
        note: payload.note.trim() || `${bonRef ? `Bon #${bonRef} · ` : ''}${qtyText}`,
        motif: payload.motif,
        invoiceRef: bonRef,
        appliedShopDelta: shopDelta,
        appliedWarehouseDelta: warehouseDelta,
      });
    });

    if (newMovements.length === 0) return;

    setState((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const matchingLines = linesToApply.filter((l) => l.productId === p.id);
        if (matchingLines.length === 0) return p;

        let nextProd: Product = p;
        let addShop = 0;
        let addWh = 0;

        matchingLines.forEach((l) => {
          if (payload.location === 'Magasin') addShop += l.qty;
          else addWh += l.qty;
          nextProd = applyVariantStockDelta(nextProd, l.size, l.qty, {
            purchasePrice: l.unitPrice,
            piecesPerCarton: l.ppc,
            updatePriceIfOwner: isOwner,
          });
        });

        return {
          ...nextProd,
          stockShop: Math.max(0, (nextProd.stockShop || 0) + addShop),
          stockWarehouse: Math.max(0, (nextProd.stockWarehouse || 0) + addWh),
        };
      });

      return {
        ...prev,
        products: updatedProducts,
        stockMovements: [...newMovements, ...prev.stockMovements],
      };
    });

    addSecurityLog(
      'Entrée Stock',
      `${newMovements.length} ligne(s), ${totalUnitsAdded} unité(s) — ${payload.location} — ${partyLabel}${bonRef ? ` (${bonRef})` : ''}`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast('Entrée enregistrée avec succès', 'success');
    setWizardSelection(null);
  };

  const handleCommitWizardExit = (payload: StockEntryCommitPayload) => {
    if (payload.lines.length === 0) return;

    const timePart = nowTimestamp().slice(11, 19);
    const timestamp = `${payload.date || todayDate()} ${timePart}`;
    const destinationLabel = payload.destination || 'Vente Client';
    const partyLabel =
      destinationLabel === 'Vente Client' && payload.clientName?.trim()
        ? `${destinationLabel} — ${payload.clientName.trim()}`
        : destinationLabel;
    const bonRef = payload.invoiceRef.trim() || undefined;
    const baseId = Date.now();

    const newMovements: StockMovement[] = [];
    const linesToApply: Array<{
      productId: string;
      size: string;
      qty: number;
      shopDelta: number;
      warehouseDelta: number;
    }> = [];

    const remainingByProduct = new Map<string, { shop: number; wh: number }>();
    let totalUnitsRemoved = 0;

    payload.lines.forEach((line, idx) => {
      const prod = state.products.find((p) => p.id === line.productId);
      if (!prod) return;
      const cleanQty = Math.max(0, Math.floor(line.totalUnits));
      if (cleanQty <= 0) return;

      if (!remainingByProduct.has(prod.id)) {
        remainingByProduct.set(prod.id, {
          shop: Math.max(0, prod.stockShop || 0),
          wh: Math.max(0, prod.stockWarehouse || 0),
        });
      }
      const pool = remainingByProduct.get(prod.id)!;

      let shopDelta = 0;
      let warehouseDelta = 0;
      if (payload.location === 'Magasin') {
        const takeShop = Math.min(pool.shop, cleanQty);
        const overflow = cleanQty - takeShop;
        const takeWh = Math.min(pool.wh, overflow);
        pool.shop -= takeShop;
        pool.wh -= takeWh;
        shopDelta = -takeShop;
        warehouseDelta = -takeWh;
      } else {
        const takeWh = Math.min(pool.wh, cleanQty);
        const overflow = cleanQty - takeWh;
        const takeShop = Math.min(pool.shop, overflow);
        pool.wh -= takeWh;
        pool.shop -= takeShop;
        warehouseDelta = -takeWh;
        shopDelta = -takeShop;
      }

      const unitPrice = Math.max(
        0,
        Number(findVariantBySize(prod, line.size)?.price || prod.salePrice) || 0
      );

      totalUnitsRemoved += cleanQty;
      linesToApply.push({
        productId: prod.id,
        size: line.size,
        qty: cleanQty,
        shopDelta,
        warehouseDelta,
      });

      const qtyText = formatStagedLineQty(line);

      newMovements.push({
        id: `sm-${baseId}-${idx}`,
        type: 'OUT',
        productId: prod.id,
        productName: `${prod.name} (${line.size})`,
        size: line.size,
        qty: cleanQty,
        entryMode: line.mode,
        cartons: line.mode === 'carton' ? line.count : undefined,
        piecesPerCarton:
          line.mode === 'carton' ? line.piecesPerCarton : line.mode === 'barrel' ? 1 : undefined,
        barrelLitres: line.mode === 'barrel' ? line.barrelLitres : undefined,
        unitPrice,
        totalPrice: unitPrice * cleanQty,
        who: currentUser?.name || 'Utilisateur',
        party: partyLabel,
        location: payload.location,
        timestamp,
        note: payload.note.trim() || `${bonRef ? `Bon #${bonRef} · ` : ''}${qtyText}`,
        motif: payload.motif,
        destinationType: destinationLabel,
        invoiceRef: bonRef,
        appliedShopDelta: shopDelta,
        appliedWarehouseDelta: warehouseDelta,
      });
    });

    if (newMovements.length === 0) return;

    setState((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const matchingLines = linesToApply.filter((l) => l.productId === p.id);
        if (matchingLines.length === 0) return p;

        let nextProd: Product = p;
        let shopDeltaSum = 0;
        let whDeltaSum = 0;

        matchingLines.forEach((l) => {
          shopDeltaSum += l.shopDelta;
          whDeltaSum += l.warehouseDelta;
          nextProd = applyVariantStockDelta(nextProd, l.size, -l.qty);
        });

        return {
          ...nextProd,
          stockShop: Math.max(0, (nextProd.stockShop || 0) + shopDeltaSum),
          stockWarehouse: Math.max(0, (nextProd.stockWarehouse || 0) + whDeltaSum),
        };
      });

      return {
        ...prev,
        products: updatedProducts,
        stockMovements: [...newMovements, ...prev.stockMovements],
      };
    });

    addSecurityLog(
      'Sortie Stock',
      `${newMovements.length} ligne(s), ${totalUnitsRemoved} unité(s) — ${payload.location} — ${partyLabel}${bonRef ? ` (${bonRef})` : ''}${payload.allowInsufficientOverride ? ' [Confirmation spéciale : stock insuffisant autorisé]' : ''}`
    );
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast('Sortie enregistrée avec succès', 'success');
    setWizardSelection(null);
  };

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim()) {
      showToast('Veuillez saisir le nom du fournisseur', 'error');
      return;
    }
    const newSupplier: Supplier = {
      id: `sup-${Date.now()}`,
      name: newSupName.trim(),
      phone: newSupPhone.trim() || '—',
      city: newSupCity.trim() || 'Marrakech',
      products: [],
      amountWeOwe: 0,
      lastOrderDate: todayDate(),
      rating: 4,
    };
    setState((prev) => ({
      ...prev,
      suppliers: [newSupplier, ...prev.suppliers],
    }));
    setLatestSupplierName(newSupplier.name);
    setNewSupName('');
    setNewSupPhone('');
    setNewSupCity('Marrakech');
    setAddSupplierOpen(false);
    showToast('Fournisseur ajouté', 'success');
  };

  const handleConfirmCancelMovement = () => {
    if (!cancelTarget || cancelTarget.cancelled) {
      setCancelTarget(null);
      return;
    }

    const m = cancelTarget;
    let revertShop = 0;
    let revertWh = 0;

    if (typeof m.appliedShopDelta === 'number' || typeof m.appliedWarehouseDelta === 'number') {
      revertShop = -(m.appliedShopDelta || 0);
      revertWh = -(m.appliedWarehouseDelta || 0);
    } else {
      const sign = m.type === 'IN' || m.type === 'RETURN' ? -1 : 1;
      if (m.location === 'Magasin') {
        revertShop = sign * m.qty;
      } else {
        revertWh = sign * m.qty;
      }
    }

    const targetSz = extractSizeFromMovement(m);
    const variantDelta = m.type === 'IN' || m.type === 'RETURN' ? -m.qty : m.qty;

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.id !== m.productId) return p;
        const nextProd =
          targetSz && targetSz !== '—' && Array.isArray(p.variants) && p.variants.length > 0
            ? applyVariantStockDelta(p, targetSz, variantDelta)
            : p;
        return {
          ...nextProd,
          stockShop: Math.max(0, (nextProd.stockShop || 0) + revertShop),
          stockWarehouse: Math.max(0, (nextProd.stockWarehouse || 0) + revertWh),
        };
      }),
      stockMovements: prev.stockMovements.map((item) =>
        item.id === m.id ? { ...item, cancelled: true } : item
      ),
    }));

    addSecurityLog('Annulation Mouvement Stock', `${m.type} ${m.qty}× ${m.productName} (${m.location})`);
    triggerBackup('Cloud Auto', 'Vente / Stock');
    showToast('Mouvement annulé et stock mis à jour', 'success');
    setCancelTarget(null);
  };

  const handleExportExcel = () => {
    const rows = filteredMovements.map((m) => ({
      Date: m.timestamp,
      Produit: stripSizeFromName(m.productName),
      Taille: extractSizeFromMovement(m),
      Type: m.cancelled ? `${m.type} (Annulé)` : m.type,
      Quantite_Unites: m.type === 'IN' || m.type === 'RETURN' ? m.qty : -m.qty,
      Mode: m.entryMode === 'barrel' ? 'Baril' : m.entryMode === 'carton' ? 'Carton' : 'Pièce',
      Detail_Quantite: formatMovementQtyDisplay(m),
      Cartons: m.entryMode === 'carton' ? m.cartons || '—' : m.cartons || '—',
      Pieces_Par_Carton: m.entryMode === 'carton' ? m.piecesPerCarton || '—' : '—',
      Lieu: m.location,
      Fournisseur_Destination: m.party,
      Bon_Facture: m.invoiceRef || '—',
      Par: m.who,
      Motif: m.motif || '—',
      Prix_Unitaire_MAD: m.unitPrice,
      Total_MAD: m.totalPrice,
      Note: m.note || '—',
    }));
    exportReportExcel(rows, 'Mouvements_Stock');
  };

  const getTypeBadgeClass = (type: StockMovement['type'], cancelled?: boolean) => {
    if (cancelled) return 'bg-slate-100 text-slate-500 border-slate-200 line-through';
    switch (type) {
      case 'IN':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'OUT':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'RETURN':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'DAMAGED':
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  const getStockColorClass = (total: number) => {
    if (total === 0) return 'text-red-600';
    if (total < lowThreshold) return 'text-[#FF7A00]';
    return 'text-emerald-600';
  };

  return (
    <div className="space-y-6">
      {/* ---------------- TOP HEADER ---------------- */}
      <div className="space-y-4 no-print">
        <div>
          <h1 className="text-[28px] font-bold text-[#0F2A4A] dark:text-white leading-tight">
            Stock &amp; Mouvements
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-300 mt-0.5">
            Gestion des entrées et sorties de stock.
          </p>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isOwner ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3 sm:gap-4`}>
          <button
            type="button"
            onClick={() => setDetailModalMode('products')}
            className="text-start bg-white dark:bg-[#163063] rounded-[16px] border border-[#E8ECF1] dark:border-white/10 hover:border-[#0F2A4A]/40 hover:shadow-[0_10px_26px_-10px_rgba(15,42,74,0.22)] shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0 transition cursor-pointer group"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                Produits Total
              </div>
              <div className="text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1">
                {stats.totalProducts}
              </div>
              <div className="text-[11px] font-semibold text-[#0F2A4A]/70 dark:text-slate-300 mt-1 flex items-center gap-1 flex-wrap group-hover:text-[#FF7A00] transition">
                <span>{stats.totalVariants} variante{stats.totalVariants > 1 ? 's' : ''}</span>
                <span>· Voir détail →</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-[#0F2A4A]/[0.07] dark:bg-white/10 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5 text-[#0F2A4A] dark:text-white" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDetailModalMode('stock')}
            className="text-start bg-white dark:bg-[#163063] rounded-[16px] border border-[#FF7A00]/25 hover:border-[#FF7A00] hover:shadow-[0_10px_26px_-10px_rgba(255,122,0,0.28)] shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0 transition cursor-pointer group"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                Stock Total (unités)
              </div>
              <div className="text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1">
                {stats.totalUnits.toLocaleString('fr-FR')}
              </div>
              <div className="text-[11px] font-bold text-[#FF7A00] mt-1 tabular-nums break-words">
                {stats.compactSizeSummary}
              </div>
              <div className="text-[10px] font-semibold text-[#64748B] dark:text-slate-300 mt-0.5 group-hover:text-[#0F2A4A] dark:group-hover:text-white transition">
                Cliquer pour voir le détail →
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-[#FF7A00]/12 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#FF7A00]" />
            </div>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => setDetailModalMode('value')}
              className="text-start bg-white dark:bg-[#163063] rounded-[16px] border border-[#E8ECF1] dark:border-white/10 hover:border-emerald-400 hover:shadow-[0_10px_26px_-10px_rgba(5,150,105,0.24)] shadow-[0_6px_22px_-10px_rgba(15,42,74,0.12)] p-4 flex items-center justify-between gap-3 min-w-0 transition cursor-pointer group"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[#64748B] dark:text-slate-300">
                  Valeur Stock (MAD)
                </div>
                <div className="text-xl sm:text-2xl font-bold text-[#0F2A4A] dark:text-white tabular-nums mt-1 break-words">
                  {formatMAD(stats.totalValue)}
                </div>
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-1 group-hover:underline">
                  Détail par produit →
                </div>
              </div>
              <div className="w-11 h-11 rounded-[12px] bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
              </div>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDetailModalMode('alerts')}
            className="text-start bg-white dark:bg-[#163063] rounded-[16px] border border-red-100 dark:border-red-400/20 hover:border-red-400 hover:shadow-[0_10px_26px_-10px_rgba(220,38,38,0.24)] shadow-[0_6px_22px_-10px_rgba(220,38,38,0.14)] p-4 flex items-center justify-between gap-3 min-w-0 transition cursor-pointer group"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-red-600 dark:text-red-300">
                Alertes Stock Faible
              </div>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums mt-1">
                {stats.lowStockCount}
              </div>
              <div className="text-[11px] font-semibold text-red-600/85 dark:text-red-300 mt-1 group-hover:underline">
                {stats.outOfStockCount} rupture · Voir alertes →
              </div>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-red-50 dark:bg-red-500/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
          </button>
        </div>
      </div>

      {/* ---------------- MAIN 2-COLUMN LAYOUT ---------------- */}
      <div className={`grid grid-cols-1 ${canCreateStock ? 'lg:grid-cols-[minmax(400px,5fr)_minmax(0,6fr)]' : ''} gap-4 sm:gap-6 items-start no-print min-w-0`}>
        {/* ========== LEFT: FORM ENTRÉE / SORTIE (40%) ========== */}
        {canCreateStock && (
        <div
          ref={formRef}
          className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-4 sm:p-6 min-w-0"
        >
          {/* Toggle Entrée / Sortie */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[12px] mb-5">
            <button
              type="button"
              onClick={() => switchMoveType('IN')}
              className={`py-3 px-3 rounded-[10px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                moveType === 'IN'
                  ? 'bg-[#FF7A00] text-white shadow-[0_6px_16px_rgba(255,122,0,0.32)]'
                  : 'text-[#0F2A4A] dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" /> Entrée IN
            </button>
            <button
              type="button"
              onClick={() => switchMoveType('OUT')}
              className={`py-3 px-3 rounded-[10px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                moveType === 'OUT'
                  ? 'bg-[#0F2A4A] text-white shadow-[0_6px_16px_rgba(15,42,74,0.3)]'
                  : 'text-[#0F2A4A] dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" /> Sortie OUT
            </button>
          </div>

          {moveType === 'IN' ? (
            <StockEntryWizard
              key="wizard-in"
              direction="IN"
              products={state.products}
              suppliers={state.suppliers}
              isOwner={showCostPrice}
              defaultDate={todayDate()}
              externalSelection={wizardSelection}
              latestSupplierName={latestSupplierName}
              onOpenNewSupplier={() => setAddSupplierOpen(true)}
              onCommitAll={handleCommitWizardEntry}
              showToast={showToast}
            />
          ) : (
            <StockEntryWizard
              key="wizard-out"
              direction="OUT"
              products={state.products}
              suppliers={state.suppliers}
              clients={state.clients}
              isOwner={showCostPrice}
              defaultDate={todayDate()}
              externalSelection={wizardSelection}
              onCommitAll={handleCommitWizardExit}
              showToast={showToast}
            />
          )}
        </div>
        )}

        {/* ========== RIGHT: INVENTAIRE + HISTORIQUE (60%) ========== */}
        <div className="space-y-6 min-w-0">
          {/* ---- INVENTAIRE ---- */}
          <div className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">Inventaire</h2>
                <p className="text-xs text-[#64748B]">
                  Cliquez sur un produit pour remplir le formulaire.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0F2A4A] bg-[#F2F4F7] dark:bg-white/10 dark:text-white px-3 py-1 rounded-full">
                {filteredInventory.length} produit(s)
              </span>
            </div>

            {/* Search + Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Rechercher par nom, code, taille..."
                  className="mx-input w-full pl-9 pr-3 py-2 text-sm rounded-[12px]"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { key: 'ALL', label: 'Tous' },
                    { key: 'LOW', label: 'Stock Faible' },
                    { key: 'OUT', label: 'Rupture' },
                    { key: 'LOCATION', label: 'Par Lieu' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setInvFilter(f.key)}
                    className={`px-3 py-2 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer ${
                      invFilter === f.key
                        ? 'bg-[#0F2A4A] text-white'
                        : 'bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E5E9F0] dark:bg-white/10 dark:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {invFilter === 'LOCATION' && (
                  <select
                    value={invLocation}
                    onChange={(e) => setInvLocation(e.target.value as 'Dépôt' | 'Magasin')}
                    className="mx-input px-2.5 py-1.5 text-xs font-semibold rounded-[10px]"
                  >
                    <option value="Dépôt">Dépôt</option>
                    <option value="Magasin">Magasin</option>
                  </select>
                )}
              </div>
            </div>

            {/* Product List */}
            <div className="max-h-[440px] overflow-y-auto divide-y divide-[#EEF1F5] dark:divide-white/10 pr-1">
              {filteredInventory.length === 0 ? (
                <div className="py-12 text-center text-sm font-semibold text-[#64748B]">
                  {state.products.length === 0
                    ? 'Aucun produit - Ajoute ton premier produit'
                    : 'Aucun produit trouvé'}
                </div>
              ) : (
                filteredInventory.map((p) => {
                  const total = getProductTotalStock(p);
                  const variantRows = getVariantRowsForProduct(p);
                  const isSelected = wizardSelection?.productId === p.id;
                  const isHighlighted = p.id === highlightedProductId;
                  return (
                    <div
                      key={p.id}
                      ref={(el) => {
                        invItemRefs.current[p.id] = el;
                      }}
                      onClick={() => {
                        setHighlightedProductId(null);
                        selectProduct(p, undefined, true);
                      }}
                      className={`py-3.5 px-2.5 sm:-mx-2 rounded-[14px] space-y-2.5 cursor-pointer transition-all ${
                        isHighlighted
                          ? 'ring-2 ring-[#FF7A00] bg-[#FF7A00]/12 shadow-[0_6px_18px_-8px_rgba(255,122,0,0.45)]'
                          : isSelected
                            ? 'bg-[#FF7A00]/[0.06]'
                            : 'hover:bg-[#F2F4F7]/80 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3">
                        <ProductImage
                          src={p.image}
                          alt={p.name}
                          className="w-10 h-10 rounded-[10px] object-contain bg-[#F2F4F7] p-1 shrink-0 border border-[#E8ECF1]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-[#0F2A4A] dark:text-white truncate">
                            {p.name}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap mt-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F2A4A]/[0.06] dark:bg-white/10 text-[#0F2A4A] dark:text-slate-200 text-[10px] font-semibold">
                              <MapPin className="w-2.5 h-2.5 shrink-0" />
                              {invFilter === 'LOCATION'
                                ? `${invLocation}: ${invLocation === 'Magasin' ? p.stockShop : p.stockWarehouse}`
                                : `Dépôt ${p.stockWarehouse} · Magasin ${p.stockShop}`}
                            </span>
                            <span className={`text-xs font-bold tabular-nums ${getStockColorClass(total)}`}>
                              Total: {total}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectProduct(p, 'IN', true);
                            }}
                            className="px-2.5 py-1.5 rounded-[9px] bg-[#FF7A00]/10 hover:bg-[#FF7A00] text-[#FF7A00] hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            + Entrée
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectProduct(p, 'OUT', true);
                            }}
                            className="px-2.5 py-1.5 rounded-[9px] bg-[#0F2A4A]/[0.08] hover:bg-[#0F2A4A] text-[#0F2A4A] dark:text-white hover:text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            - Sortie
                          </button>
                        </div>
                      </div>

                      {/* Per-variant stock breakdown */}
                      <div className="flex flex-wrap gap-1.5 ps-0 sm:ps-[52px]">
                        {variantRows.map((vr) => {
                          const vColor =
                            vr.stock === 0
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : vr.stock < lowThreshold
                                ? 'bg-orange-50 border-orange-200 text-[#C2410C]'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700';
                          return (
                            <button
                              key={`${p.id}-${vr.size}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setHighlightedProductId(null);
                                selectProduct(p, undefined, true, vr.size);
                              }}
                              title={`Ajouter ${p.name} (${vr.size}) au formulaire`}
                              className={`px-2.5 py-1 rounded-[9px] border text-[11px] font-semibold tabular-nums hover:brightness-95 transition cursor-pointer ${vColor}`}
                            >
                              <strong className="font-bold">{vr.size}:</strong>{' '}
                              {formatUnitsAndCartons(vr.size, vr.stock, vr.piecesPerCarton)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ---- HISTORIQUE MOUVEMENTS (Owner only) ---- */}
          {isOwner && (
            <div className="bg-white dark:bg-[#163063] rounded-[20px] border border-[#E8ECF1] dark:border-white/10 shadow-[0_10px_30px_-12px_rgba(15,42,74,0.12)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-bold text-[#0F2A4A] dark:text-white">
                    Historique Mouvements
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    {filteredMovements.length} mouvement(s) enregistré(s)
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#D5DCE6] dark:border-white/20 bg-white dark:bg-white/10 text-[#0F2A4A] dark:text-white text-xs font-bold hover:bg-[#F2F4F7] transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Exporter Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[#0F2A4A] text-white text-xs font-bold hover:bg-[#163B66] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                </div>
              </div>

              {/* Filters: Date, Type, Produit */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={histDate}
                    onChange={(e) => setHistDate(e.target.value)}
                    className="mx-input w-full pl-8 pr-2 py-2 text-xs rounded-[10px]"
                  />
                </div>
                <select
                  value={histType}
                  onChange={(e) => setHistType(e.target.value as typeof histType)}
                  className="mx-input px-3 py-2 text-xs rounded-[10px]"
                >
                  <option value="ALL">Type: Tous</option>
                  <option value="IN">IN — Entrée</option>
                  <option value="OUT">OUT — Sortie</option>
                  <option value="RETURN">Retour</option>
                  <option value="DAMAGED">Casse / Abîmé</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <select
                    value={histProduct}
                    onChange={(e) => setHistProduct(e.target.value)}
                    className="mx-input flex-1 min-w-0 px-3 py-2 text-xs rounded-[10px]"
                  >
                    <option value="ALL">Produit: Tous</option>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {(histDate || histType !== 'ALL' || histProduct !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistDate('');
                        setHistType('ALL');
                        setHistProduct('ALL');
                      }}
                      className="p-2 rounded-[10px] bg-[#F2F4F7] text-[#0F2A4A] hover:bg-[#E5E9F0] cursor-pointer shrink-0"
                      title="Réinitialiser les filtres"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-2.5">
                {paginatedMovements.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#64748B]">
                    Aucun mouvement trouvé
                  </div>
                ) : (
                  paginatedMovements.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-2xl border border-[#E2EAF4] dark:border-white/10 bg-[#F8FAFD] dark:bg-white/5 p-3.5 space-y-2 text-xs ${
                        m.cancelled ? 'opacity-60' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`font-bold text-[#0F2A4A] dark:text-white break-words ${m.cancelled ? 'line-through' : ''}`}>
                            {stripSizeFromName(m.productName)}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums">
                            {m.timestamp.slice(0, 10)} {m.timestamp.slice(11, 16)} · {extractSizeFromMovement(m)}
                          </div>
                        </div>
                        <div className="text-end shrink-0 flex flex-col items-end gap-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${getTypeBadgeClass(
                              m.type,
                              m.cancelled
                            )}`}
                          >
                            {m.cancelled ? 'Annulé' : m.type}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              m.cancelled
                                ? 'text-slate-400 line-through'
                                : m.type === 'IN' || m.type === 'RETURN'
                                  ? 'text-emerald-600'
                                  : 'text-red-600'
                            }`}
                          >
                            {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                            {m.entryMode === 'barrel'
                              ? ` baril${m.qty > 1 ? 's' : ''}`
                              : m.cartons && m.piecesPerCarton && m.piecesPerCarton > 1
                                ? ` (${m.cartons} ctn)`
                                : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2EAF4] dark:border-white/10 text-[11px] text-[#475569] dark:text-slate-300">
                        <div className="min-w-0 break-words">
                          {m.location} · {m.party} · {m.who}
                          {m.motif ? ` · ${m.motif}` : ''}
                        </div>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setViewMovement(m)}
                            className="p-1.5 rounded-lg text-[#0F2A4A] dark:text-white hover:bg-[#0F2A4A]/10 cursor-pointer"
                            title="Voir détails"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!m.cancelled && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(m)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Annuler mouvement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[920px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-white/10 text-[#64748B] bg-[#F2F4F7]/70 dark:bg-white/5">
                      <th className="py-2.5 px-2.5 text-start font-bold rounded-s-lg">Date</th>
                      <th className="py-2.5 px-2 text-start font-bold">Produit</th>
                      <th className="py-2.5 px-2 text-start font-bold">Taille</th>
                      <th className="py-2.5 px-2 text-center font-bold">Type</th>
                      <th className="py-2.5 px-2 text-end font-bold">Quantité</th>
                      <th className="py-2.5 px-2 text-start font-bold">Lieu</th>
                      <th className="py-2.5 px-2 text-start font-bold">Fournisseur / Dest.</th>
                      <th className="py-2.5 px-2 text-start font-bold">Par</th>
                      <th className="py-2.5 px-2 text-start font-bold">Motif</th>
                      <th className="py-2.5 px-2 text-start font-bold">Note</th>
                      <th className="py-2.5 px-2.5 text-end font-bold rounded-e-lg">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1F5] dark:divide-white/10">
                    {paginatedMovements.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-[#64748B]">
                          Aucun mouvement trouvé
                        </td>
                      </tr>
                    ) : (
                      paginatedMovements.map((m) => (
                        <tr
                          key={m.id}
                          className={`hover:bg-[#F2F4F7]/50 dark:hover:bg-white/5 transition-colors ${
                            m.cancelled ? 'opacity-60' : ''
                          }`}
                        >
                          <td className="py-2.5 px-2.5 whitespace-nowrap tabular-nums text-[#475569] dark:text-slate-300">
                            <div>{m.timestamp.slice(0, 10)}</div>
                            <div className="text-[10px] text-[#94A3B8]">{m.timestamp.slice(11, 16)}</div>
                          </td>
                          <td className={`py-2.5 px-2 font-semibold text-[#0F2A4A] dark:text-white max-w-[160px] truncate ${m.cancelled ? 'line-through' : ''}`}>
                            {stripSizeFromName(m.productName)}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#64748B]">
                            {extractSizeFromMovement(m)}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-bold ${getTypeBadgeClass(
                                m.type,
                                m.cancelled
                              )}`}
                            >
                              {m.cancelled ? 'Annulé' : m.type}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-2 text-end font-bold tabular-nums whitespace-nowrap ${
                              m.cancelled
                                ? 'text-slate-400 line-through'
                                : m.type === 'IN' || m.type === 'RETURN'
                                  ? 'text-emerald-600'
                                  : 'text-red-600'
                            }`}
                          >
                            {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                            {m.entryMode === 'barrel' && (
                              <div className="text-[10px] font-medium text-[#64748B]">
                                {m.qty} baril{m.qty > 1 ? 's' : ''} ({m.qty * (m.barrelLitres || 200)}L)
                              </div>
                            )}
                            {m.entryMode !== 'barrel' && m.cartons && m.piecesPerCarton && m.piecesPerCarton > 1 && (
                              <div className="text-[10px] font-medium text-[#64748B]">
                                {m.cartons} ctn × {m.piecesPerCarton}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#475569] dark:text-slate-300">
                            {m.location}
                          </td>
                          <td className="py-2.5 px-2 max-w-[150px] truncate text-[#475569] dark:text-slate-300">
                            {m.party}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#475569] dark:text-slate-300">
                            {m.who}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap text-[#64748B]">
                            {m.motif || '—'}
                          </td>
                          <td className="py-2.5 px-2 max-w-[140px] truncate text-[#64748B]" title={m.note}>
                            {m.note || '—'}
                          </td>
                          <td className="py-2.5 px-2.5 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setViewMovement(m)}
                                className="p-1.5 rounded-lg text-[#0F2A4A] dark:text-white hover:bg-[#0F2A4A]/10 cursor-pointer"
                                title="Voir détails"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {!m.cancelled && (
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(m)}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Annuler mouvement"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-[#EEF1F5] dark:border-white/10">
                  <span className="text-xs text-[#64748B]">
                    Page <strong className="text-[#0F2A4A] dark:text-white">{currentPage}</strong> sur {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D5DCE6] dark:border-white/20 text-xs font-semibold text-[#0F2A4A] dark:text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Précédent
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setHistPage((p) => Math.min(totalPages, p + 1))}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D5DCE6] dark:border-white/20 text-xs font-semibold text-[#0F2A4A] dark:text-white disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                    >
                      Suivant <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ---------------- MODAL: NOUVEAU FOURNISSEUR ---------------- */}
      {addSupplierOpen && (
        <ModalPortal
          onClose={requestCloseSupplierModal}
          ariaLabel="Nouveau Fournisseur"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleAddSupplier}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1] max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-[#FF7A00]/10 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4 text-[#FF7A00]" />
                </div>
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white truncate">
                  Nouveau Fournisseur
                </h3>
              </div>
              <ModalCloseButton onClick={requestCloseSupplierModal} />
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                  Nom du fournisseur *
                </label>
                <input
                  value={newSupName}
                  onChange={(e) => setNewSupName(e.target.value)}
                  placeholder="Ex: Atlas Lubrifiants SARL"
                  className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                    Téléphone
                  </label>
                  <input
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    placeholder="05 24 ..."
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2A4A] dark:text-white mb-1">
                    Ville
                  </label>
                  <input
                    value={newSupCity}
                    onChange={(e) => setNewSupCity(e.target.value)}
                    placeholder="Marrakech"
                    className="mx-input w-full px-3 py-2.5 text-sm rounded-[12px]"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={requestCloseSupplierModal}
                className="flex-1 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-[12px] bg-[#FF7A00] text-white text-xs font-bold hover:bg-[#E86E00] cursor-pointer"
              >
                Ajouter
              </button>
            </div>
          </form>
        </ModalPortal>
      )}
      <DiscardConfirmDialog
        open={confirmDiscardSupplier}
        onCancel={() => setConfirmDiscardSupplier(false)}
        onConfirm={() => {
          setConfirmDiscardSupplier(false);
          setNewSupName('');
          setNewSupPhone('');
          setNewSupCity('Marrakech');
          setAddSupplierOpen(false);
        }}
      />


      {/* ---------------- MODAL: CONFIRM ANNULER MOUVEMENT ---------------- */}
      {cancelTarget && (
        <ModalPortal
          onClose={() => setCancelTarget(null)}
          role="alertdialog"
          ariaLabel="Annuler ce mouvement ?"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md p-6 space-y-4 border border-[#E8ECF1] max-h-[calc(100dvh-24px)] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[12px] bg-red-100 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5 text-red-600" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white leading-snug">
                    Annuler ce mouvement ?
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Le stock sera automatiquement rétabli.
                  </p>
                </div>
              </div>
              <ModalCloseButton onClick={() => setCancelTarget(null)} />
            </div>
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[12px] p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white">{cancelTarget.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Type &amp; Qté</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums">
                  {cancelTarget.type} ({cancelTarget.qty} u.)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Lieu</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{cancelTarget.location}</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="flex-1 py-2.5 rounded-[12px] border border-[#D5DCE6] text-xs font-bold text-[#0F2A4A] dark:text-white cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelMovement}
                className="flex-1 py-2.5 rounded-[12px] bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
              >
                Annuler mouvement
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ---------------- MODAL: VOIR DÉTAILS MOUVEMENT ---------------- */}
      {viewMovement && (
        <ModalPortal
          onClose={() => setViewMovement(null)}
          ariaLabel="Détail du mouvement"
          overlayClassName="bg-[#0F2A4A]/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#163063] rounded-[20px] shadow-2xl w-full max-w-md max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden border border-[#E8ECF1]"
          >
            <div className="sticky top-0 z-10 shrink-0 px-5 sm:px-6 py-4 bg-white dark:bg-[#163063] border-b border-[#E8ECF1] dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-[#0F2A4A] dark:text-white shrink-0" />
                <h3 className="text-base font-bold text-[#0F2A4A] dark:text-white truncate">
                  Détail du mouvement
                </h3>
              </div>
              <ModalCloseButton onClick={() => setViewMovement(null)} />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="bg-[#F2F4F7] dark:bg-[#0F2349] rounded-[14px] p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-[#64748B]">Type</span>
                <span className={`px-2.5 py-0.5 rounded-full border font-bold text-[10px] ${getTypeBadgeClass(viewMovement.type, viewMovement.cancelled)}`}>
                  {viewMovement.cancelled ? 'Annulé' : viewMovement.type}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Date</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{viewMovement.timestamp}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Produit</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white text-end">{stripSizeFromName(viewMovement.productName)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Taille</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{extractSizeFromMovement(viewMovement)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Quantité</span>
                <span className="font-bold text-[#0F2A4A] dark:text-white tabular-nums text-end">
                  {formatMovementQtyDisplay(viewMovement)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Lieu</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.location}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Fournisseur / Dest.</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white text-end">{viewMovement.party}</span>
              </div>
              {viewMovement.invoiceRef && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">N° Bon / Facture</span>
                  <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.invoiceRef}</span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Motif</span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.motif || '—'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] inline-flex items-center gap-1">
                  <UserIcon className="w-3 h-3" /> Par
                </span>
                <span className="font-semibold text-[#0F2A4A] dark:text-white">{viewMovement.who}</span>
              </div>
              {isOwner && (
                <>
                  <div className="flex justify-between gap-3 pt-2 border-t border-[#DCE3EC] dark:border-white/10">
                    <span className="text-[#64748B]">Prix Unitaire</span>
                    <span className="font-semibold text-[#0F2A4A] dark:text-white tabular-nums">{formatMAD(viewMovement.unitPrice)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#64748B]">Total</span>
                    <span className="font-bold text-[#FF7A00] tabular-nums">{formatMAD(viewMovement.totalPrice)}</span>
                  </div>
                </>
              )}
              <div className="pt-2 border-t border-[#DCE3EC] dark:border-white/10">
                <span className="text-[#64748B] block mb-1">Note</span>
                <p className="text-[#0F2A4A] dark:text-white">{viewMovement.note || '—'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewMovement(null)}
              className="w-full py-2.5 rounded-[12px] bg-[#0F2A4A] text-white text-xs font-bold cursor-pointer"
            >
              Fermer
            </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ---------------- MODAL: PDF / PRINT PREVIEW ---------------- */}
      {pdfPreviewOpen && isOwner && (
        <ModalPortal
          onClose={() => setPdfPreviewOpen(false)}
          ariaLabel="Aperçu Export PDF — Historique Mouvements"
          overlayClassName="bg-[#0F2A4A]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:static print:inset-auto print:bg-white print:p-0 print:block"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] shadow-2xl w-full max-w-4xl max-h-[calc(100dvh-16px)] sm:max-h-[90vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:shadow-none print:rounded-none print:overflow-visible"
          >
            <div className="no-print sticky top-0 z-10 shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-white border-b border-[#E2E8F0]">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-[#0F2A4A] truncate">
                  Aperçu Export PDF — Historique Mouvements
                </h3>
                <p className="text-xs text-[#64748B] truncate">
                  {state.settings.name || 'STE BELHAJ SUD'} · {filteredMovements.length} ligne(s)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#FF7A00] text-white text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimer / Enregistrer PDF
                </button>
                <ModalCloseButton onClick={() => setPdfPreviewOpen(false)} />
              </div>
            </div>
            <div className="p-6 overflow-y-auto print-only-sheet">
              <div className="mb-4 pb-3 border-b border-[#0F2A4A]/15 flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-[#0F2A4A]">
                    {state.settings.name || 'STE BELHAJ SUD'}
                  </div>
                  <div className="text-xs text-[#64748B]">Rapport Historique Stock &amp; Mouvements</div>
                </div>
                <div className="text-xs text-[#64748B] tabular-nums">{todayDate()}</div>
              </div>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b-2 border-[#0F2A4A] text-[#0F2A4A]">
                    <th className="py-2 text-start">Date</th>
                    <th className="py-2 text-start">Produit</th>
                    <th className="py-2 text-start">Taille</th>
                    <th className="py-2 text-center">Type</th>
                    <th className="py-2 text-end">Qté</th>
                    <th className="py-2 text-start">Lieu</th>
                    <th className="py-2 text-start">Tiers</th>
                    <th className="py-2 text-start">Par</th>
                    <th className="py-2 text-start">Motif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-1.5 pe-2 whitespace-nowrap tabular-nums">{m.timestamp.slice(0, 16)}</td>
                      <td className="py-1.5 pe-2 font-semibold">{stripSizeFromName(m.productName)}</td>
                      <td className="py-1.5 pe-2">{extractSizeFromMovement(m)}</td>
                      <td className="py-1.5 pe-2 text-center font-bold">{m.cancelled ? 'Annulé' : m.type}</td>
                      <td className="py-1.5 pe-2 text-end tabular-nums font-bold">
                        {m.type === 'IN' || m.type === 'RETURN' ? `+${m.qty}` : `-${m.qty}`}
                      </td>
                      <td className="py-1.5 pe-2">{m.location}</td>
                      <td className="py-1.5 pe-2">{m.party}</td>
                      <td className="py-1.5 pe-2">{m.who}</td>
                      <td className="py-1.5">{m.motif || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ---------------- MODAL: DÉTAIL STOCK TOTAL / PRODUITS / VALEUR / ALERTES ---------------- */}
      <StockDetailModal
        open={detailModalMode !== null}
        initialMode={detailModalMode || 'stock'}
        products={state.products}
        lowThreshold={lowThreshold}
        isOwner={isOwner}
        onClose={() => setDetailModalMode(null)}
        onQuickStockAction={(product, size, type) => {
          selectProduct(product, type, true, size);
        }}
        onOpenProduct={(product) => {
          setFocusTarget({ page: 'products', id: product.id });
          setActivePage('products');
        }}
      />
    </div>
  );
};
