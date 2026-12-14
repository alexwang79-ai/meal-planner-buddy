'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CalendarDays,
  ShoppingCart,
  Wallet,
  Camera,
  CheckSquare,
  Square,
  ExternalLink,
  X,
  Sun,
  Moon,
  ChefHat,
  RefreshCw,
} from 'lucide-react';
import { getPrepTypeStyle, HELPER_LANGUAGES, HelperLanguage } from '@/lib/constants';
import { HELPER_UI_STRINGS } from '@/lib/ai/translate';
import { formatSgd } from '@/lib/calculations';
import { useTheme } from '@/components/ThemeProvider';

interface HelperMeal {
  id: string;
  date: string;
  targetTime: string;
  mealSlot: string;
  prepType: string;
  targetPortions: number;
  notes: string;
  recipeId: string;
  recipeName: string;
  helperVideoUrl: string;
  helperSopNotes: string;
  translations: Record<string, { name: string; sop: string }>;
  scaledIngredients: { itemName: string; uom: string; scaledQty: number; sourceStore: string }[];
}

interface HelperGroceryItem {
  id: string;
  itemName: string;
  category: string;
  totalNeeded: number;
  inPantry: number;
  amountToBuy: number;
  uom: string;
  relatedRecipes: string;
  sourceStore: string;
  checkedOff: boolean;
}

interface HelperReceipt {
  id: string;
  receiptDate: string;
  storeName: string;
  photo1: string;
  receiptTotalSgd: number | null;
  helperStatus: 'reading' | 'logged' | 'retake';
}

interface HelperPayload {
  householdName: string;
  shoppingControl: { startDate: string; endDate: string; generalShoppingNotes: string };
  meals: HelperMeal[];
  groceryItems: HelperGroceryItem[];
  floatSummary: {
    totalTopUpsSgd: number;
    totalFloatSpendSgd: number;
    currentBalanceSgd: number;
    isLow: boolean;
  };
  receipts: HelperReceipt[];
}

export default function HelperPortalPage() {
  const params = useParams();
  const token = String(params?.token || '');
  const { theme, toggleTheme } = useTheme();

  const [lang, setLang] = useState<HelperLanguage>('en');
  const [activeTab, setActiveTab] = useState<'schedule' | 'shop' | 'cash'>('schedule');
  const [data, setData] = useState<HelperPayload | null>(null);
  const [notFound, setNotFound] = useState(false);

  // Selected meal cooking modal
  const [selectedMeal, setSelectedMeal] = useState<HelperMeal | null>(null);
  const [translatedView, setTranslatedView] = useState<{ name: string; sop: string } | null>(null);
  const [translating, setTranslating] = useState(false);

  // Upload Receipt modal
  const [addModal, setAddModal] = useState(false);
  const [photo1, setPhoto1] = useState<File | null>(null);
  const [photo2, setPhoto2] = useState<File | null>(null);
  const [photo3, setPhoto3] = useState<File | null>(null);
  const [helperNote, setHelperNote] = useState('');
  const [manualTotal, setManualTotal] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const t = HELPER_UI_STRINGS[lang];

  useEffect(() => {
    const saved = window.localStorage.getItem('mpb-helper-lang') as HelperLanguage | null;
    if (saved && ['en', 'tl', 'id'].includes(saved)) setLang(saved);
  }, []);

  const switchLang = (next: HelperLanguage) => {
    setLang(next);
    window.localStorage.setItem('mpb-helper-lang', next);
  };

  const loadPortal = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`/api/helper/${token}`);
    if (res.status === 404) {
      setNotFound(true);
      return;
    }
    if (res.ok) {
      setData(await res.json());
    }
  }, [token]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const openMealModal = async (meal: HelperMeal) => {
    setSelectedMeal(meal);
    if (lang === 'en') {
      setTranslatedView({ name: meal.recipeName, sop: meal.helperSopNotes });
      return;
    }
    if (meal.translations[lang]) {
      setTranslatedView(meal.translations[lang]);
      return;
    }
    setTranslatedView({ name: meal.recipeName, sop: meal.helperSopNotes });
    setTranslating(true);
    try {
      const res = await fetch(`/api/helper/${token}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipeId: meal.recipeId, language: lang }),
      });
      if (res.ok) {
        const tr = await res.json();
        setTranslatedView(tr);
        await loadPortal();
      }
    } finally {
      setTranslating(false);
    }
  };

  const toggleGroceryCheck = async (item: HelperGroceryItem) => {
    if (!data) return;
    const next = !item.checkedOff;
    setData({
      ...data,
      groceryItems: data.groceryItems.map((g) => (g.id === item.id ? { ...g, checkedOff: next } : g)),
    });
    await fetch(`/api/helper/${token}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groceryItemId: item.id, checkedOff: next }),
    });
  };

  const submitReceipt = async () => {
    setSubmitting(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('helperToken', token);
      if (photo1) fd.append('photo1', photo1);
      if (photo2) fd.append('photo2', photo2);
      if (photo3) fd.append('photo3', photo3);
      fd.append('helperNote', helperNote);
      if (!photo1 && manualTotal) fd.append('receiptTotalSgd', manualTotal);

      const res = await fetch('/api/receipts', { method: 'POST', body: fd });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Could not save receipt.');

      setAddModal(false);
      setPhoto1(null);
      setPhoto2(null);
      setPhoto3(null);
      setHelperNote('');
      setManualTotal('');
      await loadPortal();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const mealsGroupedByDateDesc = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, HelperMeal[]>();
    for (const m of data.meals) {
      const arr = map.get(m.date) || [];
      arr.push(m);
      map.set(m.date, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [data]);

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="surface-card p-6 max-w-sm space-y-2">
          <h1 className="text-lg font-bold">Invalid Helper Link</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Please ask the household owner for an updated Helper Portal link or QR code.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col max-w-2xl mx-auto">
      {/* Clean Dedicated Helper Header with EN | TL | ID Switcher */}
      <header
        className="sticky top-0 z-30 px-4 py-3 border-b flex items-center justify-between gap-2 backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0">
          <div className="font-bold text-sm truncate">{t.portalTitle}</div>
          <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
            {data?.householdName || 'Loading...'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="inline-flex p-0.5 rounded-lg border"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          >
            {HELPER_LANGUAGES.map((l) => (
              <button
                key={l.code}
                onClick={() => switchLang(l.code)}
                className="px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer"
                style={
                  lang === l.code
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {l.label}
              </button>
            ))}
          </div>
          <button onClick={toggleTheme} className="p-2 rounded-lg btn-ghost cursor-pointer" aria-label="Toggle theme">
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 py-4 pb-24 space-y-4">
        {/* TAB 1: MEAL SCHEDULE (Sorted Date Descending so all upcoming dates are visible at top) */}
        {activeTab === 'schedule' ? (
          <div className="space-y-3">
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {t.sortedLatestFirst}
            </p>
            {mealsGroupedByDateDesc.length === 0 ? (
              <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                {t.noMeals}
              </div>
            ) : (
              mealsGroupedByDateDesc.map(([dateStr, list]) => (
                <div key={dateStr} className="surface-card p-4 space-y-2.5">
                  <div className="text-sm font-bold pb-2 border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}>
                    {dateStr}
                  </div>
                  <div className="space-y-2">
                    {list.map((meal) => {
                      const localizedTitle =
                        lang !== 'en' && meal.translations[lang]
                          ? meal.translations[lang].name
                          : meal.recipeName;
                      const ptStyle = getPrepTypeStyle(meal.prepType);
                      return (
                        <button
                          key={meal.id}
                          onClick={() => openMealModal(meal)}
                          className="w-full surface-subtle p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                          style={{ borderLeft: `3px solid ${ptStyle.dot}` }}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                              <span style={{ color: 'var(--accent)' }}>{meal.mealSlot}</span>
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border"
                                style={{
                                  backgroundColor: ptStyle.bg,
                                  color: ptStyle.text,
                                  borderColor: ptStyle.border,
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ptStyle.dot }} />
                                {meal.prepType}
                              </span>
                            </div>
                            <div className="font-bold text-sm mt-1">{localizedTitle}</div>
                            {meal.notes ? (
                              <div className="text-xs mt-1" style={{ color: 'var(--amber)' }}>
                                {meal.notes}
                              </div>
                            ) : null}
                          </div>
                          <span
                            className="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 tabular-nums"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {meal.targetPortions} {t.portions}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* TAB 2: SHOPPING LIST (Exact Grocery Engine Output + Check Off) */}
        {activeTab === 'shop' ? (
          <div className="space-y-3">
            {data?.shoppingControl.startDate ? (
              <div className="surface-card p-3.5 space-y-1 text-xs">
                <div className="font-semibold" style={{ color: 'var(--accent)' }}>
                  {t.shoppingWindow}: {data.shoppingControl.startDate} → {data.shoppingControl.endDate}
                </div>
                {data.shoppingControl.generalShoppingNotes ? (
                  <div style={{ color: 'var(--text-secondary)' }}>
                    {t.shoppingNotes}: {data.shoppingControl.generalShoppingNotes}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="surface-card p-4 space-y-2">
              {!data || data.groceryItems.length === 0 ? (
                <div className="py-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {t.noShoppingItems}
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {data.groceryItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => toggleGroceryCheck(item)}
                      className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        opacity: item.checkedOff ? 0.45 : 1,
                      }}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {item.checkedOff ? (
                          <CheckSquare className="w-6 h-6 shrink-0" style={{ color: 'var(--emerald)' }} />
                        ) : (
                          <Square className="w-6 h-6 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        )}
                        <div className="min-w-0">
                          <div className={`text-sm font-semibold ${item.checkedOff ? 'line-through' : ''}`}>
                            {item.itemName}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                            {item.sourceStore || item.category}
                            {item.relatedRecipes ? ` · ${item.relatedRecipes}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-base font-bold" style={{ color: 'var(--accent)' }}>
                          {item.amountToBuy} {item.uom}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* TAB 3: CASH FLOAT & RECEIPTS */}
        {activeTab === 'cash' ? (
          <div className="space-y-4">
            <div className="surface-card p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  {t.cashFloatBalance}
                </div>
                <div
                  className="text-4xl font-extrabold tabular-nums"
                  style={{ color: data?.floatSummary.isLow ? 'var(--rose)' : 'var(--emerald)' }}
                >
                  {formatSgd(data?.floatSummary.currentBalanceSgd ?? 0)}
                </div>
                <div
                  className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-full mt-1"
                  style={{
                    backgroundColor: data?.floatSummary.isLow ? 'rgba(244,63,94,0.16)' : 'rgba(16,185,129,0.16)',
                    color: data?.floatSummary.isLow ? 'var(--rose)' : 'var(--emerald)',
                  }}
                >
                  {data?.floatSummary.isLow ? t.lowBalance : t.healthy}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="surface-subtle p-2.5">
                  <div style={{ color: 'var(--text-muted)' }}>{t.totalGiven}</div>
                  <div className="font-bold text-sm mt-0.5">{formatSgd(data?.floatSummary.totalTopUpsSgd ?? 0)}</div>
                </div>
                <div className="surface-subtle p-2.5">
                  <div style={{ color: 'var(--text-muted)' }}>{t.totalSpent}</div>
                  <div className="font-bold text-sm mt-0.5">{formatSgd(data?.floatSummary.totalFloatSpendSgd ?? 0)}</div>
                </div>
              </div>

              <button
                onClick={() => setAddModal(true)}
                className="w-full py-3.5 text-base btn-primary flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-5 h-5" />
                {t.addReceiptBtn}
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider px-1" style={{ color: 'var(--text-secondary)' }}>
                {t.recentReceipts}
              </div>
              {!data || data.receipts.length === 0 ? (
                <div className="surface-card p-6 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {t.noReceipts}
                </div>
              ) : (
                data.receipts.map((r) => (
                  <div key={r.id} className="surface-card p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {r.photo1 ? (
                        <img
                          src={`/api/uploads/${r.photo1}`}
                          alt="Receipt"
                          className="w-10 h-12 object-cover rounded-lg border shrink-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        />
                      ) : null}
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{r.storeName}</div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {r.receiptDate || 'Today'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {r.helperStatus === 'logged' ? (
                        <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                          ✅ {t.statusLogged} ({formatSgd(r.receiptTotalSgd)})
                        </span>
                      ) : r.helperStatus === 'retake' ? (
                        <span className="text-xs font-bold" style={{ color: 'var(--rose)' }}>
                          ⚠️ {t.statusRetake}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                          ⏳ {t.statusReading}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </main>

      {/* Dedicated 3-Tab Helper Bottom Navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 border-t px-2 py-2 flex items-center justify-around max-w-2xl mx-auto"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        {[
          { key: 'schedule', label: t.tabSchedule, icon: CalendarDays },
          { key: 'shop', label: t.tabShop, icon: ShoppingCart },
          { key: 'cash', label: t.tabCash, icon: Wallet },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key as typeof activeTab)}
              className="flex flex-col items-center py-1 px-4 rounded-xl cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold mt-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* MEAL SOP MODAL (With Cached Tagalog / Bahasa Translation) */}
      {selectedMeal ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  <span style={{ color: 'var(--accent)' }}>
                    {selectedMeal.date} · {selectedMeal.mealSlot}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px]"
                    style={{
                      backgroundColor: getPrepTypeStyle(selectedMeal.prepType).bg,
                      color: getPrepTypeStyle(selectedMeal.prepType).text,
                      borderColor: getPrepTypeStyle(selectedMeal.prepType).border,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: getPrepTypeStyle(selectedMeal.prepType).dot }}
                    />
                    {selectedMeal.prepType}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    · {selectedMeal.targetPortions} {t.portions}
                  </span>
                </div>
                <h2 className="text-lg font-bold mt-1">
                  {translatedView?.name || selectedMeal.recipeName}
                </h2>
              </div>
              <button onClick={() => setSelectedMeal(null)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedMeal.helperVideoUrl ? (
              <a
                href={selectedMeal.helperVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-bold btn-primary"
              >
                <ExternalLink className="w-4 h-4" />
                {t.watchVideo}
              </a>
            ) : null}

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                {t.scaledIngredients}
              </div>
              <div className="surface-subtle divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {selectedMeal.scaledIngredients.map((ing, idx) => (
                  <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                    <span>{ing.itemName}</span>
                    <span className="font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {ing.scaledQty} {ing.uom}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <ChefHat className="w-3.5 h-3.5" />
                {t.cookingSteps}
              </div>
              {translating ? (
                <div className="surface-subtle p-4 text-xs flex items-center gap-2" style={{ color: 'var(--accent)' }}>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  {t.translating}
                </div>
              ) : (
                <pre className="surface-subtle p-4 text-sm whitespace-pre-wrap font-sans leading-relaxed">
                  {translatedView?.sop || selectedMeal.helperSopNotes || '—'}
                </pre>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* HELPER ADD RECEIPT / WET MARKET CASH MODAL */}
      {addModal ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{t.addReceiptBtn}</h2>
              <button onClick={() => setAddModal(false)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {uploadError ? (
              <div className="text-xs p-2.5 rounded-lg" style={{ backgroundColor: 'rgba(244,63,94,0.12)', color: 'var(--rose)' }}>
                {uploadError}
              </div>
            ) : null}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">{t.photo1Label}</label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setPhoto1(e.target.files?.[0] || null)}
                  className="input-field"
                />
              </div>

              {photo1 ? (
                <div>
                  <label className="block font-semibold mb-1">{t.photo2Label}</label>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => setPhoto2(e.target.files?.[0] || null)}
                    className="input-field"
                  />
                </div>
              ) : null}

              {photo2 ? (
                <div>
                  <label className="block font-semibold mb-1">{t.photo3Label}</label>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => setPhoto3(e.target.files?.[0] || null)}
                    className="input-field"
                  />
                </div>
              ) : null}

              {/* Auto-hides price box when a photo is snapped — appears cleanly for wet market runs! */}
              {!photo1 ? (
                <div>
                  <label className="block font-semibold mb-1">{t.totalPaidLabel}</label>
                  <input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="e.g. 18.00"
                    value={manualTotal}
                    onChange={(e) => setManualTotal(e.target.value)}
                    className="input-field text-base tabular-nums"
                  />
                </div>
              ) : null}

              <div>
                <label className="block font-semibold mb-1">{t.noteLabel}</label>
                <textarea
                  rows={2}
                  value={helperNote}
                  onChange={(e) => setHelperNote(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <button
              onClick={submitReceipt}
              disabled={submitting}
              className="w-full py-3.5 text-sm btn-primary cursor-pointer disabled:opacity-50"
            >
              {submitting ? t.submitting : t.submitReceipt}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
