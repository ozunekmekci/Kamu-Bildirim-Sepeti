import { getUserBillingState } from '@/modules/billing';
import { getDb } from '@/modules/db';
import { getAuthenticatedUser, getSessionTokenFromRequest, IdentityError } from '@/modules/identity';
import { buildUpdatedProfile, createEmptyProfile } from '@/modules/identity/service';

export const dynamic = 'force-dynamic';

async function getContext(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  const premium = user ? (await getUserBillingState(db, user.id)).entitlements.canUseProfileMatch : false;
  return { db, user, premium };
}

export async function GET(request: Request) {
  const { db, user, premium } = await getContext(request);
  if (!user) return Response.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
  const profiles = premium ? await db.listNamedProfiles(user.id) : [];
  return Response.json({ profiles, canAddProfiles: premium });
}

export async function PUT(request: Request) {
  const { db, user, premium } = await getContext(request);
  if (!user) return Response.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
  if (!premium) return Response.json({ error: 'Ek aday profilleri Premium üyelik gerektirir.' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const slot = body?.slot;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const input = body?.profile;
  if ((slot !== 2 && slot !== 3) || !name || name.length > 48 ||
      typeof input !== 'object' || !input || Array.isArray(input) ||
      typeof body.alertsEnabled !== 'boolean' ||
      [input.driverLicenses, input.certificates, input.qualificationCodes].some((list) =>
        list !== undefined && (!Array.isArray(list) || list.length > 100 ||
          list.some((entry) => typeof entry !== 'string' || entry.length > 120))) ||
      [input.departmentId, input.residenceCity].some((value) => value != null &&
        (typeof value !== 'string' || value.length > 120))) {
    return Response.json({ error: 'Profil adını ve alanlarını kontrol edin.' }, { status: 400 });
  }
  try {
    const existing = (await db.listNamedProfiles(user.id)).find((item) => item.slot === slot);
    const profile = buildUpdatedProfile(existing?.profile ?? createEmptyProfile(user.id), input);
    const candidate = { slot, name, profile, alertsEnabled: body.alertsEnabled };
    await db.upsertNamedProfile(user.id, candidate);
    return Response.json({ candidate });
  } catch (err) {
    if (err instanceof IdentityError) return Response.json({ error: err.message }, { status: err.status });
    throw err;
  }
}

export async function DELETE(request: Request) {
  const { db, user } = await getContext(request);
  if (!user) return Response.json({ error: 'Oturum açmanız gerekiyor.' }, { status: 401 });
  const slot = new URL(request.url).searchParams.get('slot');
  if (slot !== '2' && slot !== '3') return Response.json({ error: 'Geçerli bir profil seçin.' }, { status: 400 });
  return Response.json({ removed: await db.deleteNamedProfile(user.id, slot === '2' ? 2 : 3) });
}
