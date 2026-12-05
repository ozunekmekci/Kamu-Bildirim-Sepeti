export const dynamic = 'force-dynamic';

export function GET() {
  const fingerprint = process.env.ANDROID_PLAY_CERT_SHA256?.trim().toUpperCase();
  if (!fingerprint || !/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint)) {
    return Response.json([], { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return Response.json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'com.ozunekmekci.kamubildirimsepeti',
      sha256_cert_fingerprints: [fingerprint],
    },
  }], { headers: { 'Cache-Control': 'public, max-age=300' } });
}
