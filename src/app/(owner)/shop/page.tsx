'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, CheckSquare, Square, ShoppingCart } from 'lucide-react';
import { formatSgd, getTodaySgDate } from '@/lib/calculations';

interface GroceryItem {
  id: string;
  code: string;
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

export default function ShopPage() {
  const [startDate, setStartDate] = useState(getTodaySgDate());
  const [endDate, setEndDate] = useState(getTodaySgDate());
  const [notes, setNotes] = useState('');
  const [totalCost, setTotalCost] = useState(0);
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [generating, setGenerating] = useState(false);

  const loadGrocery = useCallback(async () => {
    const res = await fetch('/api/grocery');
    if (!res.ok) return;
    const data = await res.json();
    if (data.control) {
      if (data.control.startDate) setStartDate(data.control.startDate);
      if (data.control.endDate) setEndDate(data.control.endDate);
      setNotes(data.control.generalShoppingNotes || '');
      setTotalCost(data.control.totalMealPlanCostSgd || 0);
    }
    setItems(data.items || []);
  }, []);

  useEffect(() => {
    loadGrocery();
  }, [loadGrocery]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/grocery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          generalShoppingNotes: notes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTotalCost(data.control?.totalMealPlanCostSgd || 0);
        setItems(data.items || []);
      }
    } finally {
      setGenerating(false);
    }
  };

  const toggleItem = async (item: GroceryItem) => {
    const next = !item.checkedOff;
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, checkedOff: next } : i)));
    await fetch('/api/grocery', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, checkedOff: next }),
    });
  };

  const remaining = useMemo(() => items.filter((i) => !i.checkedOff).length, [items]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Grocery Engine</h1>
        <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
          Generate your helper’s active shopping list from any scheduled meal window.
        </p>
      </div>

      {/* Control Panel */}
      <div className="surface-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="surface-subtle px-3.5 py-2 flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Period Meal Cost
            </span>
            <span className="text-base font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
              {formatSgd(totalCost)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            placeholder="General shopping notes for helper (e.g. buy extra fruit, check expiry)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input-field flex-1"
          />
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="px-4 py-2.5 text-sm btn-primary inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Generating...' : 'Generate Shopping List'}
          </button>
        </div>
      </div>

      {/* Active List */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">Active Shopping List ({items.length} items)</h2>
          </div>
          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
            {remaining} remaining
          </span>
        </div>

        {items.length === 0 ? (
          <div className="py-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            No items yet. Select dates with scheduled meals and click Generate Shopping List.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => toggleItem(item)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left transition-opacity cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  opacity: item.checkedOff ? 0.45 : 1,
                }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {item.checkedOff ? (
                    <CheckSquare className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--emerald)' }} />
                  ) : (
                    <Square className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--text-muted)' }} />
                  )}
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold ${item.checkedOff ? 'line-through' : ''}`}>
                      {item.itemName}
                    </div>
                    <div className="text-[11px] flex flex-wrap gap-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      <span>{item.category}</span>
                      {item.sourceStore ? <span>· {item.sourceStore}</span> : null}
                      {item.relatedRecipes ? <span>· {item.relatedRecipes}</span> : null}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-bold" style={{ color: 'var(--accent)' }}>
                    {item.amountToBuy} {item.uom}
                  </div>
                  {item.inPantry > 0 ? (
                    <div className="text-[10px]" style={{ color: 'var(--emerald)' }}>
                      In pantry: {item.inPantry} {item.uom}
                    </div>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
