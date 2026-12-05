import { NextResponse } from 'next/server';
import { getUserBillingState } from '@/modules/billing';
import { getDb } from '@/modules/db';
import { getAuthenticatedUser, getSessionTokenFromRequest } from '@/modules/identity';
import {
  listSavedForUser,
  removeSavedForUser,
  saveAnnouncementForUser,
  TrackingError,
} from '@/modules/tracking';

export const dynamic = 'force-dynamic';

function isD1WriteQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /exceeded D1|daily row write limit|code:\s*7500/i.test(msg);
}

function handleUnexpectedSavedError(action: 'POST' | 'PATCH' | 'DELETE', err: unknown, fallbackMessage: string) {
  console.error(
    `[api/saved] ${action} failed:`,
    err instanceof Error ? `${err.name}: ${err.message}` : String(err),
  );
  if (isD1WriteQuotaError(err)) {
    return NextResponse.json(
      {
        error: 'Veritabanı günlük işlem limiti geçici olarak doldu. 03:00 (TSİ) sonrası otomatik açılacaktır.',
        code: 'DB_QUOTA_EXCEEDED',
      },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { error: fallbackMessage, code: 'INTERNAL_ERROR' },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  if (!user) {
    return NextResponse.json(
      { error: 'Oturum açmanız gerekiyor.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }

  const [items, billing] = await Promise.all([
    listSavedForUser(db, user.id),
    getUserBillingState(db, user.id),
  ]);

  return NextResponse.json(
    {
      items,
      savedIds: items.map((entry) => entry.announcement.id),
      count: items.length,
      limit: billing.entitlements.maxSaved,
      plan: billing.entitlements.plan,
    },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  if (!user) {
    return NextResponse.json(
      { error: 'Oturum açmanız gerekiyor.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Geçersiz istek gövdesi.', code: 'INVALID_JSON' },
      { status: 400 },
    );
  }

  try {
    const announcementId = typeof body.announcementId === 'string' ? body.announcementId : '';
    const saved = await saveAnnouncementForUser(db, user.id, announcementId);
    return NextResponse.json({ saved }, { status: 201 });
  } catch (err) {
    if (err instanceof TrackingError) {
      return NextResponse.json(
        { error: err.message, code: err.code, ...(err.meta ?? {}) },
        { status: err.status },
      );
    }
    return handleUnexpectedSavedError('POST', err, 'İlan kaydedilirken hata oluştu.');
  }
}

export async function PATCH(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  if (!user) {
    return NextResponse.json({ error: 'Oturum açmanız gerekiyor.', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const id = body?.announcementId;
  if (typeof id === 'string' && id.trim() && body?.checklistItem !== undefined) {
    const item = typeof body.checklistItem === 'string' ? body.checklistItem.trim() : '';
    const checked = body.checked;
    if (!item || item.length > 160 || typeof checked !== 'boolean') {
      return NextResponse.json({ error: 'Geçerli bir belge adı girin.' }, { status: 400 });
    }
    try {
      if (!await db.setChecklistItem(user.id, id, item, checked)) {
        return NextResponse.json({ error: 'Kayıtlı ilan bulunamadı veya 30 belge sınırına ulaşıldı.' }, { status: 409 });
      }
      return NextResponse.json({ checklistItem: item, checked });
    } catch (err) {
      return handleUnexpectedSavedError('PATCH', err, 'Belge durumu kaydedilemedi.');
    }
  }

  const progress = body?.applicationProgress;
  if (typeof id !== 'string' || !id.trim() ||
      (progress !== 'saved' && progress !== 'preparing' && progress !== 'applied')) {
    return NextResponse.json({ error: 'Geçerli bir ilan ve başvuru durumu seçin.' }, { status: 400 });
  }

  try {
    const updated = await db.updateApplicationProgress(user.id, id, progress);
    if (!updated) return NextResponse.json({ error: 'Kayıtlı ilan bulunamadı.' }, { status: 404 });
    return NextResponse.json({ applicationProgress: progress });
  } catch (err) {
    return handleUnexpectedSavedError('PATCH', err, 'Başvuru durumu kaydedilemedi.');
  }
}

export async function DELETE(request: Request) {
  const db = await getDb();
  const user = await getAuthenticatedUser(db, getSessionTokenFromRequest(request));
  if (!user) {
    return NextResponse.json(
      { error: 'Oturum açmanız gerekiyor.', code: 'UNAUTHORIZED' },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  let announcementId = url.searchParams.get('announcementId') ?? '';

  if (!announcementId) {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body.announcementId === 'string') {
        announcementId = body.announcementId;
      }
    } catch {
      // Query param or empty body handled below
    }
  }

  try {
    const removed = await removeSavedForUser(db, user.id, announcementId);
    return NextResponse.json({ removed }, { status: 200 });
  } catch (err) {
    if (err instanceof TrackingError) {
      return NextResponse.json(
        { error: err.message, code: err.code, ...(err.meta ?? {}) },
        { status: err.status },
      );
    }
    return handleUnexpectedSavedError('DELETE', err, 'Kayıtlı ilan kaldırılırken hata oluştu.');
  }
}
