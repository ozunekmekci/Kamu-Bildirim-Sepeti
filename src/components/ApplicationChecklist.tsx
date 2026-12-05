'use client';

import { useState } from 'react';

const suggested = ['Kimlik belgesi', 'Mezuniyet belgesi', 'KPSS sonuç belgesi', 'Başvuru formu'];

export function ApplicationChecklist({ announcementId, initial }: { announcementId: string; initial: string[] }) {
  const [checked, setChecked] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [custom, setCustom] = useState('');

  async function update(item: string, value: boolean) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/saved', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ announcementId, checklistItem: item, checked: value }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Belge durumu kaydedilemedi.');
      setChecked((items) => value ? [...new Set([...items, result.checklistItem])] : items.filter((entry) => entry !== item));
      setCustom('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Belge durumu kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="border border-slate-300 dark:border-slate-700 px-3 text-sm">
      <summary className="min-h-[44px] py-3 font-semibold cursor-pointer">Belge hazırlığı ({checked.length} hazır)</summary>
      <p>Gerekli belgeleri resmî ilandan kontrol edip hazırladıklarınızı işaretleyin.</p>
      <fieldset disabled={busy} className="py-2">
        <legend className="sr-only">Hazırlanan belgeler</legend>
        {[...new Set([...suggested, ...checked])].map((item) => (
          <label key={item} className="flex min-h-[44px] items-center gap-2">
            <input type="checkbox" checked={checked.includes(item)} onChange={(event) => void update(item, event.target.checked)} />
            {item}
          </label>
        ))}
        <form className="flex flex-wrap gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (custom.trim()) void update(custom.trim(), true);
        }}>
          <input value={custom} onChange={(event) => setCustom(event.target.value)} maxLength={160}
            className="border border-slate-400 dark:border-slate-600 bg-transparent px-2 min-h-[44px] flex-1"
            aria-label="Hazırlanan diğer belge" placeholder="Diğer belge adı" />
          <button className="border border-slate-400 dark:border-slate-600 px-3 min-h-[44px]" disabled={!custom.trim()}>
            Hazır olarak ekle
          </button>
        </form>
      </fieldset>
      {error && <p role="alert" className="pb-2">{error}</p>}
    </details>
  );
}
