'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  Plus,
  Camera,
  Check,
  X,
  Trash2,
  AlertTriangle,
  TrendingUp,
  Package,
  Tag,
} from 'lucide-react';
import { PAYMENT_SOURCES } from '@/lib/constants';
import { formatSgd, getTodaySgDate } from '@/lib/calculations';

interface IngredientOpt {
  id: string;
  code: string;
  itemName: string;
  defaultUom: string;
}

interface LineItem {
  id: string;
  receiptId: string;
  rawReceiptText: string;
  itemClassification: string;
  ingredientId: string | null;
  rawQty: number;
  rawUom: string;
  baseQty: number | null;
  lineTotalSgd: number;
  matchSource: string;
  confidence: number;
  reviewStatus: string;
  reviewReason: string;
  ingredient: IngredientOpt | null;
}

interface ReceiptItem {
  id: string;
  code: string;
  receiptDate: string;
  storeName: string;
  photo1: string;
  photo2: string;
  photo3: string;
  helperNote: string;
  paymentSource: string;
  subtotalSgd: number | null;
  discountVoucherSgd: number;
  receiptTotalSgd: number | null;
  scanStatus: string;
  scanNotes: string;
  flaggedItemCount: number;
  lineItems: LineItem[];
}

interface FloatSummary {
  totalTopUpsSgd: number;
  totalFloatSpendSgd: number;
  currentBalanceSgd: number;
  lowFloatThresholdSgd: number;
  isLow: boolean;
  floatStatus: string;
  lastReceiptDate: string;
  needsReviewCount: number;
}

interface TopUp {
  id: string;
  date: string;
  amountSgd: number;
  method: string;
  notes: string;
}

interface PriceHistoryRow {
  id: string;
  date: string;
  storeName: string;
  itemName: string;
  baseQty: number;
  baseUom: string;
  lineTotalSgd: number;
  paidUnitCostSgd: number;
  currentMasterCostSgd: number;
  driftPct: number;
  rollingAvg3Sgd: number;
  applyToMaster: string;
}

interface AliasRow {
  id: string;
  normalizedRawKey: string;
  itemClassification: string;
  defaultPackBaseQty: number | null;
  defaultBaseUom: string;
  timesMatched: number;
  ingredient: IngredientOpt | null;
}

interface PantryRow {
  id: string;
  currentQty: number;
  uom: string;
  status: string;
  lastUpdated: string;
  ingredient: IngredientOpt;
}

export default function BudgetPage() {
  const [subtab, setSubtab] = useState<'review' | 'receipts' | 'float' | 'drift' | 'pantry'>('review');
  const [floatSummary, setFloatSummary] = useState<FloatSummary | null>(null);
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [topUps, setTopUps] = useState<TopUp[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryRow[]>([]);
  const [aliases, setAliases] = useState<AliasRow[]>([]);
  const [pantry, setPantry] = useState<PantryRow[]>([]);
  const [ingredients, setIngredients] = useState<IngredientOpt[]>([]);

  // Review edits state keyed by lineItemId
  const [lineEdits, setLineEdits] = useState<Record<string, { ingredientId: string; baseQty: string }>>({});

  // Top-up modal
  const [topUpModal, setTopUpModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('200');
  const [topUpMethod, setTopUpMethod] = useState('Cash');
  const [topUpDate, setTopUpDate] = useState(getTodaySgDate());
  const [topUpNotes, setTopUpNotes] = useState('');

  // Upload Receipt modal
  const [uploadModal, setUploadModal] = useState(false);
  const [photo1, setPhoto1] = useState<File | null>(null);
  const [photo2, setPhoto2] = useState<File | null>(null);
  const [photo3, setPhoto3] = useState<File | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [manualTotal, setManualTotal] = useState('');
  const [paySource, setPaySource] = useState('Helper_Float');
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  const loadAll = useCallback(async () => {
    const [bRes, iRes] = await Promise.all([fetch('/api/receipts'), fetch('/api/ingredients')]);
    if (bRes.ok) {
      const d = await bRes.json();
      setFloatSummary(d.floatSummary || null);
      setReceipts(d.receipts || []);
      setTopUps(d.topUps || []);
      setPriceHistory(d.priceHistory || []);
      setAliases(d.aliases || []);
      setPantry(d.pantryInventory || []);

      const initEdits: Record<string, { ingredientId: string; baseQty: string }> = {};
      for (const r of d.receipts || []) {
        for (const li of r.lineItems || []) {
          if (li.reviewStatus === 'Needs_Review') {
            initEdits[li.id] = {
              ingredientId: li.ingredientId || '',
              baseQty: li.baseQty ? String(li.baseQty) : '',
            };
          }
        }
      }
      setLineEdits(initEdits);
    }
    if (iRes.ok) {
      const d = await iRes.json();
      setIngredients(d.ingredients || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const flaggedItems = receipts
    .filter((r) => r.scanStatus !== 'Deleted')
    .flatMap((r) =>
      r.lineItems
        .filter((li) => li.reviewStatus === 'Needs_Review')
        .map((li) => ({ ...li, storeName: r.storeName, receiptDate: r.receiptDate }))
    );

  const handleApproveItem = async (li: LineItem) => {
    const edit = lineEdits[li.id];
    const ingId = edit?.ingredientId || li.ingredientId || '';
    const qty = Number(edit?.baseQty || li.baseQty || 0);
    if (!ingId || qty <= 0) return;

    await fetch(`/api/receipts/line-items/${li.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemClassification: 'Meal_Ingredient',
        ingredientId: ingId,
        baseQty: qty,
        reviewStatus: 'Approved',
        saveAsAlias: true,
      }),
    });
    await loadAll();
  };

  const handleMarkNonMeal = async (li: LineItem) => {
    await fetch(`/api/receipts/line-items/${li.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemClassification: 'Non_Meal',
        ingredientId: null,
        baseQty: null,
        reviewStatus: 'Ignored',
        saveAsAlias: true,
      }),
    });
    await loadAll();
  };

  const handleDeleteReceipt = async (id: string) => {
    if (!window.confirm('Delete this receipt and refund/roll back its float, price history, and inventory entries?')) {
      return;
    }
    await fetch(`/api/receipts/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleRecordTopUp = async () => {
    const amt = Number(topUpAmount);
    if (!amt || amt <= 0) return;
    await fetch('/api/float', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amountSgd: amt,
        method: topUpMethod,
        date: topUpDate,
        notes: topUpNotes,
      }),
    });
    setTopUpModal(false);
    setTopUpNotes('');
    await loadAll();
  };

  const handleApplyBaseline = async (id: string, mode: 'Apply_Latest' | 'Apply_Rolling_Avg') => {
    await fetch(`/api/price-history/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    await loadAll();
  };

  const handleUploadReceipt = async () => {
    setUploading(true);
    setUploadErr('');
    try {
      const fd = new FormData();
      if (photo1) fd.append('photo1', photo1);
      if (photo2) fd.append('photo2', photo2);
      if (photo3) fd.append('photo3', photo3);
      fd.append('helperNote', noteInput);
      fd.append('paymentSource', paySource);
      if (!photo1 && manualTotal) fd.append('receiptTotalSgd', manualTotal);

      const res = await fetch('/api/receipts', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');

      setUploadModal(false);
      setPhoto1(null);
      setPhoto2(null);
      setPhoto3(null);
      setNoteInput('');
      setManualTotal('');
      await loadAll();
    } catch (err) {
      setUploadErr((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hero Cash Float Balance Card */}
      <div className="surface-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            <Wallet className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            Helper Cash Float Balance
          </div>
          <div className="flex items-baseline gap-3">
            <span
              className="text-3xl font-extrabold tabular-nums"
              style={{ color: floatSummary?.isLow ? 'var(--rose)' : 'var(--emerald)' }}
            >
              {formatSgd(floatSummary?.currentBalanceSgd ?? 0)}
            </span>
            <span
              className="text-xs font-bold px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: floatSummary?.isLow ? 'rgba(244,63,94,0.16)' : 'rgba(16,185,129,0.16)',
                color: floatSummary?.isLow ? 'var(--rose)' : 'var(--emerald)',
              }}
            >
              {floatSummary?.floatStatus || 'Healthy'}
            </span>
          </div>
          <div className="text-xs tabular-nums flex flex-wrap gap-3 pt-1" style={{ color: 'var(--text-secondary)' }}>
            <span>Given: {formatSgd(floatSummary?.totalTopUpsSgd ?? 0)}</span>
            <span>Spent: {formatSgd(floatSummary?.totalFloatSpendSgd ?? 0)}</span>
            <span>Threshold: {formatSgd(floatSummary?.lowFloatThresholdSgd ?? 50)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTopUpModal(true)}
            className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold btn-ghost inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Top Up Float
          </button>
          <button
            onClick={() => setUploadModal(true)}
            className="px-3.5 py-2.5 text-xs sm:text-sm btn-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Add Receipt
          </button>
        </div>
      </div>

      {/* Subtabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { key: 'review', label: `Needs Review (${flaggedItems.length})` },
          { key: 'receipts', label: `Receipts (${receipts.filter((r) => r.scanStatus !== 'Deleted').length})` },
          { key: 'float', label: `Top-Ups (${topUps.length})` },
          { key: 'drift', label: `Price Drift (${priceHistory.length})` },
          { key: 'pantry', label: `Aliases & Pantry (${pantry.length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setSubtab(t.key as typeof subtab)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
            style={
              subtab === t.key
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                : {
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: NEEDS REVIEW QUEUE */}
      {subtab === 'review' ? (
        <div className="space-y-3">
          {flaggedItems.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              All caught up! Zero line items waiting for review.
            </div>
          ) : (
            flaggedItems.map((li) => {
              const edit = lineEdits[li.id] || { ingredientId: li.ingredientId || '', baseQty: '' };
              const chosenIng = ingredients.find((i) => i.id === edit.ingredientId);
              return (
                <div key={li.id} className="surface-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {li.storeName} · {li.receiptDate}
                      </div>
                      <div className="font-bold text-sm mt-0.5">{li.rawReceiptText}</div>
                      <div className="text-xs flex items-center gap-1 mt-1" style={{ color: 'var(--amber)' }}>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {li.reviewReason || 'Please verify ingredient & weight'}
                      </div>
                    </div>
                    <span className="font-bold text-sm tabular-nums" style={{ color: 'var(--emerald)' }}>
                      {formatSgd(li.lineTotalSgd)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={edit.ingredientId}
                      onChange={(e) =>
                        setLineEdits((prev) => ({
                          ...prev,
                          [li.id]: { ...edit, ingredientId: e.target.value },
                        }))
                      }
                      className="input-field sm:col-span-2 text-xs"
                    >
                      <option value="">Select Master Ingredient...</option>
                      {ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.code} — {i.itemName} ({i.defaultUom})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="1"
                      placeholder={`Base Qty (${chosenIng?.defaultUom || 'g/ml/pc'})`}
                      value={edit.baseQty}
                      onChange={(e) =>
                        setLineEdits((prev) => ({
                          ...prev,
                          [li.id]: { ...edit, baseQty: e.target.value },
                        }))
                      }
                      className="input-field text-xs tabular-nums"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleApproveItem(li)}
                      disabled={!edit.ingredientId || Number(edit.baseQty) <= 0}
                      className="flex-1 py-2 text-xs btn-primary inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve & Learn SKU
                    </button>
                    <button
                      onClick={() => handleMarkNonMeal(li)}
                      className="px-3.5 py-2 text-xs font-semibold btn-ghost cursor-pointer"
                    >
                      Mark Non-Meal & Learn
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 2: ALL RECEIPTS */}
      {subtab === 'receipts' ? (
        <div className="space-y-3">
          {receipts.filter((r) => r.scanStatus !== 'Deleted').length === 0 ? (
            <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              No receipts uploaded yet.
            </div>
          ) : (
            receipts
              .filter((r) => r.scanStatus !== 'Deleted')
              .map((r) => (
                <div key={r.id} className="surface-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {r.photo1 ? (
                        <a href={`/api/uploads/${r.photo1}`} target="_blank" rel="noreferrer">
                          <img
                            src={`/api/uploads/${r.photo1}`}
                            alt="Receipt"
                            className="w-12 h-16 object-cover rounded-lg border"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          />
                        </a>
                      ) : null}
                      <div>
                        <div className="font-bold text-sm">{r.storeName || 'New Receipt'}</div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {r.receiptDate} · {r.paymentSource} · {r.scanStatus}
                        </div>
                        {r.scanNotes ? (
                          <div className="text-[11px] mt-1" style={{ color: 'var(--amber)' }}>
                            {r.scanNotes}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <div className="text-base font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                        {formatSgd(r.receiptTotalSgd)}
                      </div>
                      <button
                        onClick={() => handleDeleteReceipt(r.id)}
                        className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                        style={{ color: 'var(--rose)' }}
                        title="Delete & Refund"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {r.lineItems.length > 0 ? (
                    <div className="surface-subtle p-2.5 divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                      {r.lineItems.map((li) => (
                        <div key={li.id} className="py-1.5 flex items-center justify-between gap-2">
                          <span className="truncate">
                            {li.rawReceiptText}{' '}
                            {li.ingredient ? (
                              <span style={{ color: 'var(--accent)' }}>→ {li.ingredient.itemName}</span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>({li.itemClassification})</span>
                            )}
                          </span>
                          <span className="tabular-nums font-semibold shrink-0">{formatSgd(li.lineTotalSgd)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
          )}
        </div>
      ) : null}

      {/* TAB 3: CASH TOP-UPS */}
      {subtab === 'float' ? (
        <div className="surface-card divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {topUps.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              No top-ups logged yet. Click &quot;Top Up Float&quot; to record an Opening Balance or cash advance.
            </div>
          ) : (
            topUps.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm">{t.method}</div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {t.date} {t.notes ? `· ${t.notes}` : ''}
                  </div>
                </div>
                <span className="text-base font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                  +{formatSgd(t.amountSgd)}
                </span>
              </div>
            ))
          )}
        </div>
      ) : null}

      {/* TAB 4: PRICE DRIFT */}
      {subtab === 'drift' ? (
        <div className="space-y-2.5">
          {priceHistory.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              Verified receipt prices will automatically appear here with live drift vs. Master Ingredients.
            </div>
          ) : (
            priceHistory.map((p) => {
              const highDrift = Math.abs(p.driftPct) >= 0.1;
              return (
                <div key={p.id} className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4" style={{ color: highDrift ? 'var(--amber)' : 'var(--accent)' }} />
                      <span className="font-bold text-sm">{p.itemName}</span>
                      <span
                        className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: highDrift ? 'rgba(245,158,11,0.16)' : 'var(--bg-subtle)',
                          color: highDrift ? 'var(--amber)' : 'var(--text-secondary)',
                        }}
                      >
                        {p.driftPct >= 0 ? '+' : ''}
                        {(p.driftPct * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {p.date} · {p.storeName} · Paid {formatSgd(p.paidUnitCostSgd, 4)}/{p.baseUom} vs Master{' '}
                      {formatSgd(p.currentMasterCostSgd, 4)} (3-run avg: {formatSgd(p.rollingAvg3Sgd, 4)})
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.applyToMaster === 'Applied' ? (
                      <span className="text-xs font-semibold" style={{ color: 'var(--emerald)' }}>
                        ✓ Applied to Master
                      </span>
                    ) : (
                      <>
                        <button
                          onClick={() => handleApplyBaseline(p.id, 'Apply_Latest')}
                          className="px-3 py-1.5 text-xs btn-primary cursor-pointer"
                        >
                          Use Latest
                        </button>
                        <button
                          onClick={() => handleApplyBaseline(p.id, 'Apply_Rolling_Avg')}
                          className="px-3 py-1.5 text-xs font-semibold btn-ghost cursor-pointer"
                        >
                          Use 3-Run Avg
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 5: ALIASES & PANTRY INFLOW */}
      {subtab === 'pantry' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-card p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Package className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Pantry Inventory Inflow ({pantry.length})
            </div>
            {pantry.length === 0 ? (
              <p className="text-xs py-4" style={{ color: 'var(--text-secondary)' }}>
                Verified receipt quantities accumulate here from Day 1.
              </p>
            ) : (
              <div className="divide-y text-xs sm:text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
                {pantry.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between">
                    <span>{p.ingredient.itemName}</span>
                    <span className="font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                      {p.currentQty} {p.uom}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Tag className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              Learned Supermarket SKUs ({aliases.length})
            </div>
            {aliases.length === 0 ? (
              <p className="text-xs py-4" style={{ color: 'var(--text-secondary)' }}>
                Items you approve or mark Non-Meal are memorized here forever.
              </p>
            ) : (
              <div className="divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                {aliases.map((a) => (
                  <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{a.normalizedRawKey}</div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        {a.itemClassification === 'Non_Meal'
                          ? 'Non-Meal (Ignore)'
                          : `${a.ingredient?.itemName || ''} ${a.defaultPackBaseQty ? `(${a.defaultPackBaseQty}${a.defaultBaseUom}/pk)` : ''}`}
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0" style={{ color: 'var(--accent)' }}>
                      {a.timesMatched}x
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TOP UP MODAL */}
      {topUpModal ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Record Cash Float Top-Up</h2>
              <button onClick={() => setTopUpModal(false)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <div>
                <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Amount (SGD $)</label>
                <input
                  type="number"
                  step="0.01"
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  className="input-field tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Method</label>
                  <select value={topUpMethod} onChange={(e) => setTopUpMethod(e.target.value)} className="input-field">
                    <option value="Cash">Cash</option>
                    <option value="PayNow">PayNow</option>
                    <option value="Opening_Balance">Opening Balance</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Date</label>
                  <input type="date" value={topUpDate} onChange={(e) => setTopUpDate(e.target.value)} className="input-field" />
                </div>
              </div>
              <input
                type="text"
                placeholder="Optional note (e.g. Weekly cash advance)..."
                value={topUpNotes}
                onChange={(e) => setTopUpNotes(e.target.value)}
                className="input-field"
              />
            </div>
            <button onClick={handleRecordTopUp} className="w-full py-2.5 text-sm btn-primary cursor-pointer">
              Save Top-Up
            </button>
          </div>
        </div>
      ) : null}

      {/* UPLOAD RECEIPT MODAL (OWNER) */}
      {uploadModal ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Upload Grocery Receipt</h2>
              <button onClick={() => setUploadModal(false)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {uploadErr ? (
              <div className="text-xs p-2.5 rounded-lg" style={{ backgroundColor: 'rgba(244,63,94,0.12)', color: 'var(--rose)' }}>
                {uploadErr}
              </div>
            ) : null}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Payment Source</label>
                <select value={paySource} onChange={(e) => setPaySource(e.target.value)} className="input-field">
                  {PAYMENT_SOURCES.map((ps) => (
                    <option key={ps} value={ps}>{ps}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Receipt Photo 1</label>
                <input type="file" accept="image/*" onChange={(e) => setPhoto1(e.target.files?.[0] || null)} className="input-field" />
              </div>
              {photo1 ? (
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Receipt Photo 2 (Optional — long receipt)</label>
                  <input type="file" accept="image/*" onChange={(e) => setPhoto2(e.target.files?.[0] || null)} className="input-field" />
                </div>
              ) : null}
              {photo2 ? (
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Receipt Photo 3 (Optional)</label>
                  <input type="file" accept="image/*" onChange={(e) => setPhoto3(e.target.files?.[0] || null)} className="input-field" />
                </div>
              ) : null}
              {!photo1 ? (
                <div>
                  <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Total Paid (SGD $) — if no receipt photo</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 18.50"
                    value={manualTotal}
                    onChange={(e) => setManualTotal(e.target.value)}
                    className="input-field tabular-nums"
                  />
                </div>
              ) : null}
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Note (Optional — wet market items)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Wet market: kampong chicken 1.2kg $15.60, bok choy $2.50"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
            <button
              onClick={handleUploadReceipt}
              disabled={uploading}
              className="w-full py-2.5 text-sm btn-primary cursor-pointer disabled:opacity-50"
            >
              {uploading ? 'Scanning with Gemini Vision...' : 'Scan & Log Receipt'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
