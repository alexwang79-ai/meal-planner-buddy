'use client';

import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Send,
  Link2,
  Check,
  Plus,
  RefreshCw,
  CalendarPlus,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { MEAL_SLOTS, PREP_TYPES } from '@/lib/constants';
import { formatSgd, getTodaySgDate } from '@/lib/calculations';
import type { MissingIngredientProposal, SousChefRecipeDraft } from '@/lib/ai/sousChef';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface IngredientOption {
  id: string;
  code: string;
  itemName: string;
  defaultUom: string;
  estUnitCostSgd: number;
}

export default function SousChefPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: "Hey! I’m your Sous-Chef AI Buddy — loaded with your household health profile and live Master Ingredient Catalog.\n\nType a dish idea or paste a YouTube / recipe webpage link below. If a recipe calls for an ingredient not in your catalog, I’ll pause and ask whether you want to substitute with an existing item or add it!",
    },
  ]);
  const [promptInput, setPromptInput] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [missingList, setMissingList] = useState<MissingIngredientProposal[]>([]);
  const [decisions, setDecisions] = useState<Record<string, { action: 'sub' | 'add'; subCode: string }>>({});
  const [draft, setDraft] = useState<SousChefRecipeDraft | null>(null);
  const [catalog, setCatalog] = useState<IngredientOption[]>([]);

  // Save & optional Schedule state
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [alsoSchedule, setAlsoSchedule] = useState(false);
  const [schedDate, setSchedDate] = useState(getTodaySgDate());
  const [schedSlot, setSchedSlot] = useState('Dinner');
  const [schedPrep, setSchedPrep] = useState('Fresh Cook');
  const [schedPortions, setSchedPortions] = useState(2);

  useEffect(() => {
    fetch('/api/ingredients')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ingredients) setCatalog(d.ingredients);
      })
      .catch(() => {});
  }, []);

  const sendMessage = async (customText?: string) => {
    const text = (customText ?? promptInput).trim();
    const url = sourceUrl.trim();
    if (!text && !url) return;

    setError('');
    setSavedNotice('');
    const userDisplay = url && text ? `${text}\n🔗 ${url}` : url ? `Adapt recipe from: ${url}` : text;
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', text: userDisplay }];
    setMessages(nextHistory);
    if (!customText) setPromptInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/sous-chef', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.filter((_, idx) => idx > 0), // skip static greeting
          sourceUrl: url || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sous-Chef request failed.');

      setMessages((prev) => [...prev, { role: 'model', text: data.assistantMessage || 'Here is your updated draft!' }]);
      if (data.recipeDraft) setDraft(data.recipeDraft);

      const missing: MissingIngredientProposal[] = Array.isArray(data.missingIngredients)
        ? data.missingIngredients
        : [];
      setMissingList(missing);

      const initDecisions: Record<string, { action: 'sub' | 'add'; subCode: string }> = {};
      for (const m of missing) {
        initDecisions[m.rawName] = {
          action: m.suggestedSubstituteCode ? 'sub' : 'add',
          subCode: m.suggestedSubstituteCode || (catalog[0]?.code ?? ''),
        };
      }
      setDecisions(initDecisions);
      if (url) setSourceUrl('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmIngredientDecisions = async () => {
    const summaryLines = missingList.map((m) => {
      const dec = decisions[m.rawName];
      if (dec?.action === 'sub' && dec.subCode) {
        const matched = catalog.find((c) => c.code === dec.subCode);
        return `- For "${m.rawName}": SUBSTITUTE with existing ingredient ${dec.subCode} (${matched?.itemName || m.suggestedSubstituteName || ''}).`;
      }
      return `- For "${m.rawName}": ADD NEW ingredient "${m.proposedNewItemName}" (${m.proposedCategory}, ${m.proposedDefaultUom}, ${m.proposedSourceStore}, $${m.proposedEstUnitCostSgd}/${m.proposedDefaultUom}).`;
    });

    const reply = `Here are my ingredient choices — please finalize the recipe with mode="recipe_ready":\n${summaryLines.join('\n')}`;
    setMissingList([]);
    await sendMessage(reply);
  };

  const handleSaveRecipe = async () => {
    if (!draft) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/sous-chef', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipeDraft: draft,
          schedule: alsoSchedule
            ? {
                date: schedDate,
                mealSlot: schedSlot,
                prepType: schedPrep,
                targetPortions: schedPortions,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save recipe.');

      const addedText =
        data.createdNewIngredients?.length > 0
          ? ` (+ added ${data.createdNewIngredients.length} new Master Ingredient(s))`
          : '';
      setSavedNotice(
        `Saved "${data.recipe.name}" (${data.recipe.code}) to Recipe Vault${addedText}${alsoSchedule ? ` & scheduled on ${schedDate} (${schedSlot})` : ''}!`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const estimatedDraftCost = draft
    ? draft.ingredients.reduce((sum, ing) => {
        const found = catalog.find((c) => c.code.toUpperCase() === ing.ingredientCode.toUpperCase());
        const unitCost = found ? found.estUnitCostSgd : ing.estUnitCostSgd || 0;
        return sum + ing.qtyPerBasePortion * unitCost;
      }, 0)
    : 0;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Sous-Chef AI Buddy</h1>
        </div>
        <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
          Create or adapt recipes from a prompt, YouTube link, or webpage — then inject straight into your vault.
        </p>
      </div>

      {error ? (
        <div
          className="p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2"
          style={{ borderColor: 'var(--rose)', backgroundColor: 'rgba(244,63,94,0.1)', color: 'var(--rose)' }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      ) : null}

      {savedNotice ? (
        <div
          className="p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2"
          style={{ borderColor: 'var(--emerald)', backgroundColor: 'rgba(16,185,129,0.12)', color: 'var(--emerald)' }}
        >
          <Check className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{savedNotice}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Chat + Ingredient Decision Cards */}
        <div className="lg:col-span-7 surface-card p-4 flex flex-col gap-3">
          <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className="max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed"
                  style={
                    m.role === 'user'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }
                  }
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading ? (
              <div className="text-xs flex items-center gap-2" style={{ color: 'var(--accent)' }}>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Sous-Chef is checking your Master Ingredient Catalog & macros...
              </div>
            ) : null}
          </div>

          {/* Interactive Missing Ingredient Decision Cards */}
          {missingList.length > 0 ? (
            <div
              className="rounded-xl border p-3.5 space-y-3"
              style={{ borderColor: 'var(--amber)', backgroundColor: 'rgba(245,158,11,0.08)' }}
            >
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--amber)' }}>
                Missing From Master Dictionary — Choose Substitute or Add New
              </div>

              {missingList.map((m) => {
                const dec = decisions[m.rawName] || { action: 'add', subCode: '' };
                return (
                  <div key={m.rawName} className="surface-card p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">
                        {m.rawName} ({m.qtyPerBasePortion} {m.uom})
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>{m.reason}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        onClick={() =>
                          setDecisions((prev) => ({
                            ...prev,
                            [m.rawName]: { action: 'sub', subCode: dec.subCode || m.suggestedSubstituteCode || '' },
                          }))
                        }
                        className="p-2 rounded-lg border text-left text-xs cursor-pointer"
                        style={{
                          borderColor: dec.action === 'sub' ? 'var(--accent)' : 'var(--border-subtle)',
                          backgroundColor: dec.action === 'sub' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        }}
                      >
                        <div className="font-semibold">Substitute with Existing</div>
                        <select
                          value={dec.subCode}
                          onChange={(e) =>
                            setDecisions((prev) => ({
                              ...prev,
                              [m.rawName]: { action: 'sub', subCode: e.target.value },
                            }))
                          }
                          onClick={(e) => e.stopPropagation()}
                          className="input-field mt-1.5 py-1 text-xs"
                        >
                          <option value="">Pick existing ingredient...</option>
                          {catalog.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.code} — {c.itemName} ({c.defaultUom})
                            </option>
                          ))}
                        </select>
                      </button>

                      <button
                        onClick={() =>
                          setDecisions((prev) => ({
                            ...prev,
                            [m.rawName]: { ...dec, action: 'add' },
                          }))
                        }
                        className="p-2 rounded-lg border text-left text-xs cursor-pointer"
                        style={{
                          borderColor: dec.action === 'add' ? 'var(--emerald)' : 'var(--border-subtle)',
                          backgroundColor: dec.action === 'add' ? 'rgba(16,185,129,0.12)' : 'var(--bg-subtle)',
                        }}
                      >
                        <div className="font-semibold flex items-center gap-1" style={{ color: 'var(--emerald)' }}>
                          <Plus className="w-3.5 h-3.5" /> Add New to Master Catalog
                        </div>
                        <div className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                          {m.proposedNewItemName} · {m.proposedDefaultUom} · {formatSgd(m.proposedEstUnitCostSgd, 4)}/
                          {m.proposedDefaultUom}
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                onClick={handleConfirmIngredientDecisions}
                disabled={loading}
                className="w-full py-2.5 text-xs sm:text-sm btn-primary cursor-pointer"
              >
                Confirm Choices & Finalize Recipe
              </button>
            </div>
          ) : null}

          {/* Input Box (Optional YouTube/Web URL + Prompt) */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="relative">
              <Link2
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="url"
                placeholder="Optional: paste YouTube / Shorts or recipe webpage URL..."
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="input-field pl-9 text-xs sm:text-sm"
              />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Describe dish or tweaks (e.g. high-protein soy-ginger chicken thighs, no spice)..."
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !loading) sendMessage();
                }}
                className="input-field flex-1"
              />
              <button
                onClick={() => sendMessage()}
                disabled={loading || (!promptInput.trim() && !sourceUrl.trim())}
                className="px-4 py-2.5 btn-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline text-sm">Send</span>
              </button>
            </div>

            {/* Quick Starter Chips */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'High-protein Cantonese steamed chicken (~45g P, <500 kcal)',
                'Kid-friendly beef gyudon bowl (batch prep 4 portions)',
                'Low-carb garlic prawn stir-fry with greens',
              ].map((starter) => (
                <button
                  key={starter}
                  onClick={() => sendMessage(starter)}
                  disabled={loading}
                  className="text-[11px] px-2.5 py-1 rounded-full btn-ghost cursor-pointer"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT: Live Recipe Preview & 1-Click Inject Card */}
        <div className="lg:col-span-5 surface-card p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              Live Recipe Preview
            </h2>
            {draft ? (
              <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                Est. {formatSgd(estimatedDraftCost)} / portion
              </span>
            ) : null}
          </div>

          {!draft ? (
            <div className="py-12 text-center text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              Your structured recipe preview (1 Base Portion math, matched catalog ingredients, macros & Helper SOPs) will appear here ready for 1-click injection.
            </div>
          ) : (
            <div className="space-y-3.5">
              <div>
                <div className="text-base font-bold">{draft.name}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {draft.cuisineCategory} · {draft.courseType} · Prep {draft.prepTimeMin}m / Cook {draft.cookTimeMin}m
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center text-xs tabular-nums">
                <div className="surface-subtle p-2">
                  <div className="font-bold">{Math.round(draft.kcalPerPortion)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>kcal</div>
                </div>
                <div className="surface-subtle p-2">
                  <div className="font-bold" style={{ color: 'var(--emerald)' }}>{draft.proteinGPerPortion}g</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Protein</div>
                </div>
                <div className="surface-subtle p-2">
                  <div className="font-bold" style={{ color: 'var(--cyan)' }}>{draft.carbGPerPortion}g</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Carbs</div>
                </div>
                <div className="surface-subtle p-2">
                  <div className="font-bold" style={{ color: 'var(--amber)' }}>{draft.fatGPerPortion}g</div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Fat</div>
                </div>
              </div>

              {draft.helperVideoUrl ? (
                <a
                  href={draft.helperVideoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs inline-flex items-center gap-1 underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Linked Source Video
                </a>
              ) : null}

              <div className="space-y-1">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Ingredients (Per 1 Base Portion)
                </div>
                <div className="surface-subtle divide-y max-h-44 overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
                  {draft.ingredients.map((ing, idx) => {
                    const isExisting = catalog.some(
                      (c) => c.code.toUpperCase() === ing.ingredientCode.toUpperCase()
                    );
                    return (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: isExisting ? 'var(--emerald)' : 'var(--amber)' }}
                          />
                          <span className="truncate">{ing.itemName}</span>
                        </div>
                        <span className="tabular-nums font-semibold shrink-0" style={{ color: 'var(--accent)' }}>
                          {ing.qtyPerBasePortion} {ing.uom}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Helper SOP Preview
                </div>
                <pre className="surface-subtle p-3 text-xs whitespace-pre-wrap font-sans max-h-40 overflow-y-auto leading-relaxed">
                  {draft.helperSopNotes}
                </pre>
              </div>

              {/* Optional: Also Schedule on Calendar */}
              <div className="surface-subtle p-3 space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoSchedule}
                    onChange={(e) => setAlsoSchedule(e.target.checked)}
                  />
                  <CalendarPlus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  Also add straight to Calendar
                </label>

                {alsoSchedule ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="date"
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="input-field py-1.5 text-xs"
                    />
                    <select
                      value={schedSlot}
                      onChange={(e) => setSchedSlot(e.target.value)}
                      className="input-field py-1.5 text-xs"
                    >
                      {MEAL_SLOTS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      value={schedPrep}
                      onChange={(e) => setSchedPrep(e.target.value)}
                      className="input-field py-1.5 text-xs"
                    >
                      {PREP_TYPES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={schedPortions}
                      onChange={(e) => setSchedPortions(Number(e.target.value) || 2)}
                      placeholder="Portions"
                      className="input-field py-1.5 text-xs tabular-nums"
                    />
                  </div>
                ) : null}
              </div>

              <button
                onClick={handleSaveRecipe}
                disabled={saving || missingList.length > 0}
                className="w-full py-3 text-sm btn-primary cursor-pointer disabled:opacity-40"
              >
                {saving
                  ? 'Injecting into Database...'
                  : missingList.length > 0
                    ? 'Resolve Missing Ingredients First'
                    : alsoSchedule
                      ? 'Save to Recipe Vault & Schedule'
                      : '1-Click Save to Recipe Vault'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
