import type { WatchPreferences } from '@/data/locations';
import { evaluateWatchPreferences } from './preferences';
import { getDepartmentById } from '@/data/departments';
import { getQualificationByCode, isSpecialConditionCode } from '@/data/qualifications';
import { normalizeTr, normalizeTrSearch } from '@/lib/turkish';
import {
  Announcement,
  AnnouncementPosition,
  MilitaryStatus,
} from '@/modules/announcements/types';
import type { MatchEvaluation, MatchedPositionResult } from '@/modules/db/types';

export type { MatchEvaluation, MatchedPositionResult };

export interface MatchingProfileInput {
  educationLevel: 'lisans' | 'onlisans' | 'ortaogretim' | null;
  departmentId: string | null;
  kpssScoreType: 'P3' | 'P93' | 'P94' | null;
  kpssScore: number | null;
  residenceCity: string | null;
  militaryStatus: MilitaryStatus | null;
  driverLicenses: string[];
  certificates: string[];
  qualificationCodes: string[];
  age?: number | null;
  watchPreferences?: WatchPreferences;
}

export interface AnnouncementMatchResult {
  announcement: Announcement;
  evaluation: MatchEvaluation;
}

const EDUCATION_LABELS: Record<'lisans' | 'onlisans' | 'ortaogretim', string> = {
  lisans: 'Lisans',
  onlisans: 'Önlisans',
  ortaogretim: 'Ortaöğretim',
};

const GENERAL_LEVEL_CODE: Record<'lisans' | 'onlisans' | 'ortaogretim', string> = {
  lisans: '4001',
  onlisans: '3001',
  ortaogretim: '2001',
};

const YDS_RANK: Record<string, number> = {
  'yds-d': 1,
  '7111': 1,
  'yds-c': 2,
  '7113': 2,
  'yds-b': 3,
  '7115': 3,
  'yds-a': 4,
  '7117': 4,
};

const LICENSE_COVERS: Record<string, string[]> = {
  A: ['A', 'A1', 'A2'],
  A2: ['A2', 'A1'],
  B: ['B'],
  C: ['C', 'B'],
  D: ['D', 'B'],
  E: ['E', 'D', 'C', 'B'],
};

function hasDriverLicense(userLicenses: string[], requiredLicense: string): boolean {
  const reqNorm = normalizeTr(requiredLicense).toUpperCase();
  for (const raw of userLicenses) {
    const owned = normalizeTr(raw).toUpperCase();
    if (owned === reqNorm) return true;
    const covered = LICENSE_COVERS[owned];
    if (covered && covered.includes(reqNorm)) return true;
  }
  return false;
}

function hasCertificate(profile: MatchingProfileInput, requiredCert: string): boolean {
  const reqSearch = normalizeTrSearch(requiredCert);
  const ownedTokens = [
    ...(profile.certificates ?? []),
    ...(profile.qualificationCodes ?? []),
  ].map((c) => normalizeTrSearch(c));

  if (ownedTokens.includes(reqSearch)) {
    return true;
  }

  // Handle YDS hierarchy (e.g. YDS-B satisfies YDS-C and YDS-D)
  const reqRank = YDS_RANK[reqSearch.replace(/\s+/g, '-')];
  if (reqRank !== undefined) {
    for (const token of ownedTokens) {
      const ownedRank = YDS_RANK[token.replace(/\s+/g, '-')];
      if (ownedRank !== undefined && ownedRank >= reqRank) {
        return true;
      }
    }
  }

  return false;
}

function checkSpecialConditionCode(
  code: string,
  profile: MatchingProfileInput,
): 'matched' | 'missing' | 'unknown' {
  if ((profile.qualificationCodes ?? []).includes(code)) {
    return 'matched';
  }
  if (code === '6501' || code === '6514') {
    return hasDriverLicense(profile.driverLicenses ?? [], 'B') ? 'matched' : 'missing';
  }
  if (code === '6505') {
    return hasDriverLicense(profile.driverLicenses ?? [], 'C') ? 'matched' : 'missing';
  }
  if (code === '6509') {
    return hasDriverLicense(profile.driverLicenses ?? [], 'D') ? 'matched' : 'missing';
  }
  if (code === '6513') {
    return hasDriverLicense(profile.driverLicenses ?? [], 'E') ? 'matched' : 'missing';
  }
  if (code === '6225') {
    return hasCertificate(profile, '6225') ? 'matched' : 'missing';
  }
  if (code === '7111') {
    return hasCertificate(profile, 'YDS-D') ? 'matched' : 'missing';
  }
  if (code === '7113') {
    return hasCertificate(profile, 'YDS-C') ? 'matched' : 'missing';
  }
  if (code === '7115') {
    return hasCertificate(profile, 'YDS-B') ? 'matched' : 'missing';
  }
  return 'unknown';
}

function buildUserEduCodes(profile: MatchingProfileInput): {
  codes: Set<string>;
  hasDeptOrExplicitCode: boolean;
} {
  const codes = new Set<string>(
    (profile.qualificationCodes ?? []).filter((c) => !isSpecialConditionCode(c)),
  );
  const dept = profile.departmentId ? getDepartmentById(profile.departmentId) : undefined;
  if (dept) {
    codes.add(dept.nitelikKodu);
    codes.add(dept.genelNitelikKodu);
    for (const eq of dept.esdegerKodlar) {
      codes.add(eq);
    }
  } else if (profile.educationLevel) {
    codes.add(GENERAL_LEVEL_CODE[profile.educationLevel]);
  }
  return {
    codes,
    hasDeptOrExplicitCode: Boolean(dept || (profile.qualificationCodes ?? []).length > 0),
  };
}

function evaluateQualificationCodes(
  qualificationCodes: string[],
  profile: MatchingProfileInput,
  coveredCerts: string[],
  matchedReasons: string[],
  missingReasons: string[],
  unknownReasons: string[],
): void {
  const eduCodes = qualificationCodes.filter((c) => !isSpecialConditionCode(c));
  const specialCodes = qualificationCodes.filter((c) => isSpecialConditionCode(c));

  if (eduCodes.length > 0) {
    const { codes: userEduCodes, hasDeptOrExplicitCode } = buildUserEduCodes(profile);
    const matchedEdu = eduCodes.filter((code) => userEduCodes.has(code));
    if (matchedEdu.length > 0) {
      const codeDetails = matchedEdu
        .map((code) => {
          const info = getQualificationByCode(code);
          return info ? `${code} (${info.kisaTanim})` : code;
        })
        .join(', ');
      matchedReasons.push(`Nitelik kodu uyumlu: ${codeDetails}`);
    } else if (!hasDeptOrExplicitCode) {
      unknownReasons.push(
        `Bölüm / nitelik kodu profilde belirtilmemiş (Aranan: ${eduCodes.join(', ')})`,
      );
    } else {
      missingReasons.push(`Bölüm / nitelik kodu uyuşmuyor (Aranan: ${eduCodes.join(', ')})`);
    }
  }

  for (const code of specialCodes) {
    if (code === '6225' && coveredCerts.includes('6225')) continue;
    const status = checkSpecialConditionCode(code, profile);
    const info = getQualificationByCode(code);
    const label = info ? `${code} (${info.kisaTanim})` : code;
    if (status === 'matched') {
      matchedReasons.push(`Özel şart sağlanıyor: ${label}`);
    } else if (status === 'missing') {
      missingReasons.push(`Özel şart eksik: ${label}`);
    } else {
      unknownReasons.push(`Özel şart doğrulanamadı: ${label}`);
    }
  }
}

const GENERAL_EDUCATION_CODES = new Set(['4001', '3001', '2001']);

function evaluateDriverLicenses(
  requiredLicenses: string[],
  profile: MatchingProfileInput,
  matchedReasons: string[],
  missingReasons: string[],
): void {
  if (requiredLicenses.length === 0) return;
  const userLicenses = profile.driverLicenses ?? [];
  const matchedLicense = requiredLicenses.find((req) =>
    hasDriverLicense(userLicenses, req),
  );
  if (matchedLicense) {
    matchedReasons.push(`Sürücü belgesi uygun (${matchedLicense} sınıfı)`);
  } else {
    missingReasons.push(
      `Sürücü belgesi eksik (Aranan: ${requiredLicenses.join(' veya ')})`,
    );
  }
}

function evaluateCertificates(
  criteria: Announcement['criteria'],
  profile: MatchingProfileInput,
  matchedReasons: string[],
  missingReasons: string[],
): void {
  const requiredCerts = criteria.certificates;
  if (requiredCerts.length === 0) return;
  const missingCerts: string[] = [];
  const matchedCerts: string[] = [];
  for (const cert of requiredCerts) {
    if (hasCertificate(profile, cert) || (cert === '6225' && criteria.computerCourseAccepted &&
        hasCertificate(profile, 'Bilgisayar dersi transkripti'))) {
      matchedCerts.push(cert);
    } else {
      missingCerts.push(cert);
    }
  }
  if (matchedCerts.length > 0 && missingCerts.length === 0) {
    matchedReasons.push(`Sertifika / belge şartı uygun (${matchedCerts.join(', ')})`);
  } else if (missingCerts.length > 0) {
    missingReasons.push(`Eksik sertifika veya belge (${missingCerts.join(', ')})`);
  }
}

function buildUserDepartmentTerms(departmentId: string): {
  exactTerms: string[];
  multiWordTerms: string[];
} {
  const exactSet = new Set<string>();
  const multiSet = new Set<string>();

  const addTerm = (raw: string, allowSingleExact = true) => {
    const norm = normalizeTrSearch(raw);
    if (!norm) return;
    const words = norm.split(' ').filter(Boolean);
    if (allowSingleExact || words.length >= 2) {
      exactSet.add(norm);
    }
    if (words.length >= 2) {
      multiSet.add(norm);
    }
  };

  const dept = getDepartmentById(departmentId);
  if (dept) {
    addTerm(dept.ad, true);
    addTerm(dept.ad.replace(/\([^)]*\)/g, ''), true);
    const parenMatches = dept.ad.match(/\(([^)]+)\)/g) ?? [];
    for (const paren of parenMatches) {
      const inner = paren.slice(1, -1);
      for (const alias of inner.split(/[/,-]/)) {
        const cleaned = normalizeTrSearch(alias);
        if (cleaned && cleaned !== 'meslek lisesi' && cleaned !== 'ticaret lisesi') {
          addTerm(cleaned, true);
        }
      }
    }
    addTerm(dept.id, true);
    for (const kw of dept.anahtarKelimeler) {
      const normKw = normalizeTrSearch(kw);
      if (normKw.split(' ').filter(Boolean).length >= 2) {
        addTerm(normKw, true);
      }
    }
  } else {
    addTerm(departmentId, true);
  }

  return {
    exactTerms: Array.from(exactSet),
    multiWordTerms: Array.from(multiSet),
  };
}

function doesDepartmentMatch(
  requiredDept: string,
  userTerms: { exactTerms: string[]; multiWordTerms: string[] },
): boolean {
  const reqNorm = normalizeTrSearch(requiredDept);
  if (!reqNorm) return false;
  const reqWordCount = reqNorm.split(' ').filter(Boolean).length;

  for (const exact of userTerms.exactTerms) {
    if (reqNorm === exact) return true;
  }

  for (const multi of userTerms.multiWordTerms) {
    if (reqNorm.includes(multi)) return true;
    if (reqWordCount >= 2 && multi.includes(reqNorm)) return true;
  }

  return false;
}

function evaluateDepartments(
  requiredDepartments: string[] | undefined,
  effectiveQualificationCodes: string[],
  profile: MatchingProfileInput,
  matchedReasons: string[],
  missingReasons: string[],
  unknownReasons: string[],
): void {
  if (!requiredDepartments || requiredDepartments.length === 0) return;
  if (effectiveQualificationCodes.some((code) => GENERAL_EDUCATION_CODES.has(code))) {
    return;
  }

  if (!profile.departmentId) {
    unknownReasons.push(
      `Bölüm bilgisi profilde belirtilmemiş (Aranan: ${requiredDepartments.join(', ')})`,
    );
    return;
  }

  const userTerms = buildUserDepartmentTerms(profile.departmentId);
  const matchedDept = requiredDepartments.find((req) =>
    doesDepartmentMatch(req, userTerms),
  );
  if (matchedDept) {
    matchedReasons.push(`Bölüm şartı uyumlu (${matchedDept})`);
  } else {
    missingReasons.push(
      `Bölüm şartı uyuşmuyor (Aranan: ${requiredDepartments.join(', ')})`,
    );
  }
}

function computeMatchScore(
  matchedCount: number,
  missingCount: number,
  unknownCount: number,
): number {
  const totalChecks = matchedCount + missingCount + unknownCount;
  const rawScore =
    totalChecks === 0
      ? 100
      : ((matchedCount + unknownCount * 0.25) / totalChecks) * 100;
  return Math.round(Math.max(0, Math.min(100, rawScore)));
}

function computeScoreMargin(
  profileScore: number | null | undefined,
  minScore: number | null | undefined,
): number | null {
  if (
    typeof profileScore !== 'number' ||
    !Number.isFinite(profileScore) ||
    typeof minScore !== 'number' ||
    !Number.isFinite(minScore)
  ) {
    return null;
  }
  return Number((profileScore - minScore).toFixed(2));
}

function evaluateSinglePosition(
  profile: MatchingProfileInput,
  announcement: Announcement,
  position: AnnouncementPosition,
): {
  result: MatchedPositionResult;
  matchScore: number;
  matchedReasons: string[];
  unknownReasons: string[];
} {
  const matchedReasons: string[] = [];
  const missingReasons: string[] = [];
  const unknownReasons: string[] = [];

  const criteria = position.criteria ?? announcement.criteria;
  const posCity = position.city?.trim() || announcement.city;
  if (position.criteria?.requirementsReviewed === false) {
    return {
      result: {
        id: position.id, title: position.title, city: posCity, quota: position.quota,
        scoreMargin: null, eligible: false, missingReasons: [],
        unknownReasons: ['Resmî kadro şartları inceleme bekliyor.'],
      },
      matchScore: 0,
      matchedReasons: [],
      unknownReasons: ['Resmî kadro şartları inceleme bekliyor.'],
    };
  }
  evaluateWatchPreferences(
    profile.watchPreferences,
    [position.title, position.unvan ?? ''],
    posCity,
    announcement.institution,
    matchedReasons,
    missingReasons,
    unknownReasons,
  );

  const reqEducationLevels = position.educationLevel && !position.criteria
    ? [position.educationLevel]
    : criteria.educationLevels;

  if (reqEducationLevels.length > 0) {
    if (!profile.educationLevel) {
      const reqLabels = reqEducationLevels.map((lvl) => EDUCATION_LABELS[lvl]).join(', ');
      unknownReasons.push(`Eğitim düzeyi profilde belirtilmemiş (Aranan: ${reqLabels})`);
    } else if (reqEducationLevels.includes(profile.educationLevel)) {
      matchedReasons.push(`Eğitim düzeyi uyumlu (${EDUCATION_LABELS[profile.educationLevel]})`);
    } else {
      const reqLabels = reqEducationLevels.map((lvl) => EDUCATION_LABELS[lvl]).join(', ');
      missingReasons.push(
        `Eğitim düzeyi uyuşmuyor (Aranan: ${reqLabels}, Profil: ${EDUCATION_LABELS[profile.educationLevel]})`,
      );
    }
  }

  const reqScoreTypes = position.kpssScoreType && !position.criteria
    ? [position.kpssScoreType]
    : criteria.kpssScoreTypes;
  const reqMinScore = position.criteria ? criteria.minKpssScore : position.minKpssScore ?? criteria.minKpssScore;
  const scoreMargin = computeScoreMargin(profile.kpssScore, reqMinScore);

  if (reqScoreTypes.length === 0 && reqMinScore === null) {
    matchedReasons.push('KPSS puan şartı aranmıyor');
  } else {
    if (reqScoreTypes.length > 0) {
      if (!profile.kpssScoreType) {
        unknownReasons.push(
          `KPSS puan türü profilde belirtilmemiş (Aranan: ${reqScoreTypes.join(', ')})`,
        );
      } else if (reqScoreTypes.includes(profile.kpssScoreType)) {
        matchedReasons.push(`KPSS puan türü uyumlu (${profile.kpssScoreType})`);
      } else {
        missingReasons.push(
          `KPSS puan türü uyuşmuyor (Aranan: ${reqScoreTypes.join(', ')}, Profil: ${profile.kpssScoreType})`,
        );
      }
    }

    if (reqMinScore !== null) {
      if (profile.kpssScore === null || profile.kpssScore === undefined) {
        unknownReasons.push(
          `KPSS puanı profilde belirtilmemiş (En az ${reqMinScore} puan gerekiyor)`,
        );
      } else if (profile.kpssScore >= reqMinScore) {
        matchedReasons.push(`KPSS puanı yeterli (${profile.kpssScore} >= ${reqMinScore})`);
      } else {
        missingReasons.push(`KPSS puanı yetersiz (${profile.kpssScore} < ${reqMinScore})`);
      }
    }
  }

  const checkLegacyCity = announcement.criteria.requirementsReviewed !== true && !profile.watchPreferences;
  const isNationwide = !posCity || normalizeTrSearch(posCity) === 'turkiye geneli';
  if (checkLegacyCity && isNationwide) {
    matchedReasons.push('Türkiye geneli başvuru (ikamet ili uygun)');
  } else if (checkLegacyCity && !profile.residenceCity) {
    unknownReasons.push(`İkamet ili profilde belirtilmemiş (Kadro ili: ${posCity})`);
  } else if (checkLegacyCity && normalizeTrSearch(profile.residenceCity ?? '') === normalizeTrSearch(posCity)) {
    matchedReasons.push(`İkamet ili uyumlu (${profile.residenceCity})`);
  } else if (checkLegacyCity) {
    missingReasons.push(
      `İkamet ili uyuşmuyor (Kadro: ${posCity}, Profil: ${profile.residenceCity})`,
    );
  }

  if (position.militaryRequired || (position.criteria && criteria.militaryRequired)) {
    if (!profile.militaryStatus) {
      unknownReasons.push('Askerlik durumu profilde belirtilmemiş');
    } else if (profile.militaryStatus === 'yapildi' || profile.militaryStatus === 'muaf' ||
        (profile.militaryStatus === 'tecilli' && criteria.militaryDefermentAccepted)) {
      matchedReasons.push('Askerlik şartı sağlanıyor');
    } else {
      missingReasons.push(
        'Askerlik durumu ilanın şartını karşılamıyor.',
      );
    }
  }

  evaluateReviewConditions(profile, position.maxAge ?? criteria.maxAge, criteria.gender,
    matchedReasons, missingReasons, unknownReasons);

  evaluateDriverLicenses(
    criteria.driverLicenses,
    profile,
    matchedReasons,
    missingReasons,
  );

  evaluateCertificates(
    criteria,
    profile,
    matchedReasons,
    missingReasons,
  );

  if (position.qualificationCodes.length > 0) {
    evaluateQualificationCodes(
      position.qualificationCodes,
      profile,
      criteria.certificates,
      matchedReasons,
      missingReasons,
      unknownReasons,
    );
  }

  evaluateDepartments(
    criteria.departments,
    position.qualificationCodes,
    profile,
    matchedReasons,
    missingReasons,
    unknownReasons,
  );

  const eligible = missingReasons.length === 0 && unknownReasons.length === 0;
  const matchScore = computeMatchScore(
    matchedReasons.length,
    missingReasons.length,
    unknownReasons.length,
  );

  return {
    result: {
      id: position.id,
      title: position.title,
      city: posCity,
      quota: position.quota,
      scoreMargin,
      eligible,
      missingReasons,
      matchedReasons,
      ...(unknownReasons.length > 0 ? { unknownReasons } : {}),
    },
    matchScore,
    matchedReasons,
    unknownReasons,
  };
}

function evaluateReviewConditions(
  profile: MatchingProfileInput,
  maxAge: number | null | undefined,
  gender: Announcement['criteria']['gender'],
  matched: string[],
  missing: string[],
  unknown: string[],
): void {
  if (gender === 'kadin' || gender === 'erkek') {
    unknown.push('İlandaki cinsiyet şartı ayrıca kontrol edilmeli.');
  }
  if (maxAge == null) return;
  if (typeof profile.age !== 'number' || !Number.isFinite(profile.age)) {
    unknown.push('Yaş şartı ayrıca kontrol edilmeli (en fazla ' + maxAge + ' yaş).');
  } else if (profile.age <= maxAge) {
    matched.push('Yaş şartı sağlanıyor (en fazla ' + maxAge + ' yaş).');
  } else {
    missing.push('Yaş sınırı aşılıyor (en fazla ' + maxAge + ' yaş).');
  }
}

export function evaluateAnnouncementMatch(
  profile: MatchingProfileInput,
  announcement: Announcement,
  requireReviewed = false,
): MatchEvaluation {
  if (announcement.enrichmentStatus === 'pending' || announcement.enrichmentStatus === 'partial' ||
      announcement.criteria.requirementsReviewed === false ||
      (requireReviewed && !announcement.isDemo && announcement.criteria.requirementsReviewed !== true)) {
    return {
      announcementId: announcement.id,
      eligible: false,
      matchScore: 0,
      matchedReasons: [],
      missingReasons: [],
      unknownReasons: ['Resmî kadro şartları inceleme bekliyor.'],
    };
  }

  if (announcement.positions && announcement.positions.length > 0) {
    const evaluatedPositions = announcement.positions.map((pos) =>
      evaluateSinglePosition(profile, announcement, pos),
    );
    const eligiblePositions = evaluatedPositions.filter((item) => item.result.eligible);
    const matchedPositionCount = eligiblePositions.length;
    const totalPositionCount = evaluatedPositions.length;
    const eligible = matchedPositionCount > 0;

    const bestPosition = (eligiblePositions.length > 0 ? eligiblePositions : evaluatedPositions).reduce(
      (best, curr) => {
        if (curr.matchScore !== best.matchScore) {
          return curr.matchScore > best.matchScore ? curr : best;
        }
        const currMargin = curr.result.scoreMargin ?? -Infinity;
        const bestMargin = best.result.scoreMargin ?? -Infinity;
        return currMargin > bestMargin ? curr : best;
      },
    );

    const margins = (eligiblePositions.length > 0 ? eligiblePositions : evaluatedPositions)
      .map((p) => p.result.scoreMargin)
      .filter((m): m is number => typeof m === 'number' && Number.isFinite(m));
    const scoreMargin =
      margins.length > 0
        ? Math.max(...margins)
        : computeScoreMargin(profile.kpssScore, announcement.criteria.minKpssScore);

    const matchedReasons = Array.from(
      new Set([
        `${matchedPositionCount}/${totalPositionCount} kadro profilinizle uyumlu`,
        ...(eligible ? ['Kadro: ' + bestPosition.result.title] : []),
        ...bestPosition.matchedReasons,
      ]),
    );

    return {
      announcementId: announcement.id,
      eligible,
      matchScore: bestPosition.matchScore,
      matchedReasons,
      missingReasons: eligible ? [] : bestPosition.result.missingReasons,
      unknownReasons: eligible ? [] : bestPosition.unknownReasons,
      matchedPositionCount,
      totalPositionCount,
      matchedPositions: evaluatedPositions.map((p) => p.result),
      scoreMargin,
    };
  }

  const matchedReasons: string[] = [];
  const missingReasons: string[] = [];
  const unknownReasons: string[] = [];
  const { criteria } = announcement;
  evaluateWatchPreferences(profile.watchPreferences, [announcement.title], announcement.city,
    announcement.institution, matchedReasons, missingReasons, unknownReasons);

  // 1. Education level
  if (criteria.educationLevels.length > 0) {
    if (!profile.educationLevel) {
      const reqLabels = criteria.educationLevels.map((lvl) => EDUCATION_LABELS[lvl]).join(', ');
      unknownReasons.push(`Eğitim düzeyi profilde belirtilmemiş (Aranan: ${reqLabels})`);
    } else if (criteria.educationLevels.includes(profile.educationLevel)) {
      matchedReasons.push(`Eğitim düzeyi uyumlu (${EDUCATION_LABELS[profile.educationLevel]})`);
    } else {
      const reqLabels = criteria.educationLevels.map((lvl) => EDUCATION_LABELS[lvl]).join(', ');
      missingReasons.push(
        `Eğitim düzeyi uyuşmuyor (Aranan: ${reqLabels}, Profil: ${EDUCATION_LABELS[profile.educationLevel]})`,
      );
    }
  }

  // 2. KPSS score type & minimum score
  if (criteria.kpssScoreTypes.length === 0 && criteria.minKpssScore === null) {
    matchedReasons.push('KPSS puan şartı aranmıyor');
  } else {
    if (criteria.kpssScoreTypes.length > 0) {
      if (!profile.kpssScoreType) {
        unknownReasons.push(
          `KPSS puan türü profilde belirtilmemiş (Aranan: ${criteria.kpssScoreTypes.join(', ')})`,
        );
      } else if (criteria.kpssScoreTypes.includes(profile.kpssScoreType)) {
        matchedReasons.push(`KPSS puan türü uyumlu (${profile.kpssScoreType})`);
      } else {
        missingReasons.push(
          `KPSS puan türü uyuşmuyor (Aranan: ${criteria.kpssScoreTypes.join(', ')}, Profil: ${profile.kpssScoreType})`,
        );
      }
    }

    if (criteria.minKpssScore !== null) {
      if (profile.kpssScore === null || profile.kpssScore === undefined) {
        unknownReasons.push(
          `KPSS puanı profilde belirtilmemiş (En az ${criteria.minKpssScore} puan gerekiyor)`,
        );
      } else if (profile.kpssScore >= criteria.minKpssScore) {
        matchedReasons.push(
          `KPSS puanı yeterli (${profile.kpssScore} >= ${criteria.minKpssScore})`,
        );
      } else {
        missingReasons.push(
          `KPSS puanı yetersiz (${profile.kpssScore} < ${criteria.minKpssScore})`,
        );
      }
    }
  }

  // 3. Residence city
  const effectiveCities =
    criteria.cities.length > 0
      ? criteria.cities
      : announcement.city
        ? [announcement.city]
        : [];
  const isNationwide =
    effectiveCities.length === 0 ||
    effectiveCities.some((c) => normalizeTrSearch(c) === 'turkiye geneli');

  const checkLegacyCity = criteria.requirementsReviewed !== true && !profile.watchPreferences;
  if (checkLegacyCity && isNationwide) {
    matchedReasons.push('Türkiye geneli başvuru (ikamet ili uygun)');
  } else if (checkLegacyCity && !profile.residenceCity) {
    unknownReasons.push(
      `İkamet ili profilde belirtilmemiş (İlan ili: ${effectiveCities.join(', ')})`,
    );
  } else if (checkLegacyCity && profile.residenceCity) {
    const userCity = normalizeTrSearch(profile.residenceCity);
    const cityMatched = effectiveCities.some((c) => normalizeTrSearch(c) === userCity);
    if (cityMatched) {
      matchedReasons.push(`İkamet ili uyumlu (${profile.residenceCity})`);
    } else {
      missingReasons.push(
        `İkamet ili uyuşmuyor (İlan: ${effectiveCities.join(', ')}, Profil: ${profile.residenceCity})`,
      );
    }
  }

  // 4. Military status
  if (criteria.militaryRequired) {
    if (!profile.militaryStatus) {
      unknownReasons.push('Askerlik durumu profilde belirtilmemiş');
    } else if (profile.militaryStatus === 'yapildi' || profile.militaryStatus === 'muaf' ||
        (profile.militaryStatus === 'tecilli' && criteria.militaryDefermentAccepted)) {
      matchedReasons.push('Askerlik şartı sağlanıyor');
    } else {
      missingReasons.push(
        'Askerlik durumu ilanın şartını karşılamıyor.',
      );
    }
  }

  // 5. Driver licenses
  evaluateDriverLicenses(
    criteria.driverLicenses,
    profile,
    matchedReasons,
    missingReasons,
  );

  // 6. Certificates
  evaluateCertificates(
    criteria,
    profile,
    matchedReasons,
    missingReasons,
  );

  evaluateReviewConditions(profile, criteria.maxAge, criteria.gender,
    matchedReasons, missingReasons, unknownReasons);

  // 8. Qualification codes (education + special codes)
  evaluateQualificationCodes(
    criteria.qualificationCodes,
    profile,
    criteria.certificates,
    matchedReasons,
    missingReasons,
    unknownReasons,
  );

  // 9. Explicit department-name requirements (when no general 4001/3001/2001 code)
  evaluateDepartments(
    criteria.departments,
    criteria.qualificationCodes,
    profile,
    matchedReasons,
    missingReasons,
    unknownReasons,
  );

  const eligible = missingReasons.length === 0 && unknownReasons.length === 0;
  const matchScore = computeMatchScore(
    matchedReasons.length,
    missingReasons.length,
    unknownReasons.length,
  );

  return {
    announcementId: announcement.id,
    eligible,
    matchScore,
    matchedReasons,
    missingReasons,
    unknownReasons,
    scoreMargin: computeScoreMargin(profile.kpssScore, criteria.minKpssScore),
  };
}

export function matchAnnouncementsForProfile(
  profile: MatchingProfileInput,
  announcements: Announcement[],
  requireReviewed = false,
): AnnouncementMatchResult[] {
  return announcements
    .map((announcement) => ({
      announcement,
      evaluation: evaluateAnnouncementMatch(profile, announcement, requireReviewed),
    }))
    .sort((a, b) => {
      if (a.evaluation.eligible !== b.evaluation.eligible) {
        return a.evaluation.eligible ? -1 : 1;
      }
      if (b.evaluation.matchScore !== a.evaluation.matchScore) {
        return b.evaluation.matchScore - a.evaluation.matchScore;
      }
      if (a.announcement.status !== b.announcement.status) {
        const statusOrder = { acik: 0, yaklasan: 1, kapali: 2 };
        return statusOrder[a.announcement.status] - statusOrder[b.announcement.status];
      }
      return a.announcement.deadlineAt.localeCompare(b.announcement.deadlineAt);
    });
}
