import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kamu Bildirim Sepeti',
    short_name: 'Kamu Sepeti',
    description:
      'Kariyer Kapısı, SBB Kamu İlan, İŞKUR ve Resmî Gazete kamu personel alımı ilanları ile KPSS merkezi yerleştirme arşivi.',
    id: '/',
    lang: 'tr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#b91c1c',
    icons: [
      { src: '/icons/kbs-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/kbs-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/kbs-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
