import type { DatabaseAdapter, UserProfile } from '@/modules/db/types';

export async function candidateForRequest(
  db: DatabaseAdapter,
  userId: string,
  profile: UserProfile,
  request: Request,
  canUseProfileMatch: boolean,
) {
  const slot = new URL(request.url).searchParams.get('candidate');
  if (canUseProfileMatch && (slot === '2' || slot === '3')) {
    return (await db.listNamedProfiles(userId)).find((candidate) => String(candidate.slot) === slot) ?? null;
  }
  return { slot: 1, name: 'Ana profil', profile };
}
