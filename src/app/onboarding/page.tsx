'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, ExternalLink, Check, ArrowRight, Utensils } from 'lucide-react';
import { DEFAULT_HEALTH_PROFILE, HealthProfile } from '@/lib/constants';

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('My Household');
  const [lowFloat, setLowFloat] = useState(50);
  const [alertEmails, setAlertEmails] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [profile, setProfile] = useState<HealthProfile>(DEFAULT_HEALTH_PROFILE);
  const [loadSampleData, setLoadSampleData] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          lowFloatThresholdSgd: Number(lowFloat || 50),
          alertEmails,
          geminiApiKey,
          healthProfile: profile,
          loadSampleData,
        }),
      });
      if (res.ok) {
        router.push('/calendar');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl space-y-5">
        <div className="text-center space-y-2">
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center font-bold text-lg"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            MB
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome to Meal Planner Buddy
          </h1>
          <p className="text-sm max-w-lg mx-auto" style={{ color: 'var(--text-secondary)' }}>
            Let’s personalize your private Singapore household hub in 2 minutes. Everything stays 100% in your own database.
          </p>
        </div>

        {/* Step 1: Household & Health Targets */}
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--accent)' }}>
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs" style={{ backgroundColor: 'var(--accent-soft)' }}>
              1
            </span>
            Household & Daily Nutrition Targets
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Household Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. The Tan Household"
                className="input-field"
              />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Helper Cash Float Alert Threshold (SGD $)
              </label>
              <input
                type="number"
                value={lowFloat}
                onChange={(e) => setLowFloat(Number(e.target.value) || 50)}
                className="input-field tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Kcal / day</label>
              <input
                type="number"
                value={profile.dailyKcalMax}
                onChange={(e) => setProfile({ ...profile, dailyKcalMax: Number(e.target.value) })}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Protein (g)</label>
              <input
                type="number"
                value={profile.dailyProteinMax}
                onChange={(e) => setProfile({ ...profile, dailyProteinMax: Number(e.target.value) })}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Carbs (g)</label>
              <input
                type="number"
                value={profile.dailyCarbMax}
                onChange={(e) => setProfile({ ...profile, dailyCarbMax: Number(e.target.value) })}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Fat (g)</label>
              <input
                type="number"
                value={profile.dailyFatMax}
                onChange={(e) => setProfile({ ...profile, dailyFatMax: Number(e.target.value) })}
                className="input-field tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
              Family Diet Preferences (used by Sous-Chef AI when creating recipes)
            </label>
            <textarea
              rows={2}
              value={profile.dietaryRules}
              onChange={(e) => setProfile({ ...profile, dietaryRules: e.target.value })}
              className="input-field text-xs"
            />
          </div>
        </div>

        {/* Step 2: Gemini API Key */}
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--accent)' }}>
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs" style={{ backgroundColor: 'var(--accent-soft)' }}>
                2
              </span>
              <Sparkles className="w-4 h-4" />
              Connect Your Free Gemini API Key
            </div>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold inline-flex items-center gap-1 underline"
              style={{ color: 'var(--accent)' }}
            >
              Get free key <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Powers Sous-Chef AI recipes (prompts, YouTube, web links), FairPrice/wet-market Receipt OCR, and Tagalog/Bahasa Helper SOP translations. You can also skip and paste it later in Settings.
          </p>
          <input
            type="password"
            placeholder="Paste Google AI Studio key (AIza...) — optional for now"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            className="input-field font-mono text-xs"
          />
          <input
            type="text"
            placeholder="Optional: Email(s) for receipt & low-float alerts (comma-separated)"
            value={alertEmails}
            onChange={(e) => setAlertEmails(e.target.value)}
            className="input-field text-xs"
          />
        </div>

        {/* Step 3: Optional Singapore Starter Pack */}
        <div className="surface-card p-5 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={loadSampleData}
              onChange={(e) => setLoadSampleData(e.target.checked)}
              className="mt-1 w-4 h-4"
            />
            <div className="space-y-1">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Utensils className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                Load Singapore Starter Pack (Recommended)
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Adds 6 ready-to-cook Asian & Western recipes (Steamed White Fish, Soy-Ginger Chicken, Garlic Kang Kong, Scallion Eggs, Lemon Salmon, Roasted Broccoli) + 25 FairPrice/CS Fresh staple ingredients so you can explore right away. Clear all sample data in 1 click anytime from Settings.
              </p>
            </div>
          </label>
        </div>

        <button
          onClick={handleFinish}
          disabled={submitting}
          className="w-full py-3.5 text-base btn-primary inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {submitting ? (
            'Setting up your household...'
          ) : (
            <>
              <Check className="w-5 h-5" />
              Launch Meal Planner Buddy
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
