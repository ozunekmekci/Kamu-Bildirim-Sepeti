import { updateDescription, updateTitle } from '@/modules/announcements/followup';
import { resolveOfficialLink } from '@/modules/announcements/official-link';
import type { Announcement } from '@/modules/announcements/types';
import type { AnnouncementUpdate } from '@/modules/db/types';

export function AnnouncementUpdates({ updates, announcement }: {
  updates: AnnouncementUpdate[];
  announcement: Announcement;
}) {
  if (updates.length === 0) return null;
  return (
    <section aria-label="İlan değişiklikleri" className="border border-slate-300 dark:border-slate-700 p-3 space-y-2">
      <h3 className="font-bold text-sm">İlan değişiklikleri ve sonraki duyurular</h3>
      <ul className="space-y-2">
        {updates.map((update) => (
          <li key={update.id} className="text-sm tabular-nums">
            <p className="font-semibold">{updateTitle(update)}</p>
            <p>{updateDescription(update)}</p>
            <a href={resolveOfficialLink({ ...announcement, cancellationUrl: undefined, sourceUrl: update.officialUrl }).href}
              target="_blank" rel="noreferrer" className="inline-flex items-center min-h-[44px] underline">
              Resmî metni aç
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
