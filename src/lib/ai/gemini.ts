import { prisma } from '../prisma';

export interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  fileData?: { mimeType?: string; fileUri: string };
}

export interface GeminiCallOptions {
  householdId: string;
  feature: 'sous_chef' | 'receipt_ocr' | 'translation';
  systemInstruction: string;
  contents: { role: 'user' | 'model'; parts: GeminiPart[] }[];
  responseSchema?: Record<string, unknown>;
  temperature?: number;
  model?: string;
}

export async function callGeminiJson<T = unknown>(opts: GeminiCallOptions): Promise<T> {
  const hh = await prisma.household.findUnique({
    where: { id: opts.householdId },
    select: { geminiApiKey: true },
  });
  const apiKey = hh?.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Missing Gemini API Key. Open Settings in the app (or .env) and save your Google AI Studio GEMINI_API_KEY.'
    );
  }

  const model = opts.model || process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: opts.systemInstruction }],
    },
    contents: opts.contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.2,
      responseMimeType: 'application/json',
      ...(opts.responseSchema ? { responseSchema: opts.responseSchema } : {}),
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}: ${rawText.slice(0, 400)}`);
  }

  const parsed = JSON.parse(rawText);
  const usage = parsed.usageMetadata || {};
  await prisma.aiUsageLog
    .create({
      data: {
        householdId: opts.householdId,
        feature: opts.feature,
        model,
        promptTokens: Number(usage.promptTokenCount || 0),
        outputTokens: Number(usage.candidatesTokenCount || 0),
      },
    })
    .catch(() => {});

  const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  return JSON.parse(text) as T;
}
