import crypto from 'crypto';
import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold, parseHealthProfile } from '@/lib/household';
import { computeFloatSummary } from '@/lib/calculations';

export async function GET(request: Request) {
  const household = await getActiveHousehold();
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') ||
    new URL(request.url).origin;
  const helperUrl = `${origin}/helper/${household.helperToken}`;
  const helperQrDataUrl = await QRCode.toDataURL(helperUrl, { width: 220, margin: 1 });

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [aiLogs, topUps, receipts, flaggedItemsCount] = await Promise.all([
    prisma.aiUsageLog.aggregate({
      where: { householdId: household.id, createdAt: { gte: startOfMonth } },
      _count: { id: true },
      _sum: { promptTokens: true, outputTokens: true },
    }),
    prisma.floatTopUp.findMany({ where: { householdId: household.id }, select: { amountSgd: true } }),
    prisma.receipt.findMany({
      where: { householdId: household.id },
      select: { paymentSource: true, scanStatus: true, receiptTotalSgd: true, receiptDate: true },
    }),
    prisma.receiptLineItem.count({
      where: {
        householdId: household.id,
        reviewStatus: 'Needs_Review',
        receipt: { scanStatus: { not: 'Deleted' } },
      },
    }),
  ]);

  const floatSummary = computeFloatSummary(topUps, receipts, household.lowFloatThresholdSgd);

  const effectiveKey = household.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
  const maskedGeminiKey = effectiveKey ? `••••••••${effectiveKey.slice(-4)}` : '';
  const { geminiApiKey: _hidden, ...safeHousehold } = household;
  void _hidden;

  return NextResponse.json({
    household: {
      ...safeHousehold,
      healthProfile: parseHealthProfile(household.healthProfileJson),
    },
    helperUrl,
    helperQrDataUrl,
    geminiConfigured: Boolean(effectiveKey),
    maskedGeminiKey,
    smtpConfigured: Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()),
    aiUsageThisMonth: {
      calls: aiLogs._count.id,
      promptTokens: aiLogs._sum.promptTokens || 0,
      outputTokens: aiLogs._sum.outputTokens || 0,
    },
    floatSummary,
    flaggedItemsCount,
  });
}

export async function PATCH(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const data: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body.lowFloatThresholdSgd === 'number') data.lowFloatThresholdSgd = body.lowFloatThresholdSgd;
  if (typeof body.alertEmails === 'string') data.alertEmails = body.alertEmails.trim();
  if (typeof body.geminiApiKey === 'string') data.geminiApiKey = body.geminiApiKey.trim();
  if (typeof body.pantryDeductionEnabled === 'boolean') data.pantryDeductionEnabled = body.pantryDeductionEnabled;
  if (body.healthProfile && typeof body.healthProfile === 'object') {
    data.healthProfileJson = JSON.stringify(body.healthProfile, null, 2);
  }
  if (body.regenerateHelperToken === true) {
    data.helperToken = crypto.randomBytes(12).toString('hex');
  }

  const updated = await prisma.household.update({
    where: { id: household.id },
    data,
  });

  return NextResponse.json({
    household: {
      ...updated,
      healthProfile: parseHealthProfile(updated.healthProfileJson),
    },
  });
}
