'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Plus, Sparkles, ExternalLink, X, Trash2 } from 'lucide-react';
import { COURSE_TYPES, CUISINE_CATEGORIES, INGREDIENT_CATEGORIES, UOM_OPTIONS } from '@/lib/constants';
import { formatSgd } from '@/lib/calculations';

interface Ingredient {
  id: string;
  code: string;
  category: string;
  itemName: string;
  defaultUom: string;
  estUnitCostSgd: number;
}

interface Recipe {
  id: string;
  code: string;
  name: string;
  cuisineCategory: string;
  courseType: string;
  baseServings: number;
  kcalPerPortion: number;
  proteinGPerPortion: number;
  carbGPerPortion: number;
  fatGPerPortion: number;
  prepTimeMin: number;
  cookTimeMin: number;
  helperVideoUrl: string;
  helperSopNotes: string;
  status: string;
  estPortionCostSgd: number;
  ingredients: {
    id: string;
    qtyPerBasePortion: number;
    uom: string;
    sourceStore: string;
    ingredient: Ingredient;
  }[];
}

export default function RecipesPage() {
  const [tab, setTab] = useState<'recipes' | 'ingredients'>('recipes');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [cuisineFilter, setCuisineFilter] = useState('ALL');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // New Ingredient Form
  const [addingIng, setAddingIng] = useState(false);
  const [newIngName, setNewIngName] = useState('');
  const [newIngCat, setNewIngCat] = useState<string>('Lean_Protein');
  const [newIngUom, setNewIngUom] = useState<string>('g');
  const [newIngCost, setNewIngCost] = useState<string>('0.015');

  const loadAll = useCallback(async () => {
    const [rRes, iRes] = await Promise.all([fetch('/api/recipes'), fetch('/api/ingredients')]);
    if (rRes.ok) {
      const d = await rRes.json();
      setRecipes(d.recipes || []);
    }
    if (iRes.ok) {
      const d = await iRes.json();
      setIngredients(d.ingredients || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (courseFilter !== 'ALL' && r.courseType !== courseFilter) return false;
      if (cuisineFilter !== 'ALL' && r.cuisineCategory !== cuisineFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.courseType.toLowerCase().includes(q)
      );
    });
  }, [recipes, query, courseFilter, cuisineFilter]);

  const filteredIngredients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ingredients.filter((i) => {
      if (!q) return true;
      return (
        i.itemName.toLowerCase().includes(q) ||
        i.code.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
      );
    });
  }, [ingredients, query]);

  const handleAddIngredient = async () => {
    if (!newIngName.trim()) return;
    const res = await fetch('/api/ingredients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemName: newIngName.trim(),
        category: newIngCat,
        defaultUom: newIngUom,
        estUnitCostSgd: Number(newIngCost || 0),
      }),
    });
    if (res.ok) {
      setNewIngName('');
      setAddingIng(false);
      await loadAll();
    }
  };

  const handleUpdateIngredientCost = async (id: string, cost: number) => {
    await fetch(`/api/ingredients/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estUnitCostSgd: cost }),
    });
    await loadAll();
  };

  const handleDeleteRecipe = async (id: string) => {
    if (!window.confirm('Delete this recipe permanently?')) return;
    await fetch(`/api/recipes/${id}`, { method: 'DELETE' });
    setSelectedRecipe(null);
    await loadAll();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Recipes & Ingredients</h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            {recipes.length} recipes · {ingredients.length} canonical ingredients
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/sous-chef"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold btn-primary"
          >
            <Sparkles className="w-3.5 h-3.5" />
            New w/ Sous-Chef AI
          </Link>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div
          className="inline-flex p-1 rounded-xl border self-start"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            onClick={() => setTab('recipes')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={
              tab === 'recipes'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            Recipe Vault ({recipes.length})
          </button>
          <button
            onClick={() => setTab('ingredients')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={
              tab === 'ingredients'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            Master Ingredients ({ingredients.length})
          </button>
        </div>

        <div className="relative flex-1">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            placeholder={tab === 'recipes' ? 'Search recipes...' : 'Search ingredients...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input-field pl-9"
          />
        </div>
      </div>

      {tab === 'recipes' ? (
        <div className="space-y-3">
          {/* 2-Level Filters: Course (Main / Side) + Cuisine (Asian / Western) */}
          <div className="flex flex-wrap items-center gap-3 pb-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Course:
              </span>
              {(['ALL', ...COURSE_TYPES] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCourseFilter(c)}
                  className="px-3 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                  style={
                    courseFilter === c
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : {
                          backgroundColor: 'var(--bg-card)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }
                  }
                >
                  {c === 'ALL' ? 'All' : c}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Cuisine:
              </span>
              {(['ALL', ...CUISINE_CATEGORIES] as const).map((cu) => (
                <button
                  key={cu}
                  onClick={() => setCuisineFilter(cu)}
                  className="px-3 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                  style={
                    cuisineFilter === cu
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : {
                          backgroundColor: 'var(--bg-card)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }
                  }
                >
                  {cu === 'ALL' ? 'All' : cu}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRecipes.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRecipe(r)}
                className="surface-card p-4 text-left space-y-2.5 hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {r.cuisineCategory} · {r.courseType}
                  </span>
                  <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                    {formatSgd(r.estPortionCostSgd)}
                  </span>
                </div>
                <div className="font-bold text-sm leading-snug line-clamp-2">{r.name}</div>
                <div className="grid grid-cols-4 gap-1 text-center text-[11px] tabular-nums pt-1">
                  <div className="surface-subtle py-1">
                    <div className="font-bold">{Math.round(r.kcalPerPortion)}</div>
                    <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>kcal</div>
                  </div>
                  <div className="surface-subtle py-1">
                    <div className="font-bold" style={{ color: 'var(--emerald)' }}>{Math.round(r.proteinGPerPortion)}g</div>
                    <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>Prot</div>
                  </div>
                  <div className="surface-subtle py-1">
                    <div className="font-bold" style={{ color: 'var(--cyan)' }}>{Math.round(r.carbGPerPortion)}g</div>
                    <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>Carb</div>
                  </div>
                  <div className="surface-subtle py-1">
                    <div className="font-bold" style={{ color: 'var(--amber)' }}>{Math.round(r.fatGPerPortion)}g</div>
                    <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>Fat</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              onClick={() => setAddingIng((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold btn-primary cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Ingredient
            </button>
          </div>

          {addingIng ? (
            <div className="surface-card p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div className="sm:col-span-2">
                <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Item Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Veg, Bok Choy"
                  value={newIngName}
                  onChange={(e) => setNewIngName(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Category
                </label>
                <select value={newIngCat} onChange={(e) => setNewIngCat(e.target.value)} className="input-field">
                  {INGREDIENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>UOM</label>
                  <select value={newIngUom} onChange={(e) => setNewIngUom(e.target.value)} className="input-field">
                    {UOM_OPTIONS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>SGD/unit</label>
                  <input
                    type="number"
                    step="0.001"
                    value={newIngCost}
                    onChange={(e) => setNewIngCost(e.target.value)}
                    className="input-field tabular-nums"
                  />
                </div>
              </div>
              <button onClick={handleAddIngredient} className="py-2.5 text-xs btn-primary cursor-pointer">
                Save
              </button>
            </div>
          ) : null}

          <div className="surface-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3 text-right">Baseline Cost (SGD)</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredIngredients.map((ing) => (
                  <tr key={ing.id} style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-4 py-2.5 text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                      {ing.code}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{ing.itemName}</td>
                    <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {ing.category}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{ing.defaultUom}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <input
                        type="number"
                        step="0.001"
                        defaultValue={ing.estUnitCostSgd}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (!isNaN(v) && v !== ing.estUnitCostSgd) {
                            handleUpdateIngredientCost(ing.id, v);
                          }
                        }}
                        className="w-24 text-right px-2 py-1 rounded-lg border text-xs tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RECIPE DETAIL MODAL */}
      {selectedRecipe ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-xl max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  {selectedRecipe.code} · {selectedRecipe.cuisineCategory} · {selectedRecipe.courseType}
                </div>
                <h2 className="text-lg font-bold mt-0.5">{selectedRecipe.name}</h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleDeleteRecipe(selectedRecipe.id)}
                  className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                  style={{ color: 'var(--rose)' }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedRecipe(null)}
                  className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 text-center text-xs tabular-nums">
              <div className="surface-subtle p-2">
                <div className="font-bold">{Math.round(selectedRecipe.kcalPerPortion)}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>kcal</div>
              </div>
              <div className="surface-subtle p-2">
                <div className="font-bold" style={{ color: 'var(--emerald)' }}>{selectedRecipe.proteinGPerPortion}g</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Protein</div>
              </div>
              <div className="surface-subtle p-2">
                <div className="font-bold" style={{ color: 'var(--cyan)' }}>{selectedRecipe.carbGPerPortion}g</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Carbs</div>
              </div>
              <div className="surface-subtle p-2">
                <div className="font-bold" style={{ color: 'var(--amber)' }}>{selectedRecipe.fatGPerPortion}g</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Fat</div>
              </div>
              <div className="surface-subtle p-2">
                <div className="font-bold" style={{ color: 'var(--emerald)' }}>{formatSgd(selectedRecipe.estPortionCostSgd)}</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>/ portion</div>
              </div>
            </div>

            {selectedRecipe.helperVideoUrl ? (
              <a
                href={selectedRecipe.helperVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold btn-primary"
              >
                <ExternalLink className="w-4 h-4" />
                Watch Helper Video
              </a>
            ) : null}

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Ingredients (Per 1 Base Portion)
              </div>
              <div className="surface-subtle divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {selectedRecipe.ingredients.map((ri) => (
                  <div key={ri.id} className="px-3 py-2 flex items-center justify-between text-xs sm:text-sm">
                    <span>{ri.ingredient.itemName}</span>
                    <span className="tabular-nums font-medium" style={{ color: 'var(--accent)' }}>
                      {ri.qtyPerBasePortion} {ri.uom} · {formatSgd(ri.qtyPerBasePortion * ri.ingredient.estUnitCostSgd)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {selectedRecipe.helperSopNotes ? (
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Helper SOP Notes
                </div>
                <pre className="surface-subtle p-3.5 text-xs sm:text-sm whitespace-pre-wrap font-sans leading-relaxed">
                  {selectedRecipe.helperSopNotes}
                </pre>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
