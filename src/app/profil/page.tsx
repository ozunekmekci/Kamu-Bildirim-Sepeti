'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { User, CheckCircle2, AlertCircle, Lock, RefreshCw, SlidersHorizontal } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { DEPARTMENTS } from '@/data/departments';
import { EMPTY_WATCH_PREFERENCES, TURKISH_CITIES, WATCH_REGIONS, type WatchPreferences, type WatchRegion } from '@/data/locations';
import type { MilitaryStatus } from '@/modules/announcements/types';
import type { EducationLevel, KpssScoreType } from '@/modules/db/types';
import { compareProfileScenarios, type ProfileScenarioComparison } from '@/modules/analytics';
import type { MatchingProfileInput } from '@/modules/matching';

import type { CandidateSlot, NamedCandidateProfile } from '@/modules/db/types';

const DRIVER_LICENSE_OPTIONS = ['B', 'A2', 'A', 'C', 'D', 'E'];
const SCENARIO_LICENSE_OPTIONS = ['B', 'D', 'E'];
const COMMON_CERTIFICATES = ['6225', 'YDS-A', 'YDS-B', 'YDS-C', 'YDS-D'];

export default function ProfilPage() {
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [profiles, setProfiles] = useState<NamedCandidateProfile[]>([]);
  const [canAddProfiles, setCanAddProfiles] = useState(false);
  const [slot, setSlot] = useState<1 | CandidateSlot>(1);
  const [candidateName, setCandidateName] = useState('');
  const [candidateAlerts, setCandidateAlerts] = useState(true);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel | ''>('');
  const [departmentId, setDepartmentId] = useState('');
  const [kpssScoreType, setKpssScoreType] = useState<KpssScoreType | ''>('');
  const [kpssScore, setKpssScore] = useState('');
  const [residenceCity, setResidenceCity] = useState('');
  const [militaryStatus, setMilitaryStatus] = useState<MilitaryStatus | ''>('');
  const [driverLicenses, setDriverLicenses] = useState<string[]>([]);
  const [certificates, setCertificates] = useState<string[]>([]);
  const [customCertificates, setCustomCertificates] = useState('');
  const [qualificationCodesText, setQualificationCodesText] = useState('');

  const [watchTitles, setWatchTitles] = useState('');
  const [watchInstitutions, setWatchInstitutions] = useState('');
  const [watchCities, setWatchCities] = useState<string[]>([]);
  const [watchRegions, setWatchRegions] = useState<WatchRegion[]>([]);

  const [scenarioScore, setScenarioScore] = useState('');
  const [scenarioCity, setScenarioCity] = useState('');
  const [scenarioLicenses, setScenarioLicenses] = useState<string[]>([]);
  const [scenarioError, setScenarioError] = useState<string | null>(null);
  const [scenarioResult, setScenarioResult] = useState<ProfileScenarioComparison | null>(null);

  const applyProfileData = useCallback(
    (data: {
      user?: { fullName?: string | null; phone?: string | null };
      profile?: {
        educationLevel?: EducationLevel | null;
        departmentId?: string | null;
        kpssScoreType?: KpssScoreType | null;
        kpssScore?: number | null;
        residenceCity?: string | null;
        militaryStatus?: MilitaryStatus | null;
        driverLicenses?: string[];
        certificates?: string[];
        qualificationCodes?: string[];
        watchPreferences?: WatchPreferences;
      };
    }) => {
      setFullName(data.user?.fullName ?? '');
      setPhone(data.user?.phone ?? '');
      const p = data.profile ?? {};
      setEducationLevel(p.educationLevel ?? '');
      setDepartmentId(p.departmentId ?? '');
      setKpssScoreType(p.kpssScoreType ?? '');
      setKpssScore(p.kpssScore !== null && p.kpssScore !== undefined ? String(p.kpssScore) : '');
      setResidenceCity(p.residenceCity ?? '');
      setMilitaryStatus(p.militaryStatus ?? '');
      setDriverLicenses(p.driverLicenses ?? []);
      const knownCerts = (p.certificates ?? []).filter((c) => COMMON_CERTIFICATES.includes(c));
      const extraCerts = (p.certificates ?? []).filter((c) => !COMMON_CERTIFICATES.includes(c));
      setCertificates(knownCerts);
      setCustomCertificates(extraCerts.join(', '));
      setQualificationCodesText((p.qualificationCodes ?? []).join(', '));
      const watch = p.watchPreferences ?? EMPTY_WATCH_PREFERENCES;
      setWatchTitles(watch.titles.join(', '));
      setWatchInstitutions(watch.institutions.join(', '));
      setWatchCities(watch.cities);
      setWatchRegions(watch.regions);
      setScenarioScore(p.kpssScore !== null && p.kpssScore !== undefined ? String(p.kpssScore) : '');
      setScenarioCity(p.residenceCity ?? '');
      setScenarioLicenses(p.driverLicenses ?? []);
    },
    []
  );

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthRequired(false);
    try {
      const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
      const meData = meRes.ok
        ? ((await meRes.json()) as { authenticated?: boolean })
        : null;
      if (meData && meData.authenticated === false) {
        setAuthRequired(true);
        return;
      }

      const [res, candidates] = await Promise.all([
        fetch('/api/profile', { cache: 'no-store' }),
        fetch('/api/profile/candidates', { cache: 'no-store' }).catch(() => null),
      ]);
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (!res.ok) {
        setError('Profil bilgileri yüklenemedi.');
        return;
      }
      const data = (await res.json()) as Parameters<typeof applyProfileData>[0];
      applyProfileData(data);
      setSlot(1);
      if (candidates?.ok) {
        const options = await candidates.json() as { profiles: NamedCandidateProfile[]; canAddProfiles: boolean };
        setProfiles(options.profiles);
        setCanAddProfiles(options.canAddProfiles);
      }
    } catch {
      setError('Sunucuya bağlanılamadı.');
    } finally {
      setLoading(false);
    }
  }, [applyProfileData]);

  useEffect(() => {
    void Promise.resolve().then(loadProfile);
  }, [loadProfile]);

  function selectProfile(next: 1 | CandidateSlot) {
    setError(null);
    setSuccess(null);
    if (next === 1) {
      void loadProfile();
      return;
    }
    const candidate = profiles.find((entry) => entry.slot === next);
    setSlot(next);
    setCandidateName(candidate?.name ?? '');
    setCandidateAlerts(candidate?.alertsEnabled ?? true);
    applyProfileData({ profile: candidate?.profile });
  }

  async function removeProfile() {
    if (slot === 1 || !window.confirm('Bu aday profili silinsin mi?')) return;
    setSaving(true);
    try {
      const response = await fetch('/api/profile/candidates?slot=' + slot, { method: 'DELETE' });
      if (!response.ok) throw new Error('Aday profili silinemedi.');
      await loadProfile();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aday profili silinemedi.');
    } finally {
      setSaving(false);
    }
  }

  const filteredDepartments = useMemo(() => {
    if (!educationLevel) return DEPARTMENTS;
    return DEPARTMENTS.filter((d) => d.ogrenimDuzeyi === educationLevel);
  }, [educationLevel]);

  const handleToggleLicense = (lic: string) => {
    setDriverLicenses((prev) =>
      prev.includes(lic) ? prev.filter((item) => item !== lic) : [...prev, lic]
    );
  };

  const handleToggleScenarioLicense = (lic: string) => {
    setScenarioLicenses((prev) =>
      prev.includes(lic) ? prev.filter((item) => item !== lic) : [...prev, lic]
    );
  };

  const handleCompareScenario = () => {
    setScenarioError(null);

    let baseScore: number | null = null;
    if (kpssScore.trim() !== '') {
      const parsed = Number(kpssScore.replace(',', '.'));
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
        setScenarioError('Mevcut KPSS puanı 0 ile 100 arasında olmalıdır.');
        return;
      }
      baseScore = parsed;
    }

    let altScore: number | null = baseScore;
    if (scenarioScore.trim() !== '') {
      const parsedAlt = Number(scenarioScore.replace(',', '.'));
      if (Number.isNaN(parsedAlt) || parsedAlt < 0 || parsedAlt > 100) {
        setScenarioError('Alternatif KPSS puanı 0 ile 100 arasında olmalıdır.');
        return;
      }
      altScore = parsedAlt;
    }

    const combinedCerts = Array.from(
      new Set([
        ...certificates,
        ...customCertificates
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
      ])
    );
    const codes = Array.from(
      new Set(
        qualificationCodesText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );

    const baseProfile: MatchingProfileInput = {
      educationLevel: educationLevel || null,
      departmentId: departmentId || null,
      kpssScoreType: kpssScoreType || null,
      kpssScore: baseScore,
      residenceCity: residenceCity || null,
      militaryStatus: militaryStatus || null,
      driverLicenses,
      certificates: combinedCerts,
      qualificationCodes: codes,
    };

    const altProfile: MatchingProfileInput = {
      ...baseProfile,
      kpssScore: altScore,
      residenceCity: scenarioCity || residenceCity || null,
      driverLicenses: scenarioLicenses,
    };

    setScenarioResult(compareProfileScenarios(baseProfile, altProfile));
  };

  const handleToggleCertificate = (cert: string) => {
    setCertificates((prev) =>
      prev.includes(cert) ? prev.filter((item) => item !== cert) : [...prev, cert]
    );
  };

  const handleDepartmentChange = (nextDeptId: string) => {
    setDepartmentId(nextDeptId);
    const dept = DEPARTMENTS.find((d) => d.id === nextDeptId);
    if (dept) {
      if (!educationLevel) setEducationLevel(dept.ogrenimDuzeyi);
      if (!kpssScoreType) {
        setKpssScoreType(
          dept.ogrenimDuzeyi === 'lisans'
            ? 'P3'
            : dept.ogrenimDuzeyi === 'onlisans'
              ? 'P93'
              : 'P94'
        );
      }
      if (!qualificationCodesText.trim()) {
        const codes = [dept.nitelikKodu, dept.genelNitelikKodu, ...(dept.esdegerKodlar || [])];
        setQualificationCodesText(Array.from(new Set(codes)).join(', '));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    let parsedScore: number | null = null;
    if (kpssScore.trim() !== '') {
      parsedScore = Number(kpssScore.replace(',', '.'));
      if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        setError('KPSS puanı 0 ile 100 arasında olmalıdır.');
        return;
      }
    }

    const combinedCerts = [
      ...certificates,
      ...customCertificates
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
    ];
    const codes = qualificationCodesText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const profileInput = {
          fullName: fullName.trim() || null,
          phone: phone.trim() || null,
          educationLevel: educationLevel || null,
          departmentId: departmentId || null,
          kpssScoreType: kpssScoreType || null,
          kpssScore: parsedScore,
          residenceCity: residenceCity || null,
          militaryStatus: militaryStatus || null,
          driverLicenses,
          certificates: Array.from(new Set(combinedCerts)),
          qualificationCodes: Array.from(new Set(codes)),
          watchPreferences: {
            titles: watchTitles.split(',').map((title) => title.trim()).filter(Boolean),
            institutions: watchInstitutions.split(',').map((name) => name.trim()).filter(Boolean),
            cities: watchCities,
            regions: watchRegions,
          },
      };
      const extra = slot !== 1;
      const res = await fetch(extra ? '/api/profile/candidates' : '/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extra
          ? { slot, name: candidateName, alertsEnabled: candidateAlerts, profile: profileInput }
          : profileInput),
      });

      const data = (await res.json()) as { error?: string; candidate?: NamedCandidateProfile };
      if (!res.ok) {
        setError(data.error || 'Profil güncellenemedi.');
        return;
      }
      if (data.candidate) {
        const updated = data.candidate;
        setProfiles((previous) => [...previous.filter((entry) => entry.slot !== updated.slot), updated]);
      }
      setSuccess('Aday profiliniz başarıyla kaydedildi.');
    } catch {
      setError('Sunucuya bağlanılamadı. Lütfen tekrar deneyiniz.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-[#b91c1c] dark:text-[#ef4444] mb-1">
            <User className="w-4 h-4" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider">Aday Profili</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Eğitim, KPSS ve Nitelik Bilgilerim
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Bu bilgiler yalnızca &quot;Bana Uygun&quot; ilan eşleştirmesi için kullanılır ve üçüncü taraflarla paylaşılmaz.
          </p>
        </div>

        {loading && (
          <div
            role="status"
            className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400"
          >
            Profiliniz yükleniyor...
          </div>
        )}

        {!loading && authRequired && (
          <div className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-800 p-8 text-center space-y-3">
            <Lock className="w-7 h-7 text-[#b91c1c] dark:text-[#ef4444] mx-auto" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Profil Oluşturmak İçin Oturum Açın
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Öğrenim düzeyinizi ve KPSS bilgilerinizi kaydedip ilanlarla eşleştirmek için giriş yapın veya ücretsiz hesap oluşturun.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <Link
                href="/giris"
                className="min-h-[44px] px-4 py-2 bg-[#b91c1c] dark:bg-[#dc2626] text-white text-xs font-bold inline-flex items-center"
              >
                Giriş Yap
              </Link>
              <Link
                href="/kayit"
                className="min-h-[44px] px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center"
              >
                Ücretsiz Hesap Oluştur
              </Link>
            </div>
          </div>
        )}

        {!loading && !authRequired && (
          <>
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-800 p-5 sm:p-7 space-y-5"
          >
            {canAddProfiles && (
              <label className="block text-sm font-semibold">
                Düzenlenen aday profili
                <select value={slot} disabled={saving}
                  onChange={(event) => selectProfile(Number(event.target.value) as 1 | CandidateSlot)}
                  className="block min-h-[44px] w-full px-3 mt-1 border border-slate-300 dark:border-slate-700 bg-transparent">
                  <option value={1}>Ana profil</option>
                  {([2, 3] as const).map((position) => (
                    <option key={position} value={position}>
                      {profiles.find((entry) => entry.slot === position)?.name ?? 'Yeni aday profili ' + position}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {slot !== 1 && (
              <div className="space-y-2">
                <label className="block text-sm font-semibold">
                  Profil adı
                  <input value={candidateName} onChange={(event) => setCandidateName(event.target.value)}
                    required maxLength={48}
                    className="block min-h-[44px] w-full px-3 border border-slate-300 dark:border-slate-700 bg-transparent" />
                </label>
                <label className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input type="checkbox" checked={candidateAlerts}
                    onChange={(event) => setCandidateAlerts(event.target.checked)} />
                  Yeni ilan bildirimlerinde bu profili değerlendir
                </label>
                {profiles.some((entry) => entry.slot === slot) && (
                  <button type="button" onClick={removeProfile} disabled={saving}
                    className="min-h-[44px] px-2 underline">Aday profilini sil</button>
                )}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="p-3 border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-center justify-between gap-2"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {error}
                </span>
                <button
                  type="button"
                  onClick={loadProfile}
                  className="text-xs font-bold underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Yenile
                </button>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="p-3 border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{success}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {slot === 1 && <>
              <div>
                <label
                  htmlFor="prof-fullname"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Ad Soyad (İsteğe bağlı)
                </label>
                <input
                  id="prof-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-phone"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Telefon Numarası (İsteğe bağlı)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              </>}
              <div>
                <label
                  htmlFor="prof-education"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Öğrenim Düzeyi
                </label>
                <select
                  id="prof-education"
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value as EducationLevel | '')}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Seçiniz</option>
                  <option value="lisans">Lisans</option>
                  <option value="onlisans">Ön Lisans</option>
                  <option value="ortaogretim">Ortaöğretim (Lise)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-department"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Mezun Olunan Bölüm
                </label>
                <select
                  id="prof-department"
                  value={departmentId}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Bölüm Seçiniz</option>
                  {filteredDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.ad} ({d.nitelikKodu})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-kpss-type"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  KPSS Puan Türü
                </label>
                <select
                  id="prof-kpss-type"
                  value={kpssScoreType}
                  onChange={(e) => setKpssScoreType(e.target.value as KpssScoreType | '')}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Seçiniz</option>
                  <option value="P3">KPSSP3 (Lisans)</option>
                  <option value="P93">KPSSP93 (Ön Lisans)</option>
                  <option value="P94">KPSSP94 (Ortaöğretim)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-kpss-score"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  KPSS Puanı (0 - 100)
                </label>
                <input
                  id="prof-kpss-score"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={kpssScore}
                  onChange={(e) => setKpssScore(e.target.value)}
                  placeholder="Örn. 84.50"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-city"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  İkamet İli
                </label>
                <select
                  id="prof-city"
                  value={residenceCity}
                  onChange={(e) => setResidenceCity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">İl Seçiniz</option>
                  {TURKISH_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-military"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Askerlik Durumu
                </label>
                <select
                  id="prof-military"
                  value={militaryStatus}
                  onChange={(e) => setMilitaryStatus(e.target.value as MilitaryStatus | '')}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Seçiniz</option>
                  <option value="yapildi">Yapıldı</option>
                  <option value="muaf">Muaf</option>
                  <option value="tecilli">Tecilli</option>
                  <option value="ilgisiz">Muaf / İlgisiz</option>
                </select>
              </div>
            </div>

            {/* Driver Licenses */}
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                Sürücü Belgesi (Ehliyet)
              </span>
              <div className="flex flex-wrap gap-2">
                {DRIVER_LICENSE_OPTIONS.map((lic) => (
                  <label
                    key={lic}
                    className="min-h-[44px] px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={driverLicenses.includes(lic)}
                      onChange={() => handleToggleLicense(lic)}
                      className="w-4 h-4 accent-[#b91c1c]"
                    />
                    <span>{lic} Sınıfı</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Certificates */}
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                Sertifika ve Dil Belgeleri
              </span>
              <div className="flex flex-wrap gap-2">
                {COMMON_CERTIFICATES.map((cert) => (
                  <label
                    key={cert}
                    className="min-h-[44px] px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={certificates.includes(cert)}
                      onChange={() => handleToggleCertificate(cert)}
                      className="w-4 h-4 accent-[#b91c1c]"
                    />
                    <span>{cert}</span>
                  </label>
                ))}
              </div>
              <div>
                <label
                  htmlFor="prof-extra-certs"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Diğer Sertifikalar (Virgülle ayırınız)
                </label>
                <input
                  id="prof-extra-certs"
                  type="text"
                  value={customCertificates}
                  onChange={(e) => setCustomCertificates(e.target.value)}
                  placeholder="Örn. 7225, SRC2, İş Güvenliği C"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="prof-qual-codes"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Nitelik Kodlarınız (Virgülle ayırınız)
              </label>
              <input
                id="prof-qual-codes"
                type="text"
                value={qualificationCodesText}
                onChange={(e) => setQualificationCodesText(e.target.value)}
                placeholder="Örn. 4531, 4001"
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <fieldset className="border border-slate-300 dark:border-slate-700 p-4 space-y-4 min-w-0">
              <legend className="px-1 text-sm font-bold">Takip tercihleri</legend>
              <div>
                <label htmlFor="watch-titles" className="block text-sm font-semibold">Kadro unvanları</label>
                <input
                  id="watch-titles"
                  value={watchTitles}
                  onChange={(event) => setWatchTitles(event.target.value)}
                  placeholder="Tıbbi sekreterlik, büro personeli, kâtiplik"
                  className="mt-1 w-full min-h-[44px] px-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Birden fazla unvanı virgülle ayırın. Boşsa tüm kadrolar izlenir.
                </p>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">Görev bölgeleri</legend>
                <div className="flex flex-wrap gap-x-4">
                  {(Object.keys(WATCH_REGIONS) as WatchRegion[]).map((region) => (
                    <label key={region} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={watchRegions.includes(region)}
                        onChange={(event) => setWatchRegions(event.target.checked
                          ? [...watchRegions, region] : watchRegions.filter((item) => item !== region))}
                      />
                      {region}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor="watch-city" className="block text-sm font-semibold">Görev illeri</label>
                <select
                  id="watch-city"
                  value=""
                  onChange={(event) => setWatchCities([...watchCities, event.target.value])}
                  className="mt-1 w-full min-h-[44px] px-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="" disabled>İl ekle</option>
                  {TURKISH_CITIES.filter((city) => !watchCities.includes(city)).map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
                {watchCities.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {watchCities.map((city) => (
                      <button
                        key={city}
                        type="button"
                        aria-label={city + ' ilini kaldır'}
                        onClick={() => setWatchCities(watchCities.filter((item) => item !== city))}
                        className="min-h-[44px] px-2 text-xs border border-slate-300 dark:border-slate-700"
                      >
                        {city} ×
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Bölge ve il seçimleriniz birlikte izlenir. İkisi de boşsa tüm iller izlenir.
                </p>
              </div>
              <div>
                <label htmlFor="watch-institutions" className="block text-sm font-semibold">Kurumlar</label>
                <input
                  id="watch-institutions"
                  value={watchInstitutions}
                  onChange={(event) => setWatchInstitutions(event.target.value)}
                  placeholder="Tüm kamu kurumları"
                  className="mt-1 w-full min-h-[44px] px-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Belirli kurumları izlemek için adlarını virgülle ayırın.
                </p>
              </div>
              <Link href="/ayarlar" className="inline-flex min-h-[44px] items-center text-sm font-semibold underline">
                Bildirim ayarları
              </Link>
            </fieldset>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-6 py-2.5 bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {saving ? 'Kaydediliyor...' : 'Profili Kaydet'}
              </button>
              <Link
                href="/"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline py-2"
              >
                İlan Akışına Dön →
              </Link>
            </div>
          </form>

          {/* Scenario Comparison Panel */}
          <section
            aria-label="Senaryo Karşılaştırma"
            className="bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-800 p-5 sm:p-7 space-y-4"
          >
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3 space-y-1">
              <div className="flex items-center gap-2 text-[#b91c1c] dark:text-[#ef4444]">
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Senaryo Karşılaştırma (Puan / İl / Ehliyet Etkisi)
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Alternatif KPSS puanı, ikamet ili veya sürücü belgesi senaryosuyla kaç açık ilana daha uygun hâle gelebileceğinizi canlı hesaplayın.
              </p>
            </div>

            {scenarioError && (
              <div
                role="alert"
                className="p-3 border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{scenarioError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="scenario-kpss-score"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Alternatif KPSS Puanı (0 - 100)
                </label>
                <input
                  id="scenario-kpss-score"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={scenarioScore}
                  onChange={(e) => setScenarioScore(e.target.value)}
                  placeholder="Örn. 90.00"
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="scenario-city"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Alternatif İkamet İli
                </label>
                <select
                  id="scenario-city"
                  value={scenarioCity}
                  onChange={(e) => setScenarioCity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Mevcut İl ile Aynı</option>
                  {TURKISH_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                Alternatif Sürücü Belgesi (B / D / E)
              </span>
              <div className="flex flex-wrap gap-2">
                {SCENARIO_LICENSE_OPTIONS.map((lic) => (
                  <label
                    key={lic}
                    className="min-h-[44px] px-3 py-2 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={scenarioLicenses.includes(lic)}
                      onChange={() => handleToggleScenarioLicense(lic)}
                      className="w-4 h-4 accent-[#b91c1c]"
                    />
                    <span>Senaryo {lic} Sınıfı</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={handleCompareScenario}
                className="min-h-[44px] px-5 py-2.5 bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Senaryoyu Karşılaştır
              </button>
            </div>

            {scenarioResult && (
              <div className="border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                  <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3">
                    <div className="text-slate-600 dark:text-slate-400">Mevcut Uygun İlan</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {scenarioResult.baseEligibleCount}
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3">
                    <div className="text-slate-600 dark:text-slate-400">Senaryo Uygun İlan</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {scenarioResult.altEligibleCount}
                    </div>
                  </div>
                  <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3">
                    <div className="text-slate-600 dark:text-slate-400">Net Fark</div>
                    <div
                      className={`text-lg font-bold mt-0.5 ${
                        scenarioResult.deltaCount > 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : scenarioResult.deltaCount < 0
                            ? 'text-red-700 dark:text-red-300'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {scenarioResult.deltaCount > 0
                        ? `+${scenarioResult.deltaCount} ilan`
                        : `${scenarioResult.deltaCount} ilan`}
                    </div>
                  </div>
                </div>

                {scenarioResult.gained.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300">
                      Kazanılan Açık İlanlar ({scenarioResult.gained.length})
                    </div>
                    <ul className="space-y-1">
                      {scenarioResult.gained.map((item) => (
                        <li key={item.id}>
                          <Link
                            href={`/ilan/${item.id}`}
                            className="text-slate-800 dark:text-slate-200 hover:text-[#b91c1c] dark:hover:text-[#ef4444] underline"
                          >
                            {item.institution}: {item.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {scenarioResult.lost.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-bold text-red-800 dark:text-red-300">
                      Kaybedilen Açık İlanlar ({scenarioResult.lost.length})
                    </div>
                    <ul className="space-y-1">
                      {scenarioResult.lost.map((item) => (
                        <li key={item.id}>
                          <Link
                            href={`/ilan/${item.id}`}
                            className="text-slate-800 dark:text-slate-200 hover:text-[#b91c1c] dark:hover:text-[#ef4444] underline"
                          >
                            {item.institution}: {item.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
        )}
      </div>
    </AppShell>
  );
}
