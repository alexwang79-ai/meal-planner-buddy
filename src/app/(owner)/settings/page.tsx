'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Check, RefreshCw, Download, ExternalLink, Sparkles, ShieldCheck } from 'lucide-react';
import { DEFAULT_HEALTH_PROFILE, HealthProfile } from '@/lib/constants';

export default function SettingsPage() {
  const [name, setName] = useState('');
  const [lowFloat, setLowFloat] = useState(50);
  const [alertEmails, setAlertEmails] = useState('');
  const [pantryDeduct, setPantryDeduct] = useState(false);
  const [profile, setProfile] = useState<HealthProfile>(DEFAULT_HEALTH_PROFILE);

  const [helperUrl, setHelperUrl] = useState('');
  const [helperQr, setHelperQr] = useState('');
  const [geminiOk, setGeminiOk] = useState(false);
  const [maskedKey, setMaskedKey] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [smtpOk, setSmtpOk] = useState(false);
  const [aiUsage, setAiUsage] = useState({ calls: 0, promptTokens: 0, outputTokens: 0 });
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [sampleLoaded, setSampleLoaded] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/household');
    if (!res.ok) return;
    const d = await res.json();
    setName(d.household?.name || '');
    setLowFloat(d.household?.lowFloatThresholdSgd ?? 50);
    setAlertEmails(d.household?.alertEmails || '');
    setPantryDeduct(Boolean(d.household?.pantryDeductionEnabled));
    setSampleLoaded(Boolean(d.household?.sampleDataLoaded));
    if (d.household?.healthProfile) setProfile(d.household.healthProfile);
    setHelperUrl(d.helperUrl || '');
    setHelperQr(d.helperQrDataUrl || '');
    setGeminiOk(Boolean(d.geminiConfigured));
    setMaskedKey(d.maskedGeminiKey || '');
    setSmtpOk(Boolean(d.smtpConfigured));
    if (d.aiUsageThisMonth) setAiUsage(d.aiUsageThisMonth);
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    setSavedMsg('');
    const payload: Record<string, unknown> = {
      name,
      lowFloatThresholdSgd: Number(lowFloat || 50),
      alertEmails,
      pantryDeductionEnabled: pantryDeduct,
      healthProfile: profile,
    };
    if (geminiKeyInput.trim()) {
      payload.geminiApiKey = geminiKeyInput.trim();
    }
    const res = await fetch('/api/household', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setGeminiKeyInput('');
      setSavedMsg('Settings, Gemini API Key & Household Health Profile saved!');
      await loadSettings();
    }
  };

  const handleRegenerateLink = async () => {
    if (!window.confirm('Regenerate Helper Portal Magic Link? The old link on her phone will stop working.')) return;
    await fetch('/api/household', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerateHelperToken: true }),
    });
    await loadSettings();
  };

  const copyHelperLink = () => {
    navigator.clipboard.writeText(helperUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClearSampleData = async () => {
    if (!window.confirm('Remove the 6 sample starter recipes and unused sample ingredients? Your own recipes will not be touched.')) return;
    setSampleBusy(true);
    try {
      await fetch('/api/onboarding', { method: 'DELETE' });
      setSavedMsg('Sample starter data cleared cleanly!');
      await loadSettings();
    } finally {
      setSampleBusy(false);
    }
  };

  const handleLoadSampleData = async () => {
    setSampleBusy(true);
    try {
      await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loadSampleData: true }),
      });
      setSavedMsg('Loaded 6 Singapore starter recipes & 25 staple ingredients!');
      await loadSettings();
    } finally {
      setSampleBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Settings & Helper Portal</h1>
        <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
          Manage your Helper Magic Link, Household Health Profile (used by Calendar & Sous-Chef AI), and full data backups.
        </p>
      </div>

      {savedMsg ? (
        <div
          className="p-3 rounded-xl border text-xs sm:text-sm flex items-center gap-2"
          style={{ borderColor: 'var(--emerald)', backgroundColor: 'rgba(16,185,129,0.12)', color: 'var(--emerald)' }}
        >
          <Check className="w-4 h-4" />
          {savedMsg}
        </div>
      ) : null}

      {/* 1. Dedicated Helper Portal Card */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">Dedicated Helper Portal (Zero-Login Magic Link)</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Scan this QR code on your helper’s phone and tap &quot;Add to Home Screen&quot;. Supports EN / Tagalog / Bahasa Indonesia.
            </p>
          </div>
          {helperUrl ? (
            <Link
              href={helperUrl.replace(/^https?:\/\/[^/]+/, '')}
              className="px-3 py-1.5 text-xs font-semibold btn-primary inline-flex items-center gap-1.5 shrink-0"
            >
              Preview
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          ) : null}
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          {helperQr ? (
            <img
              src={helperQr}
              alt="Helper Portal QR Code"
              className="w-36 h-36 rounded-xl bg-white p-2 shrink-0"
            />
          ) : null}
          <div className="flex-1 space-y-2.5 w-full">
            <input type="text" readOnly value={helperUrl} className="input-field text-xs font-mono" />
            <div className="flex flex-wrap gap-2">
              <button onClick={copyHelperLink} className="px-3.5 py-2 text-xs font-semibold btn-primary inline-flex items-center gap-1.5 cursor-pointer">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied!' : 'Copy Magic Link'}
              </button>
              <button onClick={handleRegenerateLink} className="px-3.5 py-2 text-xs font-semibold btn-ghost inline-flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate Link
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Household Health & Sous-Chef AI Profile */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-base font-bold">Household Health Profile (Sous-Chef AI & Calendar Goals)</h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Daily Kcal Max</label>
            <input
              type="number"
              value={profile.dailyKcalMax}
              onChange={(e) => setProfile({ ...profile, dailyKcalMax: Number(e.target.value) })}
              className="input-field tabular-nums"
            />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Protein Goal (g)</label>
            <input
              type="number"
              value={profile.dailyProteinMax}
              onChange={(e) => setProfile({ ...profile, dailyProteinMax: Number(e.target.value) })}
              className="input-field tabular-nums"
            />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Carbs Max (g)</label>
            <input
              type="number"
              value={profile.dailyCarbMax}
              onChange={(e) => setProfile({ ...profile, dailyCarbMax: Number(e.target.value) })}
              className="input-field tabular-nums"
            />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Fat Goal (g)</label>
            <input
              type="number"
              value={profile.dailyFatMax}
              onChange={(e) => setProfile({ ...profile, dailyFatMax: Number(e.target.value) })}
              className="input-field tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Household Members & Context</label>
            <textarea
              rows={2}
              value={profile.householdSummary}
              onChange={(e) => setProfile({ ...profile, householdSummary: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Dietary Rules & Kid Preferences</label>
            <textarea
              rows={3}
              value={profile.dietaryRules}
              onChange={(e) => setProfile({ ...profile, dietaryRules: e.target.value })}
              className="input-field text-xs"
            />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Batch Prep & Helper SOP Style</label>
            <textarea
              rows={2}
              value={profile.logisticsNotes}
              onChange={(e) => setProfile({ ...profile, logisticsNotes: e.target.value })}
              className="input-field text-xs"
            />
          </div>
        </div>
      </div>

      {/* 3. Cash Float, Alerts & Data Custody */}
      <div className="surface-card p-5 space-y-4">
        <h2 className="text-base font-bold">Household & Alert Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Household Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>Low Cash Float Alert Threshold (SGD $)</label>
            <input
              type="number"
              value={lowFloat}
              onChange={(e) => setLowFloat(Number(e.target.value))}
              className="input-field tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
            Gemini API Key (BYOK — powers Sous-Chef AI, Receipt OCR & Tagalog/Bahasa translations)
          </label>
          <input
            type="password"
            placeholder={maskedKey ? `Saved (${maskedKey}) — paste new key to replace` : 'Paste your Google AI Studio API key (AIza...)'}
            value={geminiKeyInput}
            onChange={(e) => setGeminiKeyInput(e.target.value)}
            className="input-field font-mono text-xs"
          />
        </div>
        <div>
          <label className="text-xs block mb-1" style={{ color: 'var(--text-secondary)' }}>
            Alert Emails (comma-separated)
          </label>
          <input type="text" value={alertEmails} onChange={(e) => setAlertEmails(e.target.value)} className="input-field" />
        </div>
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={pantryDeduct} onChange={(e) => setPantryDeduct(e.target.checked)} />
          <span>Enable automatic Pantry Inventory deduction inside Grocery Engine (keep OFF until Phase 2 cleaning)</span>
        </label>

        <button onClick={handleSave} className="px-5 py-2.5 text-sm btn-primary cursor-pointer">
          Save All Settings
        </button>
      </div>

      {/* 4. AI Status & Data Custody Backup */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
            Self-Custody & AI Usage (This Month)
          </div>
          <div className="text-xs tabular-nums flex flex-wrap gap-3" style={{ color: 'var(--text-secondary)' }}>
            <span>Gemini Key: {geminiOk ? '✅ Active' : '⚠️ Set in .env'}</span>
            <span>Email SMTP: {smtpOk ? '✅ Active' : 'Optional (.env)'}</span>
            <span>AI Calls: {aiUsage.calls}</span>
            <span>Tokens: {(aiUsage.promptTokens + aiUsage.outputTokens).toLocaleString()}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {sampleLoaded ? (
            <button
              onClick={handleClearSampleData}
              disabled={sampleBusy}
              className="px-4 py-2.5 text-xs font-semibold btn-ghost cursor-pointer"
              style={{ color: 'var(--amber)' }}
            >
              {sampleBusy ? 'Clearing...' : 'Clear Sample Data'}
            </button>
          ) : (
            <button
              onClick={handleLoadSampleData}
              disabled={sampleBusy}
              className="px-4 py-2.5 text-xs font-semibold btn-ghost cursor-pointer"
            >
              {sampleBusy ? 'Loading...' : 'Load Starter Pack'}
            </button>
          )}
          <a
            href="/api/export"
            className="px-4 py-2.5 text-xs font-semibold btn-ghost inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Full JSON Backup
          </a>
        </div>
      </div>
    </div>
  );
}
