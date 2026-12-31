export type UserRole =
  | 'owner'
  | 'secretary'
  | 'commercial'
  | 'driver'
  | 'warehouse'
  | 'worker';

export type Language =
  | 'darija'
  | 'tzm'
  | 'fr'
  | 'ar'
  | 'en'
  | 'es'
  | 'de'
  | 'it'
  | 'pt'
  | 'nl'
  | 'tr'
  | 'ru'
  | 'zh'
  | 'hi';

export type PageId =
  | 'dashboard'
  | 'products'
  | 'stock'
  | 'sales'
  | 'orders'
  | 'clients'
  | 'attendance'
  | 'workers'
  | 'suppliers'
  | 'distributors'
  | 'documents'
  | 'caisse'
  | 'returns'
  | 'expenses'
  | 'debts'
  | 'delivery'
  | 'contracts'
  | 'offers'
  | 'targets'
  | 'reports'
  | 'price-review'
  | 'notifications'
  | 'notes'
  | 'backup'
  | 'printing'
  | 'security'
  | 'settings'
  | 'company'
  | 'advice'
  | 'growth-2027'
  | 'audit';

export interface PermissionMatrix {
  dashboard: boolean;
  products: boolean;
  stock: boolean;
  orders: boolean;
  clients: boolean;
  money: boolean;
  salary: boolean;
  settings: boolean;
}

export type TaskPermissionKey =
  | 'attendance'
  | 'stock_io'
  | 'sales_caisse'
  | 'clients'
  | 'orders'
  | 'products_view'
  | 'delivery'
  | 'documents'
  | 'salary'
  | 'delete_records'
  | 'edit_prices';

export type TaskPermissionsMap = Record<TaskPermissionKey, UserRole[]>;

export interface UserAccount {
  id: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  pin: string;
  phone: string;
  email?: string;
  password?: string;
  photo?: string;
  city: string;
  blocked: boolean;
  fingerprintEnabled: boolean;
  lastLogin: string;
  permissions: PermissionMatrix;
  workerId?: string;
  employeeCode?: string;
}

export interface EmployeeAccess {
  id: string;
  name: string;
  code: string; // EMP-001, EMP-002, 2222, 3333...
  email?: string;
  phone?: string;
  role: 'commercial' | 'secretary' | 'warehouse' | 'driver' | 'worker';
  createdAt: string;
  createdBy: string;
}

export interface OwnerAccess {
  name: string;
  email: string;
  pin: string;
  phone?: string;
  roleLabel?: string;
}

export type ProductStatus = 'Brouillon' | 'Caché' | 'Affiché' | 'Programmé';
export type ProductSize =
  | '1L'
  | '1.8L'
  | '4L'
  | '5L'
  | '20L'
  | '200L'
  | '500GM'
  | '1KGS'
  | '5KGS'
  | '15KGS'
  | '180KGS';

export interface ProductHistoryEntry {
  id: string;
  date: string;
  by: string;
  action: string;
  details: string;
}

export interface ProductGalleryImage {
  id: string;
  size: string;
  url: string;
  originalUrl?: string;
  isPrimary?: boolean;
}

export interface ProductVariant {
  id: string;
  size: string;
  price: number;
  purchasePrice?: number;
  stock: number;
  barcode: string;
  sku?: string;
  piecesPerCarton?: number;
  image?: string;
}

export type TechSheetVisibility = 'internal' | 'public' | 'hidden';

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  brand?: string;
  category: string;
  subCategory?: string;
  size: ProductSize;
  unit?: string;
  piecesPerCarton?: number;
  gradeType?: string;
  viscosityGrades?: string;
  availablePacks?: string;
  specs?: string;
  compatibility?: string[];
  variants?: ProductVariant[];
  images?: ProductGalleryImage[];
  techSheetUrl?: string;
  techSheetName?: string;
  techSheetMime?: string;
  techSheetSize?: number;
  techSheetVisibility?: TechSheetVisibility;
  purchasePrice: number;
  salePrice: number;
  tvaRate?: number;
  promoPrice?: number;
  promoStart?: string;
  promoEnd?: string;
  stockShop: number;
  stockWarehouse: number;
  stockDamaged: number;
  stockAlertThreshold?: number;
  stockMin?: number;
  location?: StockLocation;
  supplierName?: string;
  batchNumber?: string;
  expiryDate?: string;
  manufactureDate?: string;
  shelfLocation?: string;
  visibleInSales?: boolean;
  featured?: boolean;
  productStatus?: 'Actif' | 'Brouillon' | 'Archivé' | 'Rupture';
  isNew: boolean;
  status: ProductStatus;
  scheduledAt?: string;
  description: string;
  image: string;
  soldThisMonth: number;
  history: ProductHistoryEntry[];
}

export type StockLocation = 'Magasin' | 'Dépôt' | 'Site 1' | 'Site 2' | 'Camion' | 'Autre';

export interface StockMovement {
  id: string;
  type: 'IN' | 'OUT' | 'DAMAGED' | 'RETURN';
  productId: string;
  productName: string;
  size?: string;
  qty: number;
  entryMode?: 'piece' | 'carton' | 'barrel';
  cartons?: number;
  piecesPerCarton?: number;
  barrelLitres?: number;
  unitPrice: number;
  totalPrice: number;
  who: string;
  party: string; // Supplier or Client/Receiver
  location: StockLocation;
  timestamp: string; // YYYY-MM-DD HH:mm:ss
  note: string;
  motif?: string;
  invoiceRef?: string;
  destinationType?: string;
  cancelled?: boolean;
  appliedShopDelta?: number;
  appliedWarehouseDelta?: number;
}

export type PaymentMethod =
  | 'Cash'
  | 'Espèces'
  | 'Virement'
  | 'Chèque'
  | 'Traite'
  | 'Crédit'
  | 'CMI'
  | 'CashPlus'
  | 'Carte';

export interface SaleItem {
  productId: string;
  name: string;
  size: ProductSize;
  qty: number;
  unitSalePrice: number;
  unitPurchasePrice: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  date: string;
  clientId?: string;
  clientName: string;
  commercialId: string;
  commercialName: string;
  items: SaleItem[];
  subtotal: number;
  deliveryFee: number;
  tva: number;
  total: number;
  costTotal: number;
  profit: number;
  payment: PaymentMethod;
  paymentReference?: string;
  city: string;
}

export type OrderStatus = 'Nouveau' | 'Appelé' | 'Contacté' | 'Confirmé' | 'Vendu' | 'Livré' | 'Annulé';

export interface OrderMessage {
  id: string;
  sender: 'client' | 'team';
  author: string;
  text: string;
  time: string;
}

export interface OrderExtraInfo {
  label: string;
  val: string;
}

export interface Order {
  id: string;
  source: 'Site 1' | 'Téléphone' | 'WhatsApp';
  clientId?: string;
  clientName: string;
  phone: string;
  city: string;
  address: string;
  items: { productId: string; name: string; qty: number; unitPrice: number }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  assignedTo: string;
  messages: OrderMessage[];
  infos?: OrderExtraInfo[];
  paymentMethod?: string;
  paymentState?: 'Payé' | 'En attente';
  note?: string;
}

export type ClientType = 'Particulier' | 'Garage' | 'Distributeur' | 'Entreprise' | 'Atelier';
export type ClientPaymentPreference = 'Espèces' | 'Chèque' | 'Virement' | 'Crédit';

export interface ClientHistoryEntry {
  date: string;
  summary: string;
  amount: number;
  status?: string;
  kind?: 'vente' | 'commande' | 'paiement' | 'facture' | 'retour';
}

export interface Client {
  id: string;
  name: string;
  contactName?: string;
  phone: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  city: string;
  district?: string;
  address: string;
  distanceFromAgadirKm?: number;
  type: ClientType;
  photo?: string;
  ice?: string;
  rc?: string;
  patente?: string;
  ifNumber?: string;
  cnssNumber?: string;
  creditLimit: number;
  paymentDelayDays?: number;
  preferredPayment?: ClientPaymentPreference;
  discountPct?: number;
  debt: number;
  debtSince?: string;
  purchasesCount: number;
  totalSpent: number;
  loyaltyPoints: number;
  rating: number;
  notes: string;
  commercialId: string;
  lastPurchase: string;
  history: ClientHistoryEntry[];
}

export type WorkerType =
  | 'Ouvrier'
  | 'Employé'
  | 'Chauffeur'
  | 'Gardien'
  | 'Vendeur'
  | 'Gérant';

export type WorkerContractType = 'CDI' | 'CDD' | 'Stage' | 'Journalier';
export type WorkerStatus = 'Présent' | 'Absent' | 'Congé';
export type WorkerPaymentMode = 'Espèces' | 'Virement' | 'Chèque';

export interface WorkerDocument {
  id: string;
  kind: 'CIN' | 'Contrat' | 'Permis' | 'Autre';
  name: string;
  dataUrl?: string;
  uploadedAt: string;
}

export interface WorkerAdvanceEntry {
  date: string;
  amount: number;
  reason: string;
  repaid?: boolean;
  type?: 'Avance' | 'Remboursement';
}

export interface WorkerPayrollEntry {
  id: string;
  date: string;
  monthLabel: string;
  gross: number;
  deplacement: number;
  primes: number;
  advancesDeducted: number;
  netPaid: number;
  paymentMode: WorkerPaymentMode;
  note?: string;
}

export interface WorkerAttendanceEntry {
  date: string;
  status: WorkerStatus;
  time?: string;
  markedBy?: string;
  markedByRole?: string;
}

export interface Worker {
  id: string;
  name: string;
  photo?: string;
  cin?: string;
  birthDate?: string;
  type: WorkerType;
  phone: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  city?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  startDate?: string;
  trialPeriod?: string;
  status?: WorkerStatus;
  salaryMode: 'Mensuel' | 'Journalier';
  baseRate: number; // Monthly DH or Daily DH
  paymentMode?: WorkerPaymentMode;
  bankName?: string;
  rib?: string;
  advancesAllowed?: boolean;
  daysWorked: number;
  advances: number;
  deplacement: number;
  primes: number;
  cnss: boolean;
  cnssNumber?: string;
  mutuelle?: boolean;
  retraite?: boolean;
  salaryPaid?: boolean;
  contractType: WorkerContractType;
  contractEnd?: string;
  leaveDaysLeft: number;
  leaveDaysTaken?: number;
  presentToday: boolean;
  leaveRequest?: string;
  documents?: WorkerDocument[];
  pinCode?: string;
  accessRole?: UserRole;
  accessPermissions?: {
    caisse: boolean;
    stock: boolean;
    clients: boolean;
  };
  notes?: string;
  advanceHistory: WorkerAdvanceEntry[];
  payrollHistory?: WorkerPayrollEntry[];
  attendanceLog?: WorkerAttendanceEntry[];
}

export type PartnerKind = 'supplier' | 'distributor';
export type PartnerPaymentTerms = 'Comptant' | '30j' | '60j';
export type PartnerPaymentMethod = 'Espèces' | 'Virement' | 'Chèque';

export interface SupplierProductItem {
  name: string;
  unitPrice: number;
  moq: number;
}

export interface PartnerDocument {
  id: string;
  kind: 'Contrat' | 'Catalogue' | 'Attestation' | 'Autre';
  name: string;
  dataUrl?: string;
  uploadedAt: string;
}

export interface PartnerPaymentEntry {
  id: string;
  date: string;
  amount: number;
  method: PartnerPaymentMethod;
  note?: string;
}

export interface PartnerOrderEntry {
  id: string;
  number?: string;
  date: string;
  summary: string;
  totalQty: number;
  totalAmount: number;
  status: 'En cours' | 'Livré';
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  city: string;
  products: SupplierProductItem[];
  amountWeOwe: number;
  lastOrderDate: string;
  rating: number;
  // Extended complete fields (optional for backward compatibility)
  contactName?: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  ice?: string;
  rc?: string;
  patente?: string;
  ifNumber?: string;
  bankName?: string;
  rib?: string;
  paymentTerms?: PartnerPaymentTerms;
  deliveryDelayDays?: number;
  supplierDiscountPct?: number;
  deliveryFee?: number;
  creditLimit?: number;
  dueDate?: string;
  reliabilityPct?: number;
  documents?: PartnerDocument[];
  notes?: string;
  paymentHistory?: PartnerPaymentEntry[];
  orderHistory?: PartnerOrderEntry[];
}

export interface Distributor {
  id: string;
  name: string;
  city: string;
  phone: string;
  specialDiscountPct: number;
  qtyMonthly: number;
  salesMonthly: number;
  contractEnd: string;
  // Extended complete fields (optional for backward compatibility)
  contactName?: string;
  phone2?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  ice?: string;
  rc?: string;
  patente?: string;
  ifNumber?: string;
  bankName?: string;
  rib?: string;
  paymentTerms?: PartnerPaymentTerms;
  territory?: string;
  monthlyTarget?: number;
  amountWeOwe?: number;
  dueDate?: string;
  rating?: number;
  deliveryDelayDays?: number;
  reliabilityPct?: number;
  products?: SupplierProductItem[];
  documents?: PartnerDocument[];
  notes?: string;
  paymentHistory?: PartnerPaymentEntry[];
  orderHistory?: PartnerOrderEntry[];
  lastOrderDate?: string;
}

export type DocType =
  | 'Devis'
  | 'Bon Commande'
  | 'Facture'
  | 'Bon Sortie'
  | 'Bon Livraison'
  | 'Bon Retour'
  | 'Avoir';

export type DeliveryStatus = 'Sorti' | 'En Route' | 'Arrivé' | 'Livré' | 'En attente' | 'Annulé';

export interface BusinessDocument {
  id: string;
  number: string;
  type: DocType;
  sourceDocNumber?: string;
  date: string;
  partyName: string;
  partyType: 'Client' | 'Fournisseur';
  city: string;
  address: string;
  phone: string;
  items: { productId: string; name: string; qty: number; unitPrice: number }[];
  subtotal: number;
  deliveryFee: number;
  tvaRate: number;
  tvaAmount: number;
  total: number;
  payment: PaymentMethod;
  paymentReference?: string;
  driverName?: string;
  deliveryStatus?: DeliveryStatus;
  whoTook?: string;
  whereTo?: string;
  signatureDataUrl?: string;
  notes?: string;
  createdBy: string;
  isExternal?: boolean;
  externalAttachmentName?: string;
  externalAttachmentDataUrl?: string;
  externalAttachmentType?: string;
}

export interface CaisseCloseRecord {
  id: string;
  date: string;
  cashIn: number;
  virementIn: number;
  creditIn: number;
  expensesOut: number;
  expectedCash: number;
  actualCash: number;
  difference: number; // actual - expected
  status: 'Exact' | 'Manquant' | 'Surplus';
  closedBy: string;
  note: string;
  openingBalance?: number;
  chequesIn?: number;
  debtsCollected?: number;
  returnsOut?: number;
  isDraft?: boolean;
  locked?: boolean;
  closedAt?: string;
}

export type ReturnItemCondition = 'Bon état' | 'Défectueux' | 'Ouvert' | 'Cassé';

export type ReturnDecision =
  | 'Remboursement'
  | 'Échange'
  | 'Avoir'
  | 'Retour au stock'
  | 'Retour au fournisseur';

export interface ReturnItemLine {
  productId: string;
  productName: string;
  variantSize?: string;
  unit?: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  condition: ReturnItemCondition;
}

export interface ReturnRecord {
  id: string;
  number: string;
  date: string;
  returnType?: 'Client' | 'Fournisseur';
  clientId?: string;
  clientName: string;
  partyIce?: string;
  partyPhone?: string;
  partyAddress?: string;
  partyCity?: string;
  sourceDocNumber?: string;
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  totalAmount: number;
  condition: 'Bon état' | 'Endommagé' | 'Défectueux' | 'Ouvert' | 'Cassé';
  reason: string;
  refundMethod: 'Cash' | 'Déduit dette' | 'Échange';
  decision?: ReturnDecision;
  notes?: string;
  items?: ReturnItemLine[];
  processedBy: string;
}

export type ExpenseCategory =
  | 'Marchandise'
  | 'Loyer'
  | 'Livraison'
  | 'Publicité'
  | 'Carburant'
  | 'Vidange'
  | 'Réparation'
  | 'Salaires'
  | 'Eau & Électricité'
  | 'Téléphone'
  | 'Autre';

export type ExpensePaymentMethod = 'Cash' | 'Virement' | 'Chèque' | 'Caisse';

export interface Expense {
  id: string;
  number?: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment: ExpensePaymentMethod;
  by: string;
  beneficiary?: string;
  receiptNumber?: string;
  receiptImage?: string;
  receiptImageName?: string;
  isRecurring?: boolean;
  recurringFrequency?: 'daily' | 'weekly' | 'monthly';
}

export type DeliveryPricingMode = 'fixed' | 'km' | 'hybrid';

export interface DeliveryZone {
  id: string;
  city: string;
  price: number;
  includedKm?: number;
  extraPricePerKm?: number;
  defaultDistanceKm?: number;
  freeOptionLabel?: string;
  eta: string;
  carrier?: string;
  available?: boolean;
  note?: string;
}

export interface DeliveryTask {
  id: string;
  deliveryNumber?: string;
  bonNumber: string;
  linkedDocId?: string;
  linkedDocNumber?: string;
  clientName: string;
  phone: string;
  city: string;
  address: string;
  itemsSummary: string;
  items?: Array<{ name: string; qty: number; unitPrice: number }>;
  scheduledTime: string;
  date: 'today' | 'tomorrow';
  deliveryDate?: string; // YYYY-MM-DD
  driverId: string;
  driverName: string;
  method?: 'سيارة الشركة' | 'طاكسي' | 'أمانة' | 'CTM' | 'Retrait magasin';
  costBearer?: 'الزبون' | 'الشركة' | 'مجاني';
  note?: string;
  status: DeliveryStatus;
  signatureDataUrl?: string;
  priceTotal: number; // Hidden from driver!
}

export type ContractKind =
  | 'Distribution'
  | 'Approvisionnement'
  | 'Location'
  | 'Travail'
  | 'Partenariat'
  | 'Maintenance';

export type ContractPaymentCycle = 'Mensuel' | 'Trimestriel' | 'Annuel' | 'Unique';

export interface ContractAttachment {
  id: string;
  name: string;
  dataUrl: string;
  type?: string;
}

export interface ContractRecord {
  id: string;
  number?: string;
  title: string;
  contractType?: ContractKind;
  contractDate?: string;
  partyName: string;
  partyType: 'Distributeur' | 'Grand Client' | 'Fournisseur' | 'Employé' | 'Partenaire';
  representative?: string;
  partyIce?: string;
  partyAddress?: string;
  partyPhone?: string;
  specialPriceNote: string;
  startDate: string;
  endDate: string;
  monthlyCommitment: number;
  contractAmount?: number;
  paymentCycle?: ContractPaymentCycle;
  commitmentText?: string;
  clauses?: string;
  notes?: string;
  attachments?: ContractAttachment[];
  status: 'Actif' | 'Bientôt expiré' | 'Expiré' | 'Brouillon' | 'Annulé';
}

export type OfferPlacement =
  | 'home_banner'
  | 'product_card'
  | 'category_page'
  | 'popup'
  | 'top_bar'
  | 'offers_page'
  | 'internal_only';

export type OfferSectionPosition = 'first' | 'middle' | 'last';

export interface OfferRecord {
  id: string;
  title: string;
  productId: string;
  productName: string;
  originalPrice: number;
  promoPrice: number;
  startsAt: string;
  endsAt: string;
  activeOnSite1: boolean;
  autoRemove: boolean;
  applyToAllProducts?: boolean;
  discountType?: 'percent' | 'amount';
  discountValue?: number;
  targetType?: 'all' | 'client';
  targetClientId?: string;
  targetClientName?: string;
  description?: string;
  showInCatalog?: boolean;
  applyAutoInDocs?: boolean;
  siteId?: string;
  siteName?: string;
  siteUrl?: string;
  placements?: OfferPlacement[];
  displaySection?: string;
  sectionPosition?: OfferSectionPosition;
  priority?: number;
}

export type TargetGoalType =
  | 'sales'
  | 'debt_collection'
  | 'new_clients'
  | 'units_sold'
  | 'expense_savings';

export type TargetPriority = 'high' | 'medium' | 'low';
export type TargetStatus = 'active' | 'paused' | 'completed' | 'draft';

export interface TargetRecord {
  id: string;
  commercialId: string;
  commercialName: string;
  period: 'Hebdomadaire' | 'Mensuel' | 'Annuel';
  metric: 'Unités' | 'Profit DH';
  goal: number;
  achieved: number;
  daysLeft: number;
  title?: string;
  type?: TargetGoalType;
  startDate?: string; // ISO YYYY-MM-DD
  endDate?: string; // ISO YYYY-MM-DD
  reward?: string;
  priority?: TargetPriority;
  description?: string;
  status?: TargetStatus;
  manualOverride?: boolean;
}

export type PriceRevisionStatus = 'Appliqué' | 'En attente' | 'Annulé';

export interface PriceChangeEntry {
  id: string;
  revisionNumber?: string;
  date: string;
  time?: string;
  productId: string;
  productName: string;
  oldPurchase: number;
  newPurchase: number;
  oldSale: number;
  newSale: number;
  changedBy: string;
  syncedSite1: boolean;
  reason?: string;
  status?: PriceRevisionStatus;
}

export type NotificationCategory =
  | 'Stock'
  | 'Commande'
  | 'Objectif'
  | 'Dette'
  | 'Employé'
  | 'Livraison'
  | 'Fournisseur'
  | 'Produit'
  | 'Système'
  | 'Retour';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  time: string;
  date?: string;
  createdBy?: string;
  severity: 'info' | 'warning' | 'alert';
  read: boolean;
  roles: UserRole[];
  targetPage?: PageId;
  targetId?: string;
  targetQuery?: string;
}

export type NoteColor = 'navy' | 'orange' | 'gray' | 'white';

export interface NoteItem {
  id: string;
  title?: string;
  text: string;
  color?: NoteColor;
  pinned?: boolean;
  reminderDate: string;
  done: boolean;
  ownerId: string;
  createdAt: string;
}

export interface BackupEntry {
  id: string;
  label: string;
  date: string;
  destination: 'Google Drive' | 'Email Entreprise' | 'Cloud Auto';
  trigger: 'Auto 02:00' | 'Dimanche 08:00' | 'Avant modification' | 'Vente / Stock' | 'Manuel';
  sizeKb: number;
  status?: 'OK' | 'Erreur';
  createdBy?: string;
}

export interface ConnectedDevice {
  id: string;
  device: string;
  browser: string;
  lastLogin: string;
  location: string;
  isCurrent?: boolean;
}

export interface AdviceItem {
  id: string;
  title: string;
  text: string;
  kind: 'do' | 'avoid';
  date: string;
}

export interface SecurityLog {
  id: string;
  timestamp: string;
  user: string;
  role: UserRole;
  action: string;
  details: string;
  device?: string;
  status?: 'Réussi' | 'Échoué';
}

export interface CompanySettings {
  name: string;
  subtitle?: string;
  tagline: string;
  address: string;
  city: string;
  phone: string;
  mobilePhone?: string;
  whatsapp: string;
  email: string;
  driveFolder: string;
  alertPhone: string;
  ice: string;
  rc: string;
  ifNumber: string;
  patente?: string;
  rib: string;
  bankName?: string;
  logoDataUrl?: string;
  useOfficialLetterhead?: boolean;
  officialLetterheadUrl?: string;
  currency: 'DH';
  tvaEnabled: boolean;
  tvaRate: number;
  stockLowThreshold: number;
  freeDeliveryThreshold: number;
  defaultCreditLimit?: number;
  defaultPaymentTermDays?: number;
  defaultProductMarginPct?: number;
  deliveryZones: DeliveryZone[];
  deliveryMode?: DeliveryPricingMode;
  deliveryKmBasePrice?: number;
  deliveryPricePerKm?: number;
  deliveryMaxDistanceKm?: number;
  language: Language;
  darkMode: boolean;
  printerType: 'Thermal 58mm' | 'Thermal 80mm' | 'A4';
  printCopies: 1 | 2;
  printShowHeader?: boolean;
  printShowFooter?: boolean;
  printShowLogo?: boolean;
  printShowTotals?: boolean;
  printShowSignatures?: boolean;
  printShowLegalInfo?: boolean;
  printLanguage?: 'fr' | 'ar' | 'both';
  printMargin?: 'normal' | 'small' | 'large';
  printQuality?: 'normal' | 'high';
  autoPrintOnSale: boolean;
  printerName: string;
  autoBackupEnabled?: boolean;
  autoBackupFrequency?: 'daily' | 'weekly';
  lastPasswordChange?: string;
  notifyStock: boolean;
  notifyDebts: boolean;
  notifyOrders: boolean;
  notifySystem: boolean;
  twoFactorEnabled: boolean;
  encryptionEnabled: boolean;
  gatewayCmi: boolean;
  gatewayCashPlus: boolean;
  gatewayWafacash: boolean;
  lastBackupLabel: string;
  site1SyncedAt: string;
}

export interface AppState {
  users: UserAccount[];
  products: Product[];
  stockMovements: StockMovement[];
  sales: Sale[];
  orders: Order[];
  clients: Client[];
  workers: Worker[];
  suppliers: Supplier[];
  distributors: Distributor[];
  documents: BusinessDocument[];
  caisseHistory: CaisseCloseRecord[];
  returns: ReturnRecord[];
  expenses: Expense[];
  deliveries: DeliveryTask[];
  contracts: ContractRecord[];
  offers: OfferRecord[];
  targets: TargetRecord[];
  priceHistory: PriceChangeEntry[];
  notifications: NotificationItem[];
  notes: NoteItem[];
  backups: BackupEntry[];
  securityLogs: SecurityLog[];
  connectedDevices?: ConnectedDevice[];
  adviceItems?: AdviceItem[];
  settings: CompanySettings;
  taskPermissions: TaskPermissionsMap;
}
