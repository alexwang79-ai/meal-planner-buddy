'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
  Calendar as CalendarIcon,
  List,
  ExternalLink,
  Search,
  Check,
  ChefHat,
  Flame,
} from 'lucide-react';
import {
  COURSE_TYPES,
  CUISINE_CATEGORIES,
  DEFAULT_HEALTH_PROFILE,
  getPrepTypeStyle,
  HealthProfile,
  MEAL_SLOTS,
  PREP_TYPES,
} from '@/lib/constants';
import { calcMealCostSgd, formatSgd, getTodaySgDate, isLeftoverOrReheat } from '@/lib/calculations';

interface ScaledIngredient {
  ingredientId: string;
  itemName: string;
  uom: string;
  scaledQty: number;
  sourceStore: string;
}

interface ScheduledMeal {
  id: string;
  date: string;
  targetTime: string;
  mealSlot: string;
  prepType: string;
  targetPortions: number;
  notes: string;
  status: string;
  recipeId: string;
  recipeCode: string;
  recipeName: string;
  cuisineCategory: string;
  courseType: string;
  helperVideoUrl: string;
  helperSopNotes: string;
  kcalTotal: number;
  proteinTotal: number;
  carbTotal: number;
  fatTotal: number;
  estPortionCostSgd: number;
  totalMealCostSgd: number;
  scaledIngredients: ScaledIngredient[];
}

interface RecipeOption {
  id: string;
  code: string;
  name: string;
  cuisineCategory: string;
  courseType: string;
  kcalPerPortion: number;
  proteinGPerPortion: number;
  carbGPerPortion: number;
  fatGPerPortion: number;
  estPortionCostSgd: number;
  status: string;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function getMondayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function getMonthGrid(year: number, monthIndex0: number): { date: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
  const startDow = firstOfMonth.getUTCDay();
  const offset = startDow === 0 ? -6 : 1 - startDow; // Monday start
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(year, monthIndex0, 1 + offset + i));
    cells.push({
      date: dt.toISOString().slice(0, 10),
      inMonth: dt.getUTCMonth() === monthIndex0,
    });
  }
  return cells;
}

function formatDayShort(dateStr: string): { weekday: string; dayNum: string; full: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
    dayNum: String(d),
    full: dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }),
  };
}

export default function CalendarPage() {
  const today = useMemo(() => getTodaySgDate(), []);
  const [viewMode, setViewMode] = useState<'calendar' | 'schedule'>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [weekStart, setWeekStart] = useState<string>(() => getMondayOfWeek(today));
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  const [meals, setMeals] = useState<ScheduledMeal[]>([]);
  const [recipes, setRecipes] = useState<RecipeOption[]>([]);
  const [healthProfile, setHealthProfile] = useState<HealthProfile>(DEFAULT_HEALTH_PROFILE);
  const [loading, setLoading] = useState(true);

  // Add/Edit Dish Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<ScheduledMeal | null>(null);
  const [formDate, setFormDate] = useState(today);
  const [formSlot, setFormSlot] = useState<string>('Dinner');
  const [formRecipeId, setFormRecipeId] = useState('');
  const [formPortions, setFormPortions] = useState<number>(2);
  const [formPrepType, setFormPrepType] = useState<string>('Fresh Cook');
  const [formNotes, setFormNotes] = useState('');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [cuisineFilter, setCuisineFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);

  // Meal Detail Modal (SOP + Scaled Ingredients)
  const [detailMeal, setDetailMeal] = useState<ScheduledMeal | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [schedRes, recRes, hhRes] = await Promise.all([
        fetch('/api/schedule'),
        fetch('/api/recipes'),
        fetch('/api/household'),
      ]);
      if (schedRes.ok) {
        const d = await schedRes.json();
        setMeals(d.meals || []);
      }
      if (recRes.ok) {
        const d = await recRes.json();
        setRecipes(d.recipes || []);
      }
      if (hhRes.ok) {
        const d = await hhRes.json();
        if (d.household?.healthProfile) setHealthProfile(d.household.healthProfile);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const mealsByDate = useMemo(() => {
    const map = new Map<string, ScheduledMeal[]>();
    for (const m of meals) {
      const arr = map.get(m.date) || [];
      arr.push(m);
      map.set(m.date, arr);
    }
    return map;
  }, [meals]);

  const selectedDayMeals = useMemo(() => mealsByDate.get(selectedDate) || [], [mealsByDate, selectedDate]);

  const summarizeDay = useCallback((dayMeals: ScheduledMeal[]) => {
    return dayMeals.reduce(
      (acc, m) => ({
        kcal: acc.kcal + m.kcalTotal,
        protein: acc.protein + m.proteinTotal,
        carb: acc.carb + m.carbTotal,
        fat: acc.fat + m.fatTotal,
        cost: acc.cost + m.totalMealCostSgd,
      }),
      { kcal: 0, protein: 0, carb: 0, fat: 0, cost: 0 }
    );
  }, []);

  const daySummary = useMemo(() => summarizeDay(selectedDayMeals), [selectedDayMeals, summarizeDay]);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const monthCells = useMemo(() => getMonthGrid(monthCursor.year, monthCursor.month), [monthCursor]);

  const openAddDrawer = (date: string, slot: string) => {
    setEditingMeal(null);
    setFormDate(date);
    setFormSlot(slot);
    setFormRecipeId('');
    setFormPortions(2);
    setFormPrepType('Fresh Cook');
    setFormNotes('');
    setRecipeSearch('');
    setCourseFilter('ALL');
    setCuisineFilter('ALL');
    setDrawerOpen(true);
  };

  const openEditDrawer = (meal: ScheduledMeal) => {
    setEditingMeal(meal);
    setFormDate(meal.date);
    setFormSlot(meal.mealSlot);
    setFormRecipeId(meal.recipeId);
    setFormPortions(meal.targetPortions);
    setFormPrepType(meal.prepType);
    setFormNotes(meal.notes);
    setRecipeSearch('');
    setCourseFilter('ALL');
    setCuisineFilter('ALL');
    setDrawerOpen(true);
  };

  const handleSaveDish = async (keepOpenForAnother: boolean) => {
    if (!formRecipeId) return;
    setSaving(true);
    try {
      const url = editingMeal ? `/api/schedule/${editingMeal.id}` : '/api/schedule';
      const method = editingMeal ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: formDate,
          mealSlot: formSlot,
          recipeId: formRecipeId,
          targetPortions: formPortions,
          prepType: formPrepType,
          notes: formNotes,
        }),
      });
      if (res.ok) {
        await loadData();
        setSelectedDate(formDate);
        if (keepOpenForAnother && !editingMeal) {
          setFormRecipeId('');
          setFormNotes('');
        } else {
          setDrawerOpen(false);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMeal = async (id: string) => {
    await fetch(`/api/schedule/${id}`, { method: 'DELETE' });
    setDetailMeal(null);
    await loadData();
  };

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    return recipes.filter((r) => {
      if (courseFilter !== 'ALL' && r.courseType !== courseFilter) return false;
      if (cuisineFilter !== 'ALL' && r.cuisineCategory !== cuisineFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.cuisineCategory.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
      );
    });
  }, [recipes, recipeSearch, courseFilter, cuisineFilter]);

  const selectedRecipeObj = useMemo(
    () => recipes.find((r) => r.id === formRecipeId) || null,
    [recipes, formRecipeId]
  );

  const uniqueDatesDesc = useMemo(() => {
    const set = new Set(meals.map((m) => m.date));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [meals]);

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(monthCursor.year, monthCursor.month, 1));
    return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }, [monthCursor]);

  const jumpToToday = () => {
    setSelectedDate(today);
    setWeekStart(getMondayOfWeek(today));
    const [y, m] = today.split('-').map(Number);
    setMonthCursor({ year: y, month: m - 1 });
  };

  return (
    <div className="space-y-4">
      {/* Header + Calendar | Schedule Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Meal Planner</h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Tap any Breakfast, Lunch, or Dinner slot to stack dishes directly.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={jumpToToday} className="px-3 py-1.5 text-xs font-medium btn-ghost cursor-pointer">
            Today
          </button>
          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              onClick={() => setViewMode('calendar')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              style={
                viewMode === 'calendar'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              onClick={() => setViewMode('schedule')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              style={
                viewMode === 'schedule'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <List className="w-3.5 h-3.5" />
              Schedule
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* MOBILE: 7-Day Week Strip with Prev/Next Week Nav */}
          <div className="lg:hidden surface-card p-3 space-y-3">
            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  const prev = addDays(weekStart, -7);
                  setWeekStart(prev);
                  setSelectedDate(prev);
                }}
                className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                aria-label="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {formatDayShort(weekDays[0]).full} – {formatDayShort(weekDays[6]).full}
              </span>
              <button
                onClick={() => {
                  const next = addDays(weekStart, 7);
                  setWeekStart(next);
                  setSelectedDate(next);
                }}
                className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                aria-label="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {weekDays.map((d) => {
                const info = formatDayShort(d);
                const isSelected = d === selectedDate;
                const hasMeals = (mealsByDate.get(d) || []).length > 0;
                const isToday = d === today;
                return (
                  <button
                    key={d}
                    onClick={() => setSelectedDate(d)}
                    className="flex flex-col items-center py-2 rounded-xl transition-all cursor-pointer"
                    style={
                      isSelected
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                        : isToday
                          ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                          : { color: 'var(--text-secondary)' }
                    }
                  >
                    <span className="text-[10px] font-medium uppercase">{info.weekday}</span>
                    <span className="text-sm font-bold tabular-nums mt-0.5">{info.dayNum}</span>
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1"
                      style={{
                        backgroundColor: hasMeals
                          ? isSelected
                            ? 'var(--accent-text)'
                            : 'var(--emerald)'
                          : 'transparent',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* DESKTOP: Monthly Calendar Grid */}
          <div className="hidden lg:block lg:col-span-7 surface-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{monthLabel}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() =>
                    setMonthCursor((c) =>
                      c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 }
                    )
                  }
                  className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setMonthCursor((c) =>
                      c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 }
                    )
                  }
                  className="p-1.5 rounded-lg btn-ghost cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell) => {
                const dayList = mealsByDate.get(cell.date) || [];
                const sum = summarizeDay(dayList);
                const isSelected = cell.date === selectedDate;
                const isToday = cell.date === today;
                return (
                  <button
                    key={cell.date}
                    onClick={() => setSelectedDate(cell.date)}
                    className="min-h-[86px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer"
                    style={{
                      opacity: cell.inMonth ? 1 : 0.35,
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor: isSelected
                        ? 'var(--accent)'
                        : isToday
                          ? 'var(--emerald)'
                          : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className="text-xs font-bold tabular-nums"
                        style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        {Number(cell.date.slice(-2))}
                      </span>
                      {sum.cost > 0 ? (
                        <span className="text-[10px] font-semibold tabular-nums" style={{ color: 'var(--emerald)' }}>
                          {formatSgd(sum.cost)}
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-0.5 overflow-hidden">
                      {dayList.slice(0, 2).map((m) => {
                        const ptStyle = getPrepTypeStyle(m.prepType);
                        return (
                          <div
                            key={m.id}
                            className="text-[10px] leading-tight truncate px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--bg-card)',
                              color: 'var(--text-primary)',
                              borderLeft: `3px solid ${ptStyle.dot}`,
                            }}
                          >
                            {m.recipeName}
                          </div>
                        );
                      })}
                      {dayList.length > 2 ? (
                        <div className="text-[10px] font-medium px-1" style={{ color: 'var(--accent)' }}>
                          +{dayList.length - 2} more
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Prep Type Color Legend */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {PREP_TYPES.map((pt) => {
                const s = getPrepTypeStyle(pt);
                return (
                  <span key={pt} className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.dot }} />
                    {pt}
                  </span>
                );
              })}
            </div>
          </div>

          {/* SELECTED DAY PANEL (Daily Macros + Breakfast / Lunch / Dinner Slots) */}
          <div className="lg:col-span-5 space-y-3">
            {/* Daily Macro & Cost Card */}
            <div className="surface-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                    {selectedDate === today ? 'Today' : 'Selected Day'}
                  </div>
                  <div className="text-base font-bold">{formatDayShort(selectedDate).full}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Est. Day Cost
                  </div>
                  <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                    {formatSgd(daySummary.cost)}
                  </div>
                </div>
              </div>

              {/* 4 Macro Progress Bars */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <MacroBar
                  label="Calories"
                  value={Math.round(daySummary.kcal)}
                  target={healthProfile.dailyKcalMax}
                  unit="kcal"
                  color="var(--accent)"
                  warnOver
                />
                <MacroBar
                  label="Protein"
                  value={Math.round(daySummary.protein)}
                  target={healthProfile.dailyProteinMax}
                  unit="g"
                  color="var(--emerald)"
                />
                <MacroBar
                  label="Carbs"
                  value={Math.round(daySummary.carb)}
                  target={healthProfile.dailyCarbMax}
                  unit="g"
                  color="var(--cyan)"
                  warnOver
                />
                <MacroBar
                  label="Fat"
                  value={Math.round(daySummary.fat)}
                  target={healthProfile.dailyFatMax}
                  unit="g"
                  color="var(--amber)"
                />
              </div>
            </div>

            {/* 3 Clean Meal Slot Cards: Breakfast, Lunch, Dinner */}
            {MEAL_SLOTS.map((slot) => {
              const slotMeals = selectedDayMeals.filter((m) => m.mealSlot === slot);
              return (
                <div key={slot} className="surface-card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{slot}</span>
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {slotMeals.length} {slotMeals.length === 1 ? 'dish' : 'dishes'}
                      </span>
                    </div>
                    <button
                      onClick={() => openAddDrawer(selectedDate, slot)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg btn-primary cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Dish
                    </button>
                  </div>

                  {slotMeals.length === 0 ? (
                    <button
                      onClick={() => openAddDrawer(selectedDate, slot)}
                      className="w-full py-3 rounded-xl border border-dashed text-xs transition-colors cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      Tap to add a {slot.toLowerCase()} dish...
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {slotMeals.map((meal) => {
                        const zeroCost = isLeftoverOrReheat(meal.prepType, meal.notes);
                        const ptStyle = getPrepTypeStyle(meal.prepType);
                        return (
                          <div
                            key={meal.id}
                            className="surface-subtle p-3 flex items-start justify-between gap-2"
                            style={{ borderLeft: `3px solid ${ptStyle.dot}` }}
                          >
                            <button
                              onClick={() => setDetailMeal(meal)}
                              className="text-left flex-1 min-w-0 cursor-pointer"
                            >
                              <div className="font-semibold text-sm leading-snug">{meal.recipeName}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] tabular-nums">
                                <span
                                  className="px-2 py-0.5 rounded-md font-semibold"
                                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                                >
                                  {meal.targetPortions}x
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border"
                                  style={{
                                    backgroundColor: ptStyle.bg,
                                    color: ptStyle.text,
                                    borderColor: ptStyle.border,
                                  }}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ptStyle.dot }} />
                                  {meal.prepType}
                                </span>
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  {Math.round(meal.kcalTotal)} kcal · {Math.round(meal.proteinTotal)}g P
                                </span>
                              </div>
                            </button>

                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <span
                                className="text-xs font-bold tabular-nums"
                                style={{ color: zeroCost ? 'var(--text-muted)' : 'var(--emerald)' }}
                              >
                                {formatSgd(meal.totalMealCostSgd)}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => openEditDrawer(meal)}
                                  className="px-2 py-1 text-[11px] rounded-lg btn-ghost cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteMeal(meal.id)}
                                  className="p-1 rounded-lg btn-ghost cursor-pointer"
                                  style={{ color: 'var(--rose)' }}
                                  aria-label="Delete meal"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* SCHEDULE LIST VIEW (Chronological Date Descending) */
        <div className="space-y-3">
          {loading ? (
            <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              Loading meal schedule...
            </div>
          ) : uniqueDatesDesc.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              No meals scheduled yet. Switch to Calendar and tap + Add Dish!
            </div>
          ) : (
            uniqueDatesDesc.slice(0, 45).map((dateStr) => {
              const list = mealsByDate.get(dateStr) || [];
              const sum = summarizeDay(list);
              return (
                <div key={dateStr} className="surface-card p-4 space-y-2.5">
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="font-bold text-sm">
                      {dateStr} — {formatDayShort(dateStr).full}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span style={{ color: 'var(--accent)' }}>{Math.round(sum.kcal)} kcal</span>
                      <span style={{ color: 'var(--emerald)' }}>{Math.round(sum.protein)}g P</span>
                      <span style={{ color: 'var(--cyan)' }}>{Math.round(sum.carb)}g C</span>
                      <span style={{ color: 'var(--amber)' }}>{Math.round(sum.fat)}g F</span>
                      <span className="font-bold" style={{ color: 'var(--emerald)' }}>
                        {formatSgd(sum.cost)}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {list.map((meal) => {
                      const ptStyle = getPrepTypeStyle(meal.prepType);
                      return (
                        <div
                          key={meal.id}
                          className="surface-subtle p-3 flex items-center justify-between gap-2"
                          style={{ borderLeft: `3px solid ${ptStyle.dot}` }}
                        >
                          <button
                            onClick={() => setDetailMeal(meal)}
                            className="text-left flex-1 min-w-0 cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                              <span style={{ color: 'var(--accent)' }}>{meal.mealSlot}</span>
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border"
                                style={{
                                  backgroundColor: ptStyle.bg,
                                  color: ptStyle.text,
                                  borderColor: ptStyle.border,
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ptStyle.dot }} />
                                {meal.prepType}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>{meal.targetPortions}x</span>
                            </div>
                            <div className="font-semibold text-sm truncate mt-1">{meal.recipeName}</div>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--emerald)' }}>
                              {formatSgd(meal.totalMealCostSgd)}
                            </span>
                            <button
                              onClick={() => openEditDrawer(meal)}
                              className="px-2 py-1 text-[11px] rounded-lg btn-ghost cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* QUICK-ADD / EDIT DISH MODAL */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">
                  {editingMeal ? 'Edit Scheduled Dish' : `Add Dish — ${formSlot}`}
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {formatDayShort(formDate).full} ({formDate})
                </p>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Date & Slot override row */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Date
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Meal Slot
                </label>
                <select value={formSlot} onChange={(e) => setFormSlot(e.target.value)} className="input-field">
                  {MEAL_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Recipe Search + Course Filter */}
            <div className="space-y-2">
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  placeholder="Search 42+ recipes (e.g. Fish, Kang Kong, Adobo)..."
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  className="input-field pl-9"
                />
              </div>

              {/* 2-Level Filters: Course (Main / Side) + Cuisine (Asian / Western) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Course:
                  </span>
                  {(['ALL', ...COURSE_TYPES] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setCourseFilter(c)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                      style={
                        courseFilter === c
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      {c === 'ALL' ? 'All' : c}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Cuisine:
                  </span>
                  {(['ALL', ...CUISINE_CATEGORIES] as const).map((cu) => (
                    <button
                      key={cu}
                      onClick={() => setCuisineFilter(cu)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer"
                      style={
                        cuisineFilter === cu
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      {cu === 'ALL' ? 'All' : cu}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="max-h-44 overflow-y-auto rounded-xl border divide-y"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {filteredRecipes.map((r) => {
                  const chosen = r.id === formRecipeId;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setFormRecipeId(r.id)}
                      className="w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: chosen ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{r.name}</div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {r.cuisineCategory} · {r.courseType} · {Math.round(r.kcalPerPortion)} kcal ·{' '}
                          {Math.round(r.proteinGPerPortion)}g P · {formatSgd(r.estPortionCostSgd)}/port
                        </div>
                      </div>
                      {chosen ? <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} /> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Portions & Prep Type */}
            <div className="space-y-2.5">
              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Target Portions
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[1, 2, 3, 4, 5, 6].map((p) => (
                    <button
                      key={p}
                      onClick={() => setFormPortions(p)}
                      className="w-10 h-9 rounded-lg text-sm font-bold tabular-nums cursor-pointer"
                      style={
                        formPortions === p
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }
                      }
                    >
                      {p}
                    </button>
                  ))}
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={formPortions}
                    onChange={(e) => setFormPortions(Math.max(0.5, Number(e.target.value) || 1))}
                    className="input-field w-20 text-center tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Prep Type (Leftover / Reheat = $0.00 cost & excluded from grocery list)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {PREP_TYPES.map((pt) => {
                    const s = getPrepTypeStyle(pt);
                    const active = formPrepType === pt;
                    return (
                      <button
                        key={pt}
                        onClick={() => setFormPrepType(pt)}
                        className="py-2 px-2 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        style={
                          active
                            ? { backgroundColor: s.bg, color: s.text, borderColor: s.dot }
                            : {
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                                borderColor: 'var(--border-subtle)',
                              }
                        }
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.dot }} />
                        {pt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                placeholder="Optional note (e.g. pack for office/school lunch)..."
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="input-field"
              />
            </div>

            {/* Live Preview Banner */}
            {selectedRecipeObj ? (
              <div className="surface-subtle p-3 flex items-center justify-between text-xs tabular-nums">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <span>
                    {Math.round(selectedRecipeObj.kcalPerPortion * formPortions)} kcal ·{' '}
                    {Math.round(selectedRecipeObj.proteinGPerPortion * formPortions)}g P ·{' '}
                    {Math.round(selectedRecipeObj.carbGPerPortion * formPortions)}g C
                  </span>
                </div>
                <span className="font-bold" style={{ color: 'var(--emerald)' }}>
                  {formatSgd(
                    calcMealCostSgd(selectedRecipeObj.estPortionCostSgd, formPortions, formPrepType, formNotes)
                  )}
                </span>
              </div>
            ) : null}

            <div className="flex items-center gap-2 pt-1">
              {!editingMeal ? (
                <button
                  disabled={!formRecipeId || saving}
                  onClick={() => handleSaveDish(true)}
                  className="flex-1 py-2.5 text-xs sm:text-sm font-semibold btn-ghost cursor-pointer disabled:opacity-40"
                >
                  Add & Stack Another
                </button>
              ) : null}
              <button
                disabled={!formRecipeId || saving}
                onClick={() => handleSaveDish(false)}
                className="flex-1 py-2.5 text-xs sm:text-sm btn-primary cursor-pointer disabled:opacity-40"
              >
                {saving ? 'Saving...' : editingMeal ? 'Save Changes' : 'Add Dish'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* MEAL DETAIL MODAL (Scaled Ingredients + Helper SOP + Video) */}
      {detailMeal ? (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  <span style={{ color: 'var(--accent)' }}>
                    {detailMeal.date} · {detailMeal.mealSlot}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px]"
                    style={{
                      backgroundColor: getPrepTypeStyle(detailMeal.prepType).bg,
                      color: getPrepTypeStyle(detailMeal.prepType).text,
                      borderColor: getPrepTypeStyle(detailMeal.prepType).border,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: getPrepTypeStyle(detailMeal.prepType).dot }}
                    />
                    {detailMeal.prepType}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>({detailMeal.targetPortions}x)</span>
                </div>
                <h2 className="text-lg font-bold mt-1">{detailMeal.recipeName}</h2>
              </div>
              <button onClick={() => setDetailMeal(null)} className="p-1.5 rounded-lg btn-ghost cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailMeal.helperVideoUrl ? (
              <a
                href={detailMeal.helperVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold btn-primary"
              >
                <ExternalLink className="w-4 h-4" />
                Watch Recipe Video
              </a>
            ) : null}

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Scaled Ingredients ({detailMeal.targetPortions} portions)
              </div>
              <div className="surface-subtle divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {detailMeal.scaledIngredients.map((ing, idx) => (
                  <div key={idx} className="px-3 py-2 flex items-center justify-between text-sm">
                    <span>{ing.itemName}</span>
                    <span className="font-semibold tabular-nums" style={{ color: 'var(--accent)' }}>
                      {ing.scaledQty} {ing.uom}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {detailMeal.helperSopNotes ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  <ChefHat className="w-3.5 h-3.5" />
                  Helper SOP Notes
                </div>
                <pre
                  className="surface-subtle p-3.5 text-xs sm:text-sm whitespace-pre-wrap font-sans leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {detailMeal.helperSopNotes}
                </pre>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MacroBar({
  label,
  value,
  target,
  unit,
  color,
  warnOver,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  color: string;
  warnOver?: boolean;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const isOver = Boolean(warnOver && value > target);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs tabular-nums">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-semibold" style={{ color: isOver ? 'var(--rose)' : 'var(--text-primary)' }}>
          {value} / {target} {unit}
        </span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: isOver ? 'var(--rose)' : color }}
        />
      </div>
    </div>
  );
}
