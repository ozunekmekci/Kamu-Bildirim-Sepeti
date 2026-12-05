import { candidateForRequest } from '@/modules/matching/active-candidate';
import { NextResponse } from 'next/server';
import { getUserBillingState } from '@/modules/billing';
import { getDb } from '@/modules/db';
import {
  getAuthenticatedUser,
  getSessionTokenFromRequest,
  getUserProfile,
} from '@/modules/identity';
import { matchAnnouncementsForProfile } from '@/modules/matching';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  if (!user) {
    return NextResponse.json(
      { error: 'Oturum açmanız gerekiyor.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }

  const [profile, billing, openAnnouncements] = await Promise.all([
    getUserProfile(db, user.id),
    getUserBillingState(db, user.id),
    db.listAnnouncements({ status: 'acik' }),
  ]);

  const candidate = await candidateForRequest(db, user.id, profile, request, billing.entitlements.canUseProfileMatch);
  if (!candidate) return NextResponse.json({ error: 'Aday profili bulunamadı.' }, { status: 404 });
  const evaluated = matchAnnouncementsForProfile(candidate.profile, openAnnouncements, true);
  const matched = evaluated.filter((item) => item.evaluation.eligible);
  const locked = !billing.entitlements.canUseProfileMatch;
  const profileConfigured = Boolean(
    candidate.profile.educationLevel ||
      candidate.profile.departmentId ||
      candidate.profile.kpssScoreType ||
      candidate.profile.kpssScore !== null ||
      candidate.profile.residenceCity ||
      candidate.profile.qualificationCodes.length > 0 ||
      Object.values(candidate.profile.watchPreferences ?? {}).some((values) => values.length > 0),
  );

  return NextResponse.json(
    {
      locked,
      candidateName: candidate.name,
      items: locked ? [] : matched,
      totalMatches: matched.length,
      evaluatedCount: evaluated.length,
      profileConfigured,
      plan: billing.entitlements.plan,
    },
    { status: 200 },
  );
}
