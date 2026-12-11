import { useEffect, useRef, useState } from 'react';
import { Edit2, Eye, LayoutTemplate, Plus, Printer, Receipt, Search, Trash2, Users, X } from 'lucide-react';
import type {
  BranchDto,
  CreateSalesInvoiceRequest,
  CreditNoteDto,
  CreditNoteRequest,
  CustomerDto,
  CustomerItemPriceHistoryDto,
  ItemDto,
  SalesInvoiceDto,
  StockValuationRowDto,
  UpdateCustomerRequest,
  UpdateSalesInvoiceRequest,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput, type ErpApiClient } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface SalesBillingViewProps {
  api?: ErpApiClient;
  initialSubTab?: 'new-bill' | 'register' | 'customers' | 'print-layout';
  focusInvoiceId?: string | null;
  onClearFocusInvoice?: () => void;
  branches: BranchDto[];
  activeBranchId: string;
  customers: CustomerDto[];
  items: ItemDto[];
  valuation: StockValuationRowDto[];
  salesInvoices: SalesInvoiceDto[];
  creditNotes: CreditNoteDto[];
  onCreateSalesInvoice: (req: CreateSalesInvoiceRequest) => Promise<void>;
  onUpdateSalesInvoice: (invoiceId: string, req: UpdateSalesInvoiceRequest) => Promise<void>;
  onRecordSalesPayment: (invoiceId: string, amountPaise: string, reference: string) => Promise<void>;
  onCancelSalesInvoice: (invoiceId: string) => Promise<void>;
  onCreateCreditNote: (invoiceId: string, req: CreditNoteRequest) => Promise<void>;
  onCreateCustomer: (data: Omit<CustomerDto, 'id' | 'outstandingPaise'>) => Promise<void>;
  onUpdateCustomer: (customerId: string, data: UpdateCustomerRequest) => Promise<void>;
}

interface DraftLine {
  itemId: string;
  itemSku: string;
  itemName: string;
  hsnCode?: string;
  qty: number;
  unitPriceRs: string;
  discountPct: number;
  gstRateBps: number;
}

export interface BillPrintTemplate {
  presetId: 'classic-a4' | 'modern-a4' | 'thermal-80mm' | 'compact-a5';
  title: string;
  accentColor: string;
  showLogo: boolean;
  showGstin: boolean;
  showHsn: boolean;
  showDiscount: boolean;
  showGstSplit: boolean;
  showBankDetails: boolean;
  showSignatory: boolean;
  footerTerms: string;
}

const PRINT_PRESETS: Record<BillPrintTemplate['presetId'], Omit<BillPrintTemplate, 'presetId'>> = {
  'classic-a4': {
    title: 'TAX INVOICE',
    accentColor: '#1e3a5f',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: true,
    showGstSplit: true,
    showBankDetails: true,
    showSignatory: true,
    footerTerms: 'Goods once sold will not be taken back. Subject to Mumbai jurisdiction.',
  },
  'modern-a4': {
    title: 'GST INVOICE',
    accentColor: '#0f172a',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: false,
    showGstSplit: true,
    showBankDetails: true,
    showSignatory: false,
    footerTerms: 'Thank you for your business. Pay via NEFT/UPI within due date.',
  },
  'thermal-80mm': {
    title: 'RETAIL / COUNTER BILL',
    accentColor: '#0f172a',
    showLogo: false,
    showGstin: true,
    showHsn: false,
    showDiscount: true,
    showGstSplit: false,
    showBankDetails: false,
    showSignatory: false,
    footerTerms: 'Thank you! Visit again.',
  },
  'compact-a5': {
    title: 'DISPATCH CHALLAN / BILL',
    accentColor: '#334155',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: true,
    showGstSplit: false,
    showBankDetails: false,
    showSignatory: true,
    footerTerms: 'Checked & verified at dispatch bay.',
  },
};

const TEMPLATE_KEY = 'dreamerp_bill_template_v1';

function inrToWords(paiseStr: string | bigint): string {
  const p = typeof paiseStr === 'bigint' ? paiseStr : BigInt(paiseStr || '0');
  const rupees = Number(p / 100n);
  const paise = Number(p % 100n);
  if (rupees === 0 && paise === 0) return 'Indian Rupees Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number) => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`);
  const threeDigits = (n: number) => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`;
  };
  let n = rupees;
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  const pText = paise ? ` and ${twoDigits(paise)} Paise` : '';
  return `Indian Rupees ${parts.join(' ')}${pText} Only`;
}

export function SalesBillingView({
  api,
  initialSubTab,
  focusInvoiceId,
  onClearFocusInvoice,
  branches,
  activeBranchId,
  customers,
  items,
  valuation,
  salesInvoices,
  creditNotes,
  onCreateSalesInvoice,
  onUpdateSalesInvoice,
  onRecordSalesPayment,
  onCancelSalesInvoice,
  onCreateCreditNote,
  onCreateCustomer,
  onUpdateCustomer,
}: SalesBillingViewProps) {
  const [subTab, setSubTab] = useState<'new-bill' | 'register' | 'customers' | 'print-layout'>(
    initialSubTab ?? 'new-bill',
  );
  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [branchId, setBranchId] = useState(activeBranchId || branches[0]?.id || '');
  const [paymentMode, setPaymentMode] = useState<'CREDIT' | 'CASH' | 'UPI'>('CREDIT');

  const [template, setTemplate] = useState<BillPrintTemplate>(() => {
    try {
      const saved = localStorage.getItem(TEMPLATE_KEY);
      if (saved) return JSON.parse(saved) as BillPrintTemplate;
    } catch {
      // ignore
    }
    return { presetId: 'classic-a4', ...PRINT_PRESETS['classic-a4'] };
  });

  useEffect(() => {
    localStorage.setItem(TEMPLATE_KEY, JSON.stringify(template));
  }, [template]);

  const itemRef = useRef<HTMLSelectElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);
  const discRef = useRef<HTMLInputElement>(null);

  const [selectedItemId, setSelectedItemId] = useState(items[0]?.id ?? '');
  const [qty, setQty] = useState('5');
  const [rateRs, setRateRs] = useState(() =>
    items[0]?.sellingPricePaise ? (Number(items[0].sellingPricePaise) / 100).toFixed(2) : '320',
  );
  const [discPct, setDiscPct] = useState('0');
  const [vehicleNo, setVehicleNo] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [inspectedInv, setInspectedInv] = useState<SalesInvoiceDto | null>(null);
  const [modalTab, setModalTab] = useState<'details' | 'edit' | 'print'>('details');
  const [editInvCustomerId, setEditInvCustomerId] = useState('');
  const [editInvDate, setEditInvDate] = useState('');
  const [editInvLines, setEditInvLines] = useState<DraftLine[]>([]);
  const [payAmountRs, setPayAmountRs] = useState('');
  const [payRef, setPayRef] = useState('');

  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cGstin, setCGstin] = useState('');
  const [cLimitRs, setCLimitRs] = useState('100000');
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);

  const [editingCust, setEditingCust] = useState<CustomerDto | null>(null);
  const [showAddCustModal, setShowAddCustModal] = useState(false);
  const [custSearch, setCustSearch] = useState('');
  const [cCity, setCCity] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [ecName, setEcName] = useState('');
  const [ecGstin, setEcGstin] = useState('');
  const [ecCity, setEcCity] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [ecLimitRs, setEcLimitRs] = useState('');
  const [regSearch, setRegSearch] = useState('');
  const [regStatus, setRegStatus] = useState<'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'CANCELLED'>('ALL');
  const [statementCust, setStatementCust] = useState<CustomerDto | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerIndex, setPickerIndex] = useState(0);
  const [priceHistory, setPriceHistory] = useState<CustomerItemPriceHistoryDto | null>(null);

  useEffect(() => {
    const cid = customerId || customers[0]?.id;
    const iid = selectedItemId || items[0]?.id;
    if (!api || !cid || !iid) return;
    api.getCustomerItemPriceHistory(cid, iid).then(setPriceHistory).catch(() => setPriceHistory(null));
  }, [api, customerId, selectedItemId, customers, items]);

  useEffect(() => {
    if (subTab !== 'new-bill') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setPickerQuery('');
        setPickerIndex(0);
        setPickerOpen(true);
      } else if (e.key === 'Escape' && pickerOpen) {
        e.preventDefault();
        setPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subTab, pickerOpen]);

  const isInterStateGstin = (gstin?: string) => {
    const clean = (gstin ?? '').trim();
    return clean.length >= 2 && clean.slice(0, 2) !== '27';
  };

  function openSalesRecord(inv: SalesInvoiceDto, tab: 'details' | 'edit' | 'print' = 'details') {
    setInspectedInv(inv);
    setModalTab(tab);
    setEditInvCustomerId(inv.customerId);
    setEditInvDate(inv.invoiceDate);
    setEditInvLines(
      inv.lines.map((l) => ({
        itemId: l.itemId,
        itemSku: l.itemSku,
        itemName: l.itemName,
        hsnCode: l.hsnCode,
        qty: l.qty,
        unitPriceRs: (Number(l.unitPricePaise) / 100).toFixed(2),
        discountPct: l.discountBps / 100,
        gstRateBps: l.gstRateBps,
      })),
    );
    const bal = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
    setPayAmountRs((Number(bal > 0n ? bal : 0n) / 100).toFixed(2));
    setPayRef(`RCPT-${Date.now().toString().slice(-5)}`);
  }

  const activeCust = customers.find((c) => c.id === (customerId || customers[0]?.id));
  const activeBrId = branchId || activeBranchId || branches[0]?.id || '';
  const selectedItem = items.find((i) => i.id === (selectedItemId || items[0]?.id));

  const stockOnHand = selectedItem
    ? valuation.find((v) => v.itemId === selectedItem.id && v.branchId === activeBrId)?.qtyOnHand ?? 0
    : 0;

  function addDraftLine() {
    if (!selectedItem) return;
    const q = Number(qty) || 0;
    if (q <= 0) return;
    setDraftLines((prev) => [
      ...prev,
      {
        itemId: selectedItem.id,
        itemSku: selectedItem.sku,
        itemName: selectedItem.name,
        hsnCode: selectedItem.hsnCode,
        qty: q,
        unitPriceRs: rateRs,
        discountPct: Number(discPct) || 0,
        gstRateBps: selectedItem.gstRateBps,
      },
    ]);
    setQty('1');
    setDiscPct('0');
    itemRef.current?.focus();
  }

  const totals = draftLines.reduce(
    (acc, l) => {
      const unitP = BigInt(paiseFromRupeesInput(l.unitPriceRs));
      const gross = unitP * BigInt(Math.round(l.qty));
      const disc = (gross * BigInt(Math.round(l.discountPct * 100))) / 10000n;
      const taxable = gross - disc;
      const gst = (taxable * BigInt(l.gstRateBps)) / 10000n;
      return {
        taxable: acc.taxable + taxable,
        gst: acc.gst + gst,
        grand: acc.grand + taxable + gst,
      };
    },
    { taxable: 0n, gst: 0n, grand: 0n },
  );

  async function handlePostBill(andPrint = false) {
    const cid = customerId || customers[0]?.id;
    if (!cid || !activeBrId || draftLines.length === 0) return;
    setSubmitting(true);
    try {
      await onCreateSalesInvoice({
        customerId: cid,
        branchId: activeBrId,
        paymentMode,
        vehicleNumber: vehicleNo.trim() || undefined,
        lines: draftLines.map((l) => ({
          itemId: l.itemId,
          qty: l.qty,
          unitPricePaise: paiseFromRupeesInput(l.unitPriceRs),
          discountBps: Math.round(l.discountPct * 100),
        })),
      });
      setDraftLines([]);
      setVehicleNo('');
      setSubTab('register');
      if (andPrint) {
        setTimeout(() => window.print(), 250);
      }
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (focusInvoiceId) {
      const target = salesInvoices.find((i) => i.id === focusInvoiceId);
      if (target) {
        setSubTab('register');
        openSalesRecord(target, 'details');
      }
      onClearFocusInvoice?.();
    }
  }, [focusInvoiceId, salesInvoices, onClearFocusInvoice]);

  useEffect(() => {
    if (subTab === 'new-bill') {
      setTimeout(() => itemRef.current?.focus(), 30);
    }
  }, [subTab]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (inspectedInv) { e.preventDefault(); setInspectedInv(null); }
        else if (editingCust) { e.preventDefault(); setEditingCust(null); }
        else if (showAddCustModal) { e.preventDefault(); setShowAddCustModal(false); }
        else if (statementCust) { e.preventDefault(); setStatementCust(null); }
        else if (showQuickCustomer) { e.preventDefault(); setShowQuickCustomer(false); }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && subTab === 'new-bill') {
        e.preventDefault();
        void handlePostBill(false);
      } else if (e.altKey && e.key.toLowerCase() === 'p' && subTab === 'new-bill') {
        e.preventDefault();
        void handlePostBill(true);
      } else if (e.altKey && e.key.toLowerCase() === 'c' && subTab === 'new-bill') {
        e.preventDefault();
        setShowQuickCustomer((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function renderPrintableSheet(inv: SalesInvoiceDto) {
    const isThermal = template.presetId === 'thermal-80mm';
    return (
      <div
        className="erp-printable-sheet"
        style={{
          maxWidth: isThermal ? '340px' : '100%',
          margin: '0 auto',
          background: '#ffffff',
          border: `1px solid ${template.accentColor}`,
          borderTop: `4px solid ${template.accentColor}`,
          padding: isThermal ? '0.85rem' : '1.35rem',
          fontSize: isThermal ? '0.76rem' : '0.82rem',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            {template.showLogo && (
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: template.accentColor }}>
                Apex MedSupply Distributors Pvt Ltd
              </div>
            )}
            {!template.showLogo && <div style={{ fontWeight: 700 }}>Apex MedSupply</div>}
            <div style={{ fontSize: '0.74rem', color: '#475569' }}>MIDC Cross Rd B, Andheri East, Mumbai 400093</div>
            {template.showGstin && <div className="mono" style={{ fontSize: '0.72rem' }}>GSTIN: 27AABCA1234F1Z5</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: template.accentColor }}>{template.title}</div>
            <div className="mono" style={{ fontSize: '0.75rem' }}>{inv.invoiceNumber}</div>
            <div className="mono" style={{ fontSize: '0.72rem', color: '#64748b' }}>Date: {inv.invoiceDate}</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontSize: '0.78rem', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <strong>Billed To:</strong> {inv.customerName}
            {template.showGstin && (
              <div className="mono" style={{ fontSize: '0.72rem', color: '#475569' }}>
                Party GSTIN: {inv.customerGstin ?? 'Unregistered'}
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#475569' }}>
            <div><strong>Place of Supply:</strong> {inv.placeOfSupply ?? (isInterStateGstin(inv.customerGstin) ? 'Inter-State' : '27 — Maharashtra')}</div>
            <div><strong>Reverse Charge (RCM):</strong> No {inv.vehicleNumber ? `· Vehicle: ${inv.vehicleNumber}` : ''}</div>
          </div>
        </div>

        <div>
          <table className="erp-print-table">
            <thead>
              {isThermal ? (
                <tr>
                  <th style={{ width: '44%' }}>Item</th>
                  <th className="num" style={{ width: '14%' }}>Qty</th>
                  <th className="num" style={{ width: '20%' }}>Rate</th>
                  <th className="num" style={{ width: '22%' }}>Amt</th>
                </tr>
              ) : (
                <tr>
                  <th style={{ width: '6%' }}>#</th>
                  <th style={{ width: '34%' }}>Item &amp; HSN</th>
                  <th className="num" style={{ width: '9%' }}>Qty</th>
                  <th className="num" style={{ width: '14%' }}>Rate</th>
                  {template.showDiscount && <th className="num" style={{ width: '9%' }}>Disc</th>}
                  <th className="num" style={{ width: '13%' }}>GST</th>
                  <th className="num" style={{ width: '15%' }}>Amount</th>
                </tr>
              )}
            </thead>
            <tbody>
              {inv.lines.map((l, idx) =>
                isThermal ? (
                  <tr key={l.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.itemName}</div>
                      {template.showHsn && (
                        <div className="mono" style={{ fontSize: '0.64rem', color: '#64748b' }}>
                          HSN {l.hsnCode ?? '—'} · {(l.gstRateBps / 100).toFixed(0)}% GST
                        </div>
                      )}
                    </td>
                    <td className="num">{l.qty}</td>
                    <td className="num">{formatInr(l.unitPricePaise)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(l.lineTotalPaise)}</td>
                  </tr>
                ) : (
                  <tr key={l.id}>
                    <td className="mono">{idx + 1}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.itemName}</div>
                      {template.showHsn && (
                        <div className="mono" style={{ fontSize: '0.66rem', color: '#64748b' }}>
                          HSN: {l.hsnCode ?? '—'} · GST {(l.gstRateBps / 100).toFixed(0)}%
                        </div>
                      )}
                    </td>
                    <td className="num">{l.qty}</td>
                    <td className="num">{formatInr(l.unitPricePaise)}</td>
                    {template.showDiscount && <td className="num">{(l.discountBps / 100).toFixed(0)}%</td>}
                    <td className="num">{formatInr(l.gstPaise)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(l.lineTotalPaise)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: '0.65rem', padding: '0.45rem 0.65rem', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.72rem' }}>
          <strong>Amount in Words:</strong> {inrToWords(inv.totalPaise)}
        </div>

        {!isThermal && template.showHsn && inv.lines.length > 0 && (
          <div style={{ marginTop: '0.65rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
              HSN-wise Tax Summary
            </div>
            <table className="erp-print-table" style={{ fontSize: '0.7rem' }}>
              <thead>
                <tr>
                  <th>HSN</th>
                  <th className="num">Taxable</th>
                  {isInterStateGstin(inv.customerGstin) ? (
                    <th className="num">IGST</th>
                  ) : (
                    <>
                      <th className="num">CGST</th>
                      <th className="num">SGST</th>
                    </>
                  )}
                  <th className="num">Total Tax</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  inv.lines
                    .reduce((map, l) => {
                      const key = l.hsnCode ?? '—';
                      const cur = map.get(key) ?? { hsn: key, taxable: 0n, gst: 0n };
                      cur.taxable += BigInt(l.taxablePaise);
                      cur.gst += BigInt(l.gstPaise);
                      map.set(key, cur);
                      return map;
                    }, new Map<string, { hsn: string; taxable: bigint; gst: bigint }>())
                    .values(),
                ).map((h) => (
                  <tr key={h.hsn}>
                    <td className="mono">{h.hsn}</td>
                    <td className="num">{formatInr(h.taxable)}</td>
                    {isInterStateGstin(inv.customerGstin) ? (
                      <td className="num">{formatInr(h.gst)}</td>
                    ) : (
                      <>
                        <td className="num">{formatInr(h.gst / 2n)}</td>
                        <td className="num">{formatInr(h.gst - h.gst / 2n)}</td>
                      </>
                    )}
                    <td className="num" style={{ fontWeight: 600 }}>{formatInr(h.gst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.85rem', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '0.72rem', color: '#475569', maxWidth: '60%' }}>
            {template.showBankDetails && (
              <div style={{ marginBottom: '0.35rem' }}>
                <strong>Bank:</strong> HDFC Bank · A/C 5020001928374 · IFSC HDFC0000142
              </div>
            )}
            <div>{template.footerTerms}</div>
          </div>
          <div style={{ textAlign: 'right', minWidth: '170px' }}>
            <div>Taxable: <span className="mono">{formatInr(inv.subtotalPaise)}</span></div>
            {isInterStateGstin(inv.customerGstin) ? (
              <div>IGST: <span className="mono">{formatInr(inv.gstPaise)}</span></div>
            ) : template.showGstSplit ? (
              <>
                <div>CGST: <span className="mono">{formatInr(BigInt(inv.gstPaise) / 2n)}</span></div>
                <div>SGST: <span className="mono">{formatInr(BigInt(inv.gstPaise) / 2n)}</span></div>
              </>
            ) : (
              <div>GST: <span className="mono">{formatInr(inv.gstPaise)}</span></div>
            )}
            <div style={{ fontWeight: 700, fontSize: '0.95rem', marginTop: '0.25rem', color: template.accentColor }}>
              Total: <span className="mono">{formatInr(inv.totalPaise)}</span>
            </div>
            {template.showSignatory && (
              <div style={{ marginTop: '1.25rem', borderTop: '1px solid #cbd5e1', paddingTop: '0.25rem', fontSize: '0.7rem' }}>
                Authorized Signatory
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sampleInv: SalesInvoiceDto = salesInvoices[0] ?? {
    id: 'sample',
    invoiceNumber: 'INV-26-0001',
    invoiceDate: '2026-12-09',
    branchId: activeBrId,
    branchName: 'Mumbai Andheri Hub',
    customerId: 'c1',
    customerName: 'Apollo City Hospital & Trauma',
    customerGstin: '27AAACA8821B1Z9',
    subtotalPaise: '160000',
    gstPaise: '19200',
    totalPaise: '179200',
    paidPaise: '0',
    paymentStatus: 'UNPAID',
    createdAt: '',
    lines: [
      {
        id: 'l1',
        itemId: 'i1',
        itemSku: 'SURG-GLV-NIT-M',
        itemName: 'Nitrile Examination Gloves (Box/100)',
        hsnCode: '40151900',
        qty: 5,
        unitPricePaise: '32000',
        discountBps: 0,
        gstRateBps: 1200,
        taxablePaise: '160000',
        gstPaise: '19200',
        lineTotalPaise: '179200',
      },
    ],
  };

  return (
    <>
      <div
        className="subcat-grid no-print"
        role="tablist"
        aria-label="Billing Sections"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button.subcat-card'));
          const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
          if (idx === -1) return;
          e.preventDefault();
          const next = e.key === 'ArrowRight' ? Math.min(btns.length - 1, idx + 1) : Math.max(0, idx - 1);
          btns[next]?.focus();
        }}
      >
        <button type="button" className="subcat-card" aria-current={subTab === 'new-bill' ? 'page' : undefined} onClick={() => setSubTab('new-bill')}>
          <span className="cat-icon-pill" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
            <Plus size={15} />
          </span>
          <span>Create New Bill</span>
        </button>
        <button type="button" className="subcat-card" aria-current={subTab === 'register' ? 'page' : undefined} onClick={() => setSubTab('register')}>
          <span className="cat-icon-pill" style={{ background: '#d1fae5', color: '#047857' }}>
            <Receipt size={15} />
          </span>
          <span>All Sales Bills ({salesInvoices.length})</span>
        </button>
        <button type="button" className="subcat-card" aria-current={subTab === 'customers' ? 'page' : undefined} onClick={() => setSubTab('customers')}>
          <span className="cat-icon-pill" style={{ background: '#ede9fe', color: '#6d28d9' }}>
            <Users size={15} />
          </span>
          <span>Customers ({customers.length})</span>
        </button>
        <button type="button" className="subcat-card" aria-current={subTab === 'print-layout' ? 'page' : undefined} onClick={() => setSubTab('print-layout')}>
          <span className="cat-icon-pill" style={{ background: '#fef3c7', color: '#b45309' }}>
            <LayoutTemplate size={15} />
          </span>
          <span>Bill Print Design</span>
        </button>
      </div>

      {subTab === 'new-bill' && (
        <section className="erp-panel no-print" aria-labelledby="fast-bill-heading">
          <div className="erp-panel-header">
            <h2 id="fast-bill-heading" className="erp-panel-title">
              <Receipt size={16} />
              Create GST Bill
            </h2>
            {activeCust && (
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>
                Credit Limit: <strong className="mono">{formatInr(activeCust.creditLimitPaise)}</strong> ·
                Outstanding: <strong className="mono">{formatInr(activeCust.outstandingPaise)}</strong>
              </span>
            )}
          </div>

          <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div className="form-grid">
              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="sb-cust">Customer / Party</label>
                  <button
                    type="button"
                    onClick={() => setShowQuickCustomer((v) => !v)}
                    style={{ border: 0, background: 'transparent', color: 'var(--accent)', fontSize: '0.73rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                  >
                    {showQuickCustomer ? 'Cancel' : '+ Quick Add Customer'}
                  </button>
                </div>
                <select
                  id="sb-cust"
                  className="erp-select"
                  value={customerId || customers[0]?.id || ''}
                  onChange={(e) => setCustomerId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      itemRef.current?.focus();
                    }
                  }}
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.city ?? 'India'})</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb-branch">Dispatch Godown</label>
                <select id="sb-branch" className="erp-select" value={activeBrId} onChange={(e) => setBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb-pay">Payment Mode</label>
                <select id="sb-pay" className="erp-select" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as 'CREDIT' | 'CASH' | 'UPI')}>
                  <option value="CREDIT">Credit (Party Ledger)</option>
                  <option value="CASH">Cash Counter Sale</option>
                  <option value="UPI">UPI / Instant Bank</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb-veh">Vehicle / E-Way Ref (Optional)</label>
                <input id="sb-veh" className="erp-input mono" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="MH-02-AB-1234" />
              </div>
            </div>

            {showQuickCustomer && (
              <div style={{ padding: '0.75rem', background: 'var(--bg-app)', border: '1px solid var(--border-silver-strong)', borderRadius: '6px' }}>
                <div className="form-grid" style={{ alignItems: 'end' }}>
                  <div className="field">
                    <label htmlFor="qc-code">Customer Code</label>
                    <input id="qc-code" className="erp-input mono" value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="CUST-009" />
                  </div>
                  <div className="field">
                    <label htmlFor="qc-name">Customer Name</label>
                    <input id="qc-name" className="erp-input" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Metro Care Clinic" />
                  </div>
                  <div className="field">
                    <label htmlFor="qc-gstin">GSTIN</label>
                    <input id="qc-gstin" className="erp-input mono" value={cGstin} onChange={(e) => setCGstin(e.target.value)} placeholder="27AAACM1234A1Z5" />
                  </div>
                  <div>
                    <button
                      type="button"
                      className="erp-btn erp-btn-primary erp-btn-sm"
                      onClick={async () => {
                        if (!cCode || !cName) return;
                        await onCreateCustomer({
                          code: cCode,
                          name: cName,
                          gstin: cGstin || undefined,
                          creditLimitPaise: paiseFromRupeesInput(cLimitRs),
                        });
                        setCCode('');
                        setCName('');
                        setCGstin('');
                        setShowQuickCustomer(false);
                      }}
                    >
                      Save Customer Here
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink-3)' }}>Quick Add:</span>
              {items.slice(0, 6).map((it) => (
                <button
                  key={it.id}
                  type="button"
                  className="erp-btn erp-btn-sm"
                  onClick={() => {
                    const priceRs = it.sellingPricePaise ? (Number(it.sellingPricePaise) / 100).toFixed(2) : '320.00';
                    setDraftLines((prev) => {
                      const existing = prev.find((l) => l.itemId === it.id);
                      if (existing) {
                        return prev.map((l) => (l.itemId === it.id ? { ...l, qty: l.qty + 1 } : l));
                      }
                      return [
                        ...prev,
                        {
                          itemId: it.id,
                          itemSku: it.sku,
                          itemName: it.name,
                          hsnCode: it.hsnCode,
                          qty: 1,
                          unitPriceRs: priceRs,
                          discountPct: 0,
                          gstRateBps: it.gstRateBps,
                        },
                      ];
                    });
                  }}
                >
                  + {it.sku} ({it.sellingPricePaise ? formatInr(it.sellingPricePaise) : '₹320'})
                </button>
              ))}
            </div>

            <div style={{ padding: '0.85rem', background: 'var(--bg-app)', border: '1px solid var(--border-silver)', borderRadius: '6px' }}>
              <div className="form-grid" style={{ alignItems: 'end' }}>
                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="sb-item">
                      Item (Stock:{' '}
                      <strong className="mono" style={{ color: stockOnHand > 0 ? 'var(--ok-tx)' : 'var(--err-tx)' }}>
                        {stockOnHand} {selectedItem?.baseUnit ?? ''}
                      </strong>
                      )
                    </label>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                      onClick={() => {
                        setPickerQuery('');
                        setPickerIndex(0);
                        setPickerOpen(true);
                      }}
                    >
                      <Search size={12} /> Pick Item (F2)
                    </button>
                  </div>
                  <select
                    ref={itemRef}
                    id="sb-item"
                    className="erp-select"
                    value={selectedItemId || items[0]?.id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedItemId(nextId);
                      const found = items.find((x) => x.id === nextId);
                      if (found?.sellingPricePaise) {
                        setRateRs((Number(found.sellingPricePaise) / 100).toFixed(2));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        qtyRef.current?.focus();
                      }
                    }}
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.sku} — {it.name} ({(it.gstRateBps / 100).toFixed(0)}% GST)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sb-qty">Qty</label>
                  <input ref={qtyRef} id="sb-qty" type="number" min={1} className="erp-input mono" value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); rateRef.current?.focus(); } }} />
                </div>
                <div className="field">
                  <label htmlFor="sb-rate">Rate (₹)</label>
                  <input ref={rateRef} id="sb-rate" type="number" step="0.01" min={0.01} className="erp-input mono" value={rateRs} onChange={(e) => setRateRs(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); discRef.current?.focus(); } }} />
                </div>
                <div className="field">
                  <label htmlFor="sb-disc">Disc %</label>
                  <input ref={discRef} id="sb-disc" type="number" step="0.5" min={0} max={100} className="erp-input mono" value={discPct} onChange={(e) => setDiscPct(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDraftLine(); } }} />
                </div>
                <div>
                  <button type="button" className="erp-btn erp-btn-primary" onClick={addDraftLine}>
                    <Plus size={14} />
                    Add Line (Enter)
                  </button>
                </div>
              </div>
              {priceHistory?.lastInvoiceNumber && (
                <div style={{ marginTop: '0.55rem', fontSize: '0.78rem', color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span>
                    Last sold to <strong>{priceHistory.customerName}</strong> on <span className="mono">{priceHistory.lastSoldDate}</span> ({priceHistory.lastInvoiceNumber}):{' '}
                    <strong className="mono" style={{ color: '#1d4ed8' }}>{formatInr(priceHistory.lastRatePaise || '0')}</strong>
                  </span>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                    onClick={() => {
                      if (priceHistory.lastRatePaise) {
                        setRateRs((Number(priceHistory.lastRatePaise) / 100).toFixed(2));
                      }
                    }}
                  >
                    Use Last Rate
                  </button>
                </div>
              )}
            </div>

            <div className="erp-table-wrap" style={{ border: '1px solid var(--border-silver)', borderRadius: '6px' }}>
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>SKU</th>
                    <th>Item Description</th>
                    <th>HSN</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate (₹)</th>
                    <th className="num">Disc %</th>
                    <th className="num">GST %</th>
                    <th className="num">Line Total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {draftLines.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: '1.25rem' }}>
                        Add items above (press <strong>Enter</strong> to advance fields) to build the GST invoice.
                      </td>
                    </tr>
                  ) : (
                    draftLines.map((l, idx) => {
                      const unitP = BigInt(paiseFromRupeesInput(l.unitPriceRs));
                      const gross = unitP * BigInt(Math.round(l.qty));
                      const disc = (gross * BigInt(Math.round(l.discountPct * 100))) / 10000n;
                      const taxable = gross - disc;
                      const gst = (taxable * BigInt(l.gstRateBps)) / 10000n;
                      return (
                        <tr key={`${l.itemId}-${idx}`}>
                          <td className="mono">{idx + 1}</td>
                          <td className="mono">{l.itemSku}</td>
                          <td style={{ fontWeight: 600 }}>{l.itemName}</td>
                          <td className="mono">{l.hsnCode ?? '—'}</td>
                          <td className="num">{l.qty}</td>
                          <td className="num">{formatInr(unitP)}</td>
                          <td className="num">{l.discountPct}%</td>
                          <td className="num">{(l.gstRateBps / 100).toFixed(0)}%</td>
                          <td className="num" style={{ fontWeight: 700 }}>{formatInr(taxable + gst)}</td>
                          <td>
                            <button type="button" className="erp-btn erp-btn-sm erp-btn-icon" aria-label="Remove line" onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}>
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
                <div><span style={{ color: 'var(--ink-3)' }}>Taxable:</span> <strong className="mono">{formatInr(totals.taxable)}</strong></div>
                <div>
                  <span style={{ color: 'var(--ink-3)' }}>
                    {isInterStateGstin(activeCust?.gstin) ? 'IGST (Inter-State):' : 'CGST + SGST (Intra-State):'}
                  </span>{' '}
                  <strong className="mono">{formatInr(totals.gst)}</strong>
                </div>
                <div><span style={{ color: 'var(--ink-3)' }}>Grand Total:</span> <strong className="mono" style={{ fontSize: '1.08rem' }}>{formatInr(totals.grand)}</strong></div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="erp-btn" disabled={submitting || draftLines.length === 0} onClick={() => void handlePostBill(false)}>
                  {submitting ? 'Saving...' : 'Save GST Bill'}
                </button>
                <button type="button" className="erp-btn erp-btn-primary" disabled={submitting || draftLines.length === 0} onClick={() => void handlePostBill(true)}>
                  <Printer size={14} />
                  {submitting ? 'Saving...' : 'Save & Print Bill'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {subTab === 'register' && (
        <section className="erp-panel no-print" aria-labelledby="sales-reg-heading">
          <div className="erp-panel-header">
            <h2 id="sales-reg-heading" className="erp-panel-title">
              Sales Tax Invoice Register ({salesInvoices.length})
            </h2>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => {
                  const rows = [
                    ['Invoice #', 'Date', 'Customer', 'GSTIN', 'Place of Supply', 'Taxable (INR)', 'GST (INR)', 'Total (INR)', 'Status'],
                    ...salesInvoices.map((inv) => [
                      inv.invoiceNumber,
                      inv.invoiceDate,
                      inv.customerName,
                      inv.customerGstin ?? 'Unregistered',
                      inv.placeOfSupply ?? '',
                      (Number(inv.subtotalPaise) / 100).toFixed(2),
                      (Number(inv.gstPaise) / 100).toFixed(2),
                      (Number(inv.totalPaise) / 100).toFixed(2),
                      inv.status === 'CANCELLED' ? 'CANCELLED' : inv.paymentStatus,
                    ]),
                  ];
                  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `dreamerp-gstr1-sales-${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Export GSTR-1 CSV
              </button>
            </div>
          </div>
          {(() => {
            const activeInvs = salesInvoices.filter((s) => s.status !== 'CANCELLED');
            const byCust = new Map<string, { name: string; total: number }>();
            let paid = 0;
            let unpaid = 0;
            for (const inv of activeInvs) {
              const t = Number(inv.totalPaise) / 100;
              const p = Number(inv.paidPaise || '0') / 100;
              paid += p;
              unpaid += Math.max(0, t - p);
              const cur = byCust.get(inv.customerId) ?? { name: inv.customerName, total: 0 };
              cur.total += t;
              byCust.set(inv.customerId, cur);
            }
            const topCusts = Array.from(byCust.values()).sort((a, b) => b.total - a.total).slice(0, 4);
            const maxCust = Math.max(1, ...topCusts.map((c) => c.total));
            if (activeInvs.length === 0) return null;
            return (
              <div style={{ padding: '0.85rem 1.1rem', borderBottom: '1px solid var(--border-silver)', background: '#fafafa', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                <div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: 6 }}>
                    Top Customers by Billed Value
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {topCusts.map((c) => (
                      <div key={c.name} style={{ fontSize: '0.76rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                          <span>{c.name}</span>
                          <strong className="mono">₹{c.total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
                        </div>
                        <div style={{ height: 6, background: '#e4e4e7', borderRadius: 99, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.round((c.total / maxCust) * 100)}%`, height: '100%', background: '#2563eb' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: 6 }}>
                    Sales Collection Ratio
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 6 }}>
                    <span>Collected: <strong className="mono" style={{ color: '#047857' }}>₹{paid.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong></span>
                    <span>Pending: <strong className="mono" style={{ color: '#b45309' }}>₹{unpaid.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong></span>
                  </div>
                  <div style={{ height: 10, background: '#fde68a', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${paid + unpaid > 0 ? Math.round((paid / (paid + unpaid)) * 100) : 0}%`, height: '100%', background: '#10b981' }} />
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="table-toolbar">
            <div className="filter-tabs" role="group" aria-label="Filter invoices by status">
              {(['ALL', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'] as const).map((st) => (
                <button key={st} type="button" className="filter-tab" aria-pressed={regStatus === st} onClick={() => setRegStatus(st)}>
                  {st}
                </button>
              ))}
            </div>
            <input
              type="text"
              className="erp-input"
              style={{ minWidth: '220px' }}
              placeholder="Search Invoice # or Customer..."
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
            />
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Branch</th>
                  <th className="num">Taxable</th>
                  <th className="num">GST</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {salesInvoices.filter((inv) => {
                  const statusMatch =
                    regStatus === 'ALL' ||
                    (regStatus === 'CANCELLED' ? inv.status === 'CANCELLED' : inv.status !== 'CANCELLED' && inv.paymentStatus === regStatus);
                  const q = regSearch.trim().toLowerCase();
                  const qMatch = !q || inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q);
                  return statusMatch && qMatch;
                }).length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: '1.25rem' }}>
                      No matching sales invoices found.
                    </td>
                  </tr>
                ) : (
                  salesInvoices
                    .filter((inv) => {
                      const statusMatch =
                        regStatus === 'ALL' ||
                        (regStatus === 'CANCELLED' ? inv.status === 'CANCELLED' : inv.status !== 'CANCELLED' && inv.paymentStatus === regStatus);
                      const q = regSearch.trim().toLowerCase();
                      const qMatch = !q || inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q);
                      return statusMatch && qMatch;
                    })
                    .map((inv) => {
                    const balance = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
                    const isCancelled = inv.status === 'CANCELLED';
                    const canEdit = !isCancelled && BigInt(inv.paidPaise) === 0n;
                    return (
                      <tr key={inv.id} className="clickable" onClick={() => openSalesRecord(inv, 'details')}>
                        <td className="mono">{inv.invoiceNumber}</td>
                        <td className="mono">{inv.invoiceDate}</td>
                        <td style={{ fontWeight: 600 }}>{inv.customerName}</td>
                        <td>{inv.branchName}</td>
                        <td className="num">{formatInr(inv.subtotalPaise)}</td>
                        <td className="num">{formatInr(inv.gstPaise)}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{formatInr(inv.totalPaise)}</td>
                        <td>
                          <StatusStamp status={isCancelled ? 'CANCELLED' : inv.paymentStatus} />
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button type="button" className="erp-btn erp-btn-sm" onClick={() => openSalesRecord(inv, 'details')}>
                              <Eye size={12} />
                              Open
                            </button>
                            {canEdit && (
                              <button type="button" className="erp-btn erp-btn-sm" onClick={() => openSalesRecord(inv, 'edit')}>
                                <Edit2 size={12} />
                                Edit
                              </button>
                            )}
                            <button type="button" className="erp-btn erp-btn-sm" onClick={() => openSalesRecord(inv, 'print')}>
                              <Printer size={12} />
                              Print
                            </button>
                            {!isCancelled && balance > 0n && (
                              <button
                                type="button"
                                className="erp-btn erp-btn-primary erp-btn-sm"
                                onClick={() =>
                                  void onRecordSalesPayment(
                                    inv.id,
                                    balance.toString(),
                                    `RCPT-${Date.now().toString().slice(-5)}`,
                                  )
                                }
                              >
                                Receive Pay
                              </button>
                            )}
                            {!isCancelled && (
                              <button
                                type="button"
                                className="erp-btn erp-btn-sm"
                                style={{ color: 'var(--err-tx)' }}
                                onClick={() => void onCancelSalesInvoice(inv.id)}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'print-layout' && (
        <div className="print-designer-grid">
          <section className="erp-panel no-print" aria-labelledby="layout-editor-heading">
            <div className="erp-panel-header">
              <h2 id="layout-editor-heading" className="erp-panel-title">
                <LayoutTemplate size={16} />
                Bill Printout Designer & Presets
              </h2>
            </div>
            <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: '0.45rem' }}>
                  1. Choose a Printout Preset
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                  {(
                    [
                      ['classic-a4', 'Classic GST Invoice (A4)'],
                      ['modern-a4', 'Modern Minimalist (A4)'],
                      ['thermal-80mm', 'Thermal POS (80mm)'],
                      ['compact-a5', 'Compact Challan (A5)'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`erp-btn ${template.presetId === id ? 'erp-btn-primary' : ''}`}
                      onClick={() => setTemplate({ presetId: id, ...PRINT_PRESETS[id] })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="tpl-title">Document Heading</label>
                  <input id="tpl-title" className="erp-input" value={template.title} onChange={(e) => setTemplate((t) => ({ ...t, title: e.target.value }))} />
                </div>
                <div className="field">
                  <label htmlFor="tpl-color">Accent Color</label>
                  <select id="tpl-color" className="erp-select" value={template.accentColor} onChange={(e) => setTemplate((t) => ({ ...t, accentColor: e.target.value }))}>
                    <option value="#1e3a5f">Corporate Navy</option>
                    <option value="#0f172a">Obsidian Black</option>
                    <option value="#334155">Slate Silver</option>
                    <option value="#166534">Forest Green</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.82rem' }}>
                {(
                  [
                    ['showLogo', 'Company Full Name'],
                    ['showGstin', 'Show GSTIN Numbers'],
                    ['showHsn', 'Show HSN Column'],
                    ['showDiscount', 'Show Discount Column'],
                    ['showGstSplit', 'Split CGST / SGST'],
                    ['showBankDetails', 'Bank & IFSC Details'],
                    ['showSignatory', 'Authorized Signatory'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={template[key]}
                      onChange={(e) => setTemplate((t) => ({ ...t, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="field">
                <label htmlFor="tpl-terms">Footer Terms & Conditions</label>
                <input id="tpl-terms" className="erp-input" value={template.footerTerms} onChange={(e) => setTemplate((t) => ({ ...t, footerTerms: e.target.value }))} />
              </div>
            </div>
          </section>

          <section className="erp-panel" aria-labelledby="layout-preview-heading">
            <div className="erp-panel-header">
              <h2 id="layout-preview-heading" className="erp-panel-title">Live Printout Preview</h2>
              <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => window.print()}>
                <Printer size={13} />
                Test Print
              </button>
            </div>
            <div className="erp-panel-body" style={{ background: 'var(--bg-app)' }}>
              {renderPrintableSheet(sampleInv)}
            </div>
          </section>
        </div>
      )}

      {subTab === 'customers' && (
        <>
          <section className="erp-panel no-print" aria-labelledby="cust-heading">
            <div className="erp-panel-header">
              <h2 id="cust-heading" className="erp-panel-title">
                <Users size={16} />
                Customer Master & Credit Control ({customers.length})
              </h2>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="search"
                  aria-label="Search customers"
                  className="erp-input"
                  style={{ minWidth: '230px' }}
                  placeholder="Search name, code, GSTIN, city..."
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                />
                <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => setShowAddCustModal(true)}>
                  <Plus size={14} />
                  Add New Customer
                </button>
              </div>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Customer Name</th>
                    <th>GSTIN</th>
                    <th>City</th>
                    <th className="num">Credit Limit</th>
                    <th className="num">Outstanding</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customers
                    .filter((c) => {
                      const q = custSearch.trim().toLowerCase();
                      return (
                        !q ||
                        c.code.toLowerCase().includes(q) ||
                        c.name.toLowerCase().includes(q) ||
                        (c.gstin?.toLowerCase().includes(q) ?? false) ||
                        (c.city?.toLowerCase().includes(q) ?? false)
                      );
                    })
                    .map((c) => {
                      const openEditCust = () => {
                        setEditingCust(c);
                        setEcName(c.name);
                        setEcGstin(c.gstin ?? '');
                        setEcCity(c.city ?? '');
                        setEcPhone(c.phone ?? '');
                        setEcLimitRs((Number(c.creditLimitPaise) / 100).toString());
                      };
                      return (
                        <tr key={c.id} className="clickable" onClick={openEditCust}>
                          <td className="mono">{c.code}</td>
                          <td style={{ fontWeight: 600 }}>{c.name}</td>
                          <td className="mono">{c.gstin ?? '—'}</td>
                          <td>{c.city ?? '—'}</td>
                          <td className="num">{formatInr(c.creditLimitPaise)}</td>
                          <td className="num" style={{ fontWeight: 700 }}>{formatInr(c.outstandingPaise)}</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setStatementCust(c)}>
                                <Eye size={12} />
                                Statement
                              </button>
                              <button type="button" className="erp-btn erp-btn-sm" onClick={openEditCust}>
                                <Edit2 size={12} />
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>

          {showAddCustModal && (
            <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setShowAddCustModal(false)}>
              <div className="erp-modal" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
                <div className="erp-modal-header">
                  <h3 className="erp-panel-title">Add New Customer</h3>
                  <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowAddCustModal(false)}>Close</button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!cCode || !cName) return;
                    await onCreateCustomer({
                      code: cCode.trim(),
                      name: cName.trim(),
                      gstin: cGstin.trim() || undefined,
                      city: cCity.trim() || undefined,
                      phone: cPhone.trim() || undefined,
                      creditLimitPaise: paiseFromRupeesInput(cLimitRs),
                    });
                    setCCode('');
                    setCName('');
                    setCGstin('');
                    setCCity('');
                    setCPhone('');
                    setShowAddCustModal(false);
                  }}
                >
                  <div className="erp-modal-body form-grid">
                    <div className="field">
                      <label htmlFor="mc-code">Customer Code</label>
                      <input id="mc-code" className="erp-input mono" value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="CUST-004" required autoFocus />
                    </div>
                    <div className="field">
                      <label htmlFor="mc-name">Customer Legal Name</label>
                      <input id="mc-name" className="erp-input" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Fortis Clinic Pune" required />
                    </div>
                    <div className="field">
                      <label htmlFor="mc-gstin">GSTIN</label>
                      <input id="mc-gstin" className="erp-input mono" value={cGstin} onChange={(e) => setCGstin(e.target.value)} placeholder="27AAACF1234E1Z5" />
                    </div>
                    <div className="field">
                      <label htmlFor="mc-city">City</label>
                      <input id="mc-city" className="erp-input" value={cCity} onChange={(e) => setCCity(e.target.value)} placeholder="Pune" />
                    </div>
                    <div className="field">
                      <label htmlFor="mc-phone">Phone</label>
                      <input id="mc-phone" className="erp-input mono" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="9820012345" />
                    </div>
                    <div className="field">
                      <label htmlFor="mc-limit">Credit Limit (₹)</label>
                      <input id="mc-limit" type="number" className="erp-input mono" value={cLimitRs} onChange={(e) => setCLimitRs(e.target.value)} />
                    </div>
                  </div>
                  <div className="erp-modal-footer">
                    <button type="button" className="erp-btn" onClick={() => setShowAddCustModal(false)}>Cancel</button>
                    <button type="submit" className="erp-btn erp-btn-primary">Save Customer</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {editingCust && (
            <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setEditingCust(null)}>
              <div className="erp-modal" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
                <div className="erp-modal-header">
                  <div>
                    <h3 className="erp-panel-title">Edit Customer</h3>
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>{editingCust.code}</div>
                  </div>
                  <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingCust(null)}>Close</button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onUpdateCustomer(editingCust.id, {
                      name: ecName.trim(),
                      gstin: ecGstin.trim() || undefined,
                      city: ecCity.trim() || undefined,
                      phone: ecPhone.trim() || undefined,
                      creditLimitPaise: paiseFromRupeesInput(ecLimitRs),
                    });
                    setEditingCust(null);
                  }}
                >
                  <div className="erp-modal-body form-grid">
                    <div className="field">
                      <label htmlFor="ec-name">Customer Legal Name</label>
                      <input id="ec-name" className="erp-input" value={ecName} onChange={(e) => setEcName(e.target.value)} required autoFocus />
                    </div>
                    <div className="field">
                      <label htmlFor="ec-gstin">GSTIN</label>
                      <input id="ec-gstin" className="erp-input mono" value={ecGstin} onChange={(e) => setEcGstin(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ec-city">City</label>
                      <input id="ec-city" className="erp-input" value={ecCity} onChange={(e) => setEcCity(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ec-phone">Phone</label>
                      <input id="ec-phone" className="erp-input mono" value={ecPhone} onChange={(e) => setEcPhone(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ec-limit">Credit Limit (₹)</label>
                      <input id="ec-limit" type="number" className="erp-input mono" value={ecLimitRs} onChange={(e) => setEcLimitRs(e.target.value)} />
                    </div>
                  </div>
                  <div className="erp-modal-footer">
                    <button type="button" className="erp-btn" onClick={() => setEditingCust(null)}>Cancel</button>
                    <button type="submit" className="erp-btn erp-btn-primary">Save Changes</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {statementCust && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setStatementCust(null)}>
          <div className="erp-modal" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <div>
                <h3 className="erp-panel-title">Party Statement — {statementCust.name}</h3>
                <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>
                  {statementCust.code} · GSTIN: {statementCust.gstin ?? 'Unregistered'} · Outstanding: {formatInr(statementCust.outstandingPaise)}
                </div>
              </div>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setStatementCust(null)}>Close</button>
            </div>
            <div className="erp-modal-body">
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Invoice #</th>
                      <th className="num">Billed</th>
                      <th className="num">Paid</th>
                      <th className="num">Balance</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesInvoices.filter((i) => i.customerId === statementCust.id).length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: '1rem' }}>
                          No bills raised for this customer yet.
                        </td>
                      </tr>
                    ) : (
                      salesInvoices
                        .filter((i) => i.customerId === statementCust.id)
                        .map((i) => (
                          <tr key={i.id}>
                            <td className="mono">{i.invoiceDate}</td>
                            <td className="mono">{i.invoiceNumber}</td>
                            <td className="num">{formatInr(i.totalPaise)}</td>
                            <td className="num">{formatInr(i.paidPaise)}</td>
                            <td className="num" style={{ fontWeight: 700 }}>{formatInr(BigInt(i.totalPaise) - BigInt(i.paidPaise))}</td>
                            <td><StatusStamp status={i.status === 'CANCELLED' ? 'CANCELLED' : i.paymentStatus} /></td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {inspectedInv && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInspectedInv(null)}>
          <div className="erp-modal" style={{ maxWidth: '860px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h3 className="erp-panel-title mono">{inspectedInv.invoiceNumber}</h3>
                <StatusStamp status={inspectedInv.status === 'CANCELLED' ? 'CANCELLED' : inspectedInv.paymentStatus} />
                <div className="filter-tabs">
                  <button type="button" className="filter-tab" aria-pressed={modalTab === 'details'} onClick={() => setModalTab('details')}>
                    Record Details
                  </button>
                  {inspectedInv.status !== 'CANCELLED' && BigInt(inspectedInv.paidPaise) === 0n && (
                    <button type="button" className="filter-tab" aria-pressed={modalTab === 'edit'} onClick={() => setModalTab('edit')}>
                      Edit Invoice
                    </button>
                  )}
                  <button type="button" className="filter-tab" aria-pressed={modalTab === 'print'} onClick={() => setModalTab('print')}>
                    Print Preview ({template.presetId})
                  </button>
                </div>
              </div>
              {modalTab === 'print' && (
                <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => window.print()}>
                  <Printer size={13} />
                  Print Invoice
                </button>
              )}
            </div>

            <div className="erp-modal-body" style={{ background: modalTab === 'print' ? 'var(--bg-app)' : '#ffffff' }}>
              {modalTab === 'details' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {inspectedInv.status !== 'CANCELLED' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', padding: '0.6rem 0.85rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px' }}>
                      <div style={{ fontSize: '0.78rem', color: '#1e3a8a' }}>
                        <strong>WHAT&apos;S NEXT?</strong>{' '}
                        {BigInt(inspectedInv.totalPaise) - BigInt(inspectedInv.paidPaise) > 0n
                          ? 'Collect customer payment or print GST Tax Invoice.'
                          : 'Invoice is fully paid. Print or issue a Credit Note if needed.'}
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {BigInt(inspectedInv.totalPaise) - BigInt(inspectedInv.paidPaise) > 0n && (
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary erp-btn-sm"
                            onClick={async () => {
                              const bal = BigInt(inspectedInv.totalPaise) - BigInt(inspectedInv.paidPaise);
                              await onRecordSalesPayment(inspectedInv.id, bal.toString(), payRef || 'RCPT');
                              setInspectedInv(null);
                            }}
                          >
                            Collect Full Balance
                          </button>
                        )}
                        <button type="button" className="erp-btn erp-btn-sm" onClick={() => setModalTab('print')}>
                          <Printer size={12} />
                          Print PDF
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="form-grid" style={{ padding: '0.75rem', background: 'var(--bg-app)', borderRadius: '6px', border: '1px solid var(--border-silver)' }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Customer</div>
                      <div style={{ fontWeight: 700 }}>{inspectedInv.customerName}</div>
                      <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>{inspectedInv.customerGstin ?? 'Unregistered'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Date & Branch</div>
                      <div className="mono" style={{ fontWeight: 600 }}>{inspectedInv.invoiceDate}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)' }}>{inspectedInv.branchName}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Total / Paid / Balance</div>
                      <div className="mono" style={{ fontWeight: 700 }}>{formatInr(inspectedInv.totalPaise)}</div>
                      <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>
                        Paid: {formatInr(inspectedInv.paidPaise)} · Bal: {formatInr(BigInt(inspectedInv.totalPaise) - BigInt(inspectedInv.paidPaise))}
                      </div>
                    </div>
                  </div>

                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Item Name</th>
                          <th>HSN</th>
                          <th className="num">Qty</th>
                          <th className="num">Rate</th>
                          <th className="num">Disc</th>
                          <th className="num">Taxable</th>
                          <th className="num">GST</th>
                          <th className="num">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inspectedInv.lines.map((l) => (
                          <tr key={l.id}>
                            <td className="mono">{l.itemSku}</td>
                            <td style={{ fontWeight: 600 }}>{l.itemName}</td>
                            <td className="mono">{l.hsnCode ?? '—'}</td>
                            <td className="num">{l.qty}</td>
                            <td className="num">{formatInr(l.unitPricePaise)}</td>
                            <td className="num">{(l.discountBps / 100).toFixed(1)}%</td>
                            <td className="num">{formatInr(l.taxablePaise)}</td>
                            <td className="num">{formatInr(l.gstPaise)}</td>
                            <td className="num" style={{ fontWeight: 700 }}>{formatInr(l.lineTotalPaise)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {inspectedInv.status !== 'CANCELLED' && BigInt(inspectedInv.totalPaise) - BigInt(inspectedInv.paidPaise) > 0n && (
                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'end', flexWrap: 'wrap', padding: '0.75rem', background: 'var(--bg-app)', borderRadius: '6px', border: '1px solid var(--border-silver)' }}>
                      <div className="field">
                        <label htmlFor="modal-pay-amt">Receive Payment (₹)</label>
                        <input id="modal-pay-amt" type="number" step="0.01" className="erp-input mono" value={payAmountRs} onChange={(e) => setPayAmountRs(e.target.value)} />
                      </div>
                      <div className="field">
                        <label htmlFor="modal-pay-ref">Receipt Reference</label>
                        <input id="modal-pay-ref" className="erp-input mono" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                      </div>
                      <button
                        type="button"
                        className="erp-btn erp-btn-primary"
                        onClick={async () => {
                          await onRecordSalesPayment(inspectedInv.id, paiseFromRupeesInput(payAmountRs), payRef || 'RCPT');
                          setInspectedInv(null);
                        }}
                      >
                        Record Payment
                      </button>
                    </div>
                  )}

                  {inspectedInv.status !== 'CANCELLED' && inspectedInv.lines.length > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.75rem', background: 'var(--bg-app)', borderRadius: '6px', border: '1px solid var(--border-silver)' }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>
                        Need to process a goods return without cancelling the entire bill?
                      </span>
                      <button
                        type="button"
                        className="erp-btn erp-btn-sm"
                        onClick={async () => {
                          const firstLine = inspectedInv.lines[0];
                          await onCreateCreditNote(inspectedInv.id, {
                            reason: 'Customer Goods Return',
                            lines: [{ itemId: firstLine.itemId, qty: 1 }],
                          });
                          setInspectedInv(null);
                        }}
                      >
                        Issue Credit Note (Return 1 {inspectedInv.lines[0].itemSku})
                      </button>
                    </div>
                  )}

                  {creditNotes.filter((c) => c.salesInvoiceId === inspectedInv.id).length > 0 && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>
                      <strong>Credit Notes Issued:</strong>{' '}
                      {creditNotes
                        .filter((c) => c.salesInvoiceId === inspectedInv.id)
                        .map((c) => `${c.creditNoteNumber} (${formatInr(c.totalPaise)})`)
                        .join(', ')}
                    </div>
                  )}
                </div>
              )}

              {modalTab === 'edit' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="edit-inv-cust">Customer</label>
                      <select id="edit-inv-cust" className="erp-select" value={editInvCustomerId} onChange={(e) => setEditInvCustomerId(e.target.value)}>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="edit-inv-date">Invoice Date</label>
                      <input id="edit-inv-date" type="date" className="erp-input mono" value={editInvDate} onChange={(e) => setEditInvDate(e.target.value)} />
                    </div>
                  </div>

                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th className="num">Qty</th>
                          <th className="num">Rate (₹)</th>
                          <th className="num">Disc (%)</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {editInvLines.map((l, idx) => (
                          <tr key={`${l.itemId}-${idx}`}>
                            <td>
                              <select
                                className="erp-select"
                                value={l.itemId}
                                onChange={(e) => {
                                  const nextItem = items.find((it) => it.id === e.target.value);
                                  if (!nextItem) return;
                                  setEditInvLines((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            itemId: nextItem.id,
                                            itemSku: nextItem.sku,
                                            itemName: nextItem.name,
                                            hsnCode: nextItem.hsnCode,
                                            gstRateBps: nextItem.gstRateBps,
                                          }
                                        : row,
                                    ),
                                  );
                                }}
                              >
                                {items.map((it) => (
                                  <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                                ))}
                              </select>
                            </td>
                            <td className="num">
                              <input
                                type="number"
                                min={1}
                                className="erp-input mono"
                                style={{ width: '75px' }}
                                value={l.qty}
                                onChange={(e) =>
                                  setEditInvLines((prev) =>
                                    prev.map((row, rIdx) => (rIdx === idx ? { ...row, qty: Number(e.target.value) || 1 } : row)),
                                  )
                                }
                              />
                            </td>
                            <td className="num">
                              <input
                                type="number"
                                step="0.01"
                                className="erp-input mono"
                                style={{ width: '100px' }}
                                value={l.unitPriceRs}
                                onChange={(e) =>
                                  setEditInvLines((prev) =>
                                    prev.map((row, rIdx) => (rIdx === idx ? { ...row, unitPriceRs: e.target.value } : row)),
                                  )
                                }
                              />
                            </td>
                            <td className="num">
                              <input
                                type="number"
                                min={0}
                                max={90}
                                className="erp-input mono"
                                style={{ width: '70px' }}
                                value={l.discountPct}
                                onChange={(e) =>
                                  setEditInvLines((prev) =>
                                    prev.map((row, rIdx) => (rIdx === idx ? { ...row, discountPct: Number(e.target.value) || 0 } : row)),
                                  )
                                }
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="erp-btn erp-btn-sm erp-btn-icon"
                                disabled={editInvLines.length <= 1}
                                onClick={() => setEditInvLines((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      onClick={() => {
                        const first = items[0];
                        if (!first) return;
                        setEditInvLines((prev) => [
                          ...prev,
                          {
                            itemId: first.id,
                            itemSku: first.sku,
                            itemName: first.name,
                            hsnCode: first.hsnCode,
                            qty: 1,
                            unitPriceRs: '100.00',
                            discountPct: 0,
                            gstRateBps: first.gstRateBps,
                          },
                        ]);
                      }}
                    >
                      <Plus size={13} />
                      Add Line
                    </button>
                    <button
                      type="button"
                      className="erp-btn erp-btn-primary"
                      onClick={async () => {
                        await onUpdateSalesInvoice(inspectedInv.id, {
                          customerId: editInvCustomerId,
                          invoiceDate: editInvDate,
                          lines: editInvLines.map((l) => ({
                            itemId: l.itemId,
                            qty: l.qty,
                            unitPricePaise: paiseFromRupeesInput(l.unitPriceRs),
                            discountBps: Math.round(l.discountPct * 100),
                          })),
                        });
                        setInspectedInv(null);
                      }}
                    >
                      Save Invoice Changes
                    </button>
                  </div>
                </div>
              )}

              {modalTab === 'print' && renderPrintableSheet(inspectedInv)}
            </div>

            <div className="erp-modal-footer no-print">
              <button type="button" className="erp-btn" onClick={() => { setInspectedInv(null); setSubTab('print-layout'); }}>Customize Layout</button>
              <button type="button" className="erp-btn" onClick={() => setInspectedInv(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {pickerOpen && (() => {
        const q = pickerQuery.trim().toLowerCase();
        const matches = items.filter(
          (it) =>
            !q ||
            it.name.toLowerCase().includes(q) ||
            it.sku.toLowerCase().includes(q) ||
            (it.hsnCode ?? '').toLowerCase().includes(q),
        );
        const activeMatch = matches[Math.min(pickerIndex, Math.max(0, matches.length - 1))];
        const activeStock =
          valuation.find((v) => v.itemId === activeMatch?.id && v.branchId === (branchId || branches[0]?.id))
            ?.qtyOnHand ?? 0;

        const chooseItem = (it: ItemDto) => {
          setSelectedItemId(it.id);
          if (it.sellingPricePaise) {
            setRateRs((Number(it.sellingPricePaise) / 100).toFixed(2));
          }
          setPickerOpen(false);
          setTimeout(() => qtyRef.current?.focus(), 40);
        };

        return (
          <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setPickerOpen(false)}>
            <div className="erp-modal" style={{ width: 'min(920px, 95vw)', maxWidth: '920px' }}>
              <div className="erp-modal-header">
                <h3 className="erp-panel-title">Fast Product & Customer Rate Picker (F2)</h3>
                <button type="button" className="erp-btn erp-btn-sm" onClick={() => setPickerOpen(false)}>
                  <X size={14} /> Esc
                </button>
              </div>
              <div className="erp-modal-body" style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <input
                    className="erp-input"
                    autoFocus
                    placeholder="Type product name, SKU, or HSN... (ArrowUp/Down + Enter)"
                    value={pickerQuery}
                    onChange={(e) => {
                      setPickerQuery(e.target.value);
                      setPickerIndex(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setPickerIndex((i) => Math.min(matches.length - 1, i + 1));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setPickerIndex((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter' && activeMatch) {
                        e.preventDefault();
                        chooseItem(activeMatch);
                      }
                    }}
                  />
                  <div style={{ maxHeight: 330, overflowY: 'auto', border: '1px solid var(--border-silver)', borderRadius: 10 }}>
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th>Product / SKU</th>
                          <th className="num">Rate</th>
                          <th className="num">Stock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {matches.map((it, idx) => {
                          const st =
                            valuation.find((v) => v.itemId === it.id && v.branchId === (branchId || branches[0]?.id))
                              ?.qtyOnHand ?? 0;
                          const isHi = idx === Math.min(pickerIndex, Math.max(0, matches.length - 1));
                          return (
                            <tr
                              key={it.id}
                              onMouseEnter={() => setPickerIndex(idx)}
                              onClick={() => chooseItem(it)}
                              style={{
                                cursor: 'pointer',
                                background: isHi ? '#eff6ff' : undefined,
                              }}
                            >
                              <td>
                                <div style={{ fontWeight: 600 }}>{it.name}</div>
                                <div className="muted mono" style={{ fontSize: '0.72rem' }}>
                                  {it.sku} · HSN {it.hsnCode ?? '—'} · {(it.gstRateBps / 100).toFixed(0)}% GST
                                </div>
                              </td>
                              <td className="num mono">
                                {it.sellingPricePaise ? formatInr(it.sellingPricePaise) : '₹320.00'}
                              </td>
                              <td className="num mono" style={{ color: st > 0 ? 'var(--ok-tx)' : 'var(--err-tx)', fontWeight: 600 }}>
                                {st} {it.baseUnit}
                              </td>
                            </tr>
                          );
                        })}
                        {matches.length === 0 && (
                          <tr>
                            <td colSpan={3} style={{ textAlign: 'center', padding: 20 }} className="muted">
                              No matching products.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Right-hand Item Specs & Customer Historical Price */}
                <div style={{ background: '#fafafa', border: '1px solid var(--border-silver)', borderRadius: 12, padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeMatch ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-1)' }}>
                        {activeMatch.name}
                      </div>
                      {activeMatch.imageUrls && activeMatch.imageUrls.length > 0 && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          {activeMatch.imageUrls.slice(0, 3).map((src, i) => (
                            <img
                              key={i}
                              src={src}
                              alt={`${activeMatch.name} ${i + 1}`}
                              style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-silver)' }}
                            />
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.78rem' }}>
                        <div><span className="muted">HSN:</span> <strong className="mono">{activeMatch.hsnCode ?? '—'}</strong></div>
                        <div><span className="muted">GST:</span> <strong className="mono">{(activeMatch.gstRateBps / 100).toFixed(0)}%</strong></div>
                        <div><span className="muted">MRP:</span> <strong className="mono">{activeMatch.mrpPaise ? formatInr(activeMatch.mrpPaise) : '—'}</strong></div>
                        <div><span className="muted">On Hand:</span> <strong className="mono">{activeStock} {activeMatch.baseUnit}</strong></div>
                      </div>
                      <div style={{ borderTop: '1px solid var(--border-silver)', paddingTop: 8 }}>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: 4 }}>
                          Party Historical Rates
                        </div>
                        {priceHistory && priceHistory.itemId === activeMatch.id && priceHistory.history.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem' }}>
                            {priceHistory.history.map((h, i) => (
                              <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span className="mono">{h.invoiceNumber} ({h.date})</span>
                                <strong className="mono">{formatInr(h.ratePaise)}</strong>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="muted" style={{ fontSize: '0.76rem' }}>
                            Standard Rate: {activeMatch.sellingPricePaise ? formatInr(activeMatch.sellingPricePaise) : '₹320.00'}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="erp-btn erp-btn-primary"
                        style={{ marginTop: 'auto' }}
                        onClick={() => chooseItem(activeMatch)}
                      >
                        Select Product (Enter)
                      </button>
                    </>
                  ) : (
                    <div className="muted">Highlight a product to see specs & party rate history.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
