import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getActiveHousehold } from '@/lib/household';
import { clearStarterPack, loadStarterPack } from '@/lib/starterPack';

export async function POST(request: Request) {
  const household = await getActiveHousehold();
  const body = await request.json();

  const data: Record<string, unknown> = {
    onboardingCompleted: true,
  };
  if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body.lowFloatThresholdSgd === 'number') data.lowFloatThresholdSgd = body.lowFloatThresholdSgd;
  if (typeof body.alertEmails === 'string') data.alertEmails = body.alertEmails.trim();
  if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) {
    data.geminiApiKey = body.geminiApiKey.trim();
  }
  if (body.healthProfile && typeof body.healthProfile === 'object') {
    data.healthProfileJson = JSON.stringify(body.healthProfile, null, 2);
  }

  await prisma.household.update({
    where: { id: household.id },
    data,
  });

  if (body.loadSampleData === true) {
    await loadStarterPack(household.id);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const household = await getActiveHousehold();
  await clearStarterPack(household.id);
  return NextResponse.json({ ok: true });
}
