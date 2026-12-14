import crypto from 'crypto';
import { prisma } from './prisma';
import { DEFAULT_HEALTH_PROFILE, HealthProfile } from './constants';

export async function getActiveHousehold() {
  let household = await prisma.household.findFirst({
    orderBy: { createdAt: 'asc' },
  });

  if (!household) {
    household = await prisma.household.create({
      data: {
        name: 'My Household',
        currency: 'SGD',
        helperToken: crypto.randomBytes(12).toString('hex'),
        lowFloatThresholdSgd: 50,
        alertEmails: '',
        pantryDeductionEnabled: false,
        onboardingCompleted: false,
        sampleDataLoaded: false,
        healthProfileJson: JSON.stringify(DEFAULT_HEALTH_PROFILE, null, 2),
      },
    });
  }

  return household;
}

export async function getHouseholdByHelperToken(token: string) {
  if (!token || token.length < 8) return null;
  return prisma.household.findUnique({
    where: { helperToken: token },
  });
}

export function parseHealthProfile(rawJson?: string | null): HealthProfile {
  if (!rawJson) return DEFAULT_HEALTH_PROFILE;
  try {
    const parsed = JSON.parse(rawJson);
    return { ...DEFAULT_HEALTH_PROFILE, ...parsed };
  } catch {
    return DEFAULT_HEALTH_PROFILE;
  }
}
