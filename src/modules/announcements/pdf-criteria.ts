import { isFollowupNotice, officialReferences } from './followup';
import { DETAIL_PARSER_VERSION, canVerifyRequirements, hasReviewOnlyConditions } from './requirements-review';
import { normalizeTrSearch } from '@/lib/turkish';
import { extractCriteriaFromText, extractQuota } from './parsers';
import {
  classifyAnnouncement,
  computeContentHash,
  inferCityFromInstitutionOrText,
} from './taxonomy';
import type {
  Announcement,
  AnnouncementCriteria,
  AnnouncementPosition,
  ExamType,
} from './types';

const EXCERPT_MAX_CHARS = 1600;
const MAX_TABLE_POSITIONS = 25;
const ROW_WINDOW_MAX_CHARS = 450;
const ROW_WINDOW_EXTRA_LINES = 3;
const EXAM_PASS_CONTEXT_REGEX =
  /\b(?:sozlu|uygulamali|yazili\s+sinav|mulakat|sinavda\s+basarili|basarili\s+sayil|ortalamasi|ortalamasinin|ortalama|her\s+iki\s+sinav|giris\s+sinav|parkur|fiziki\s+yeterlilik)\b/;

const KNOWN_POSITION_TITLES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bitfaiye\s+eri\b/i, label: 'İtfaiye Eri' },
  { pattern: /\bzab[ıi]ta\s+memuru\b/i, label: 'Zabıta Memuru' },
  {
    pattern: /\bveri\s+haz[ıi]rlama\s+ve\s+kontrol\s+i[şs]letmeni\b/i,
    label: 'Veri Hazırlama ve Kontrol İşletmeni',
  },
  { pattern: /\bbilgisayar\s+i[şs]letmeni\b/i, label: 'Bilgisayar İşletmeni' },
  { pattern: /\bkoruma\s+ve\s+g[üu]venlik\s+g[öo]revlisi\b/i, label: 'Koruma ve Güvenlik Görevlisi' },
  { pattern: /\bt[ıi]bbi\s+sekreter(?:lik)?\b/i, label: 'Tıbbi Sekreter' },
  { pattern: /\b(?:zab[ıi]t\s+|icra\s+)?k[âa]tip(?:li[ğg]i|li[ğg]|li[ğg]ine|liği|lik|i)?\b/i, label: 'Kâtip' },
  { pattern: /\bb[üu]ro\s+personeli\b/i, label: 'Büro Personeli' },
  { pattern: /\bdestek\s+personeli\b/i, label: 'Destek Personeli' },
  { pattern: /\buzman\s+yard[ıi]mc[ıi]s[ıi]\b/i, label: 'Uzman Yardımcısı' },
  { pattern: /\bm[üu]fetti[şs]\s+yard[ıi]mc[ıi]s[ıi]\b/i, label: 'Müfettiş Yardımcısı' },
  { pattern: /\bin[şs]aat\s+m[üu]hendisi\b/i, label: 'İnşaat Mühendisi' },
  { pattern: /\bbilgisayar\s+m[üu]hendisi\b/i, label: 'Bilgisayar Mühendisi' },
  { pattern: /\belek(?:trik|tronik)[^,\n]{0,20}m[üu]hendisi\b/i, label: 'Elektrik-Elektronik Mühendisi' },
  { pattern: /\bmakine\s+m[üu]hendisi\b/i, label: 'Makine Mühendisi' },
  { pattern: /\bharita\s+m[üu]hendisi\b/i, label: 'Harita Mühendisi' },
  { pattern: /\b[çc]evre\s+m[üu]hendisi\b/i, label: 'Çevre Mühendisi' },
  { pattern: /\bm[üu]hendis\b/i, label: 'Mühendis' },
  { pattern: /\b[şs]ehir\s+planc[ıi]s[ıi]\b/i, label: 'Şehir Plancısı' },
  { pattern: /\bmimar\b/i, label: 'Mimar' },
  { pattern: /\bavukat\b/i, label: 'Avukat' },
  { pattern: /\bhem[şs]ire\b/i, label: 'Hemşire' },
  { pattern: /\bpsikolog\b/i, label: 'Psikolog' },
  { pattern: /\bdiyetisyen\b/i, label: 'Diyetisyen' },
  { pattern: /\bfizyoterapist\b/i, label: 'Fizyoterapist' },
  { pattern: /\bsosyal\s+[çc]al[ıi][şs]mac[ıi]\b/i, label: 'Sosyal Çalışmacı' },
  { pattern: /\bveteriner\s+hekim\b/i, label: 'Veteriner Hekim' },
  { pattern: /\bprogramc[ıi]\b/i, label: 'Programcı' },
  { pattern: /\bin[şs]aat\s+teknikeri\b/i, label: 'İnşaat Teknikeri' },
  { pattern: /\btekniker\b/i, label: 'Tekniker' },
  { pattern: /\bteknisyen\b/i, label: 'Teknisyen' },
  { pattern: /\b[şs]of[öo]r\b/i, label: 'Şoför' },
  { pattern: /\btahsildar\b/i, label: 'Tahsildar' },
  { pattern: /\bveznedar\b/i, label: 'Veznedar' },
  { pattern: /\b[öo][ğg]retim\s+[üu]yesi\b/i, label: 'Öğretim Üyesi' },
  { pattern: /\b[öo][ğg]retim\s+g[öo]revlisi\b/i, label: 'Öğretim Görevlisi' },
  { pattern: /\bara[şs]t[ıi]rma\s+g[öo]revlisi\b/i, label: 'Araştırma Görevlisi' },
];

function cleanPdfRawText(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/\f+/g, '\n\n')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u2014/g, '-')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function dedupeNormalized(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const trimmed = val.trim();
    const key = normalizeTrSearch(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function extractPdfQuota(cleanedText: string): number | null {
  const fromBase = extractQuota(cleanedText);
  if (fromBase !== null) return fromBase;

  const adediMatch = cleanedText.match(
    /(?:kadro\s+)?adedi\s*[:\-]?\s*\n?\s*(\d{1,4})\b/i,
  );
  if (adediMatch) {
    const val = Number(adediMatch[1]);
    if (Number.isFinite(val) && val > 0 && val < 5000) return val;
  }

  const roleCountMatch = cleanedText.match(
    /\b(\d{1,4})\s+(?:adet\s+)?(?:itfaiye\s+eri|zab[ıi]ta\s+memuru|m[üu]hendis|mimar|tekniker|teknisyen|hem[şs]ire|avukat|b[üu]ro\s+personeli|destek\s+personeli|veri\s+haz[ıi]rlama|programc[ıi]|psikolog|[şs]of[öo]r)\b/i,
  );
  if (roleCountMatch) {
    const val = Number(roleCountMatch[1]);
    if (Number.isFinite(val) && val > 0 && val < 5000) return val;
  }

  return null;
}

function extractOfficialApplyUrl(cleanedText: string): string | null {
  const urlRegex =
    /(?:https?:\/\/)?(www\.[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:gov\.tr|bel\.tr)(?:\/[^\s,;()<>"]*)?)/gi;

  const candidates: string[] = [];
  for (const match of cleanedText.matchAll(urlRegex)) {
    const fullMatch = match[0] ?? '';
    const idx = match.index ?? 0;
    // Skip email addresses like info@www.foo.bel.tr
    if (idx > 0 && cleanedText[idx - 1] === '@') continue;
    const stripped = fullMatch.replace(/[.,;:'")\]>]+$/g, '');
    if (!stripped) continue;
    const normalized = /^https?:\/\//i.test(stripped) ? stripped : `https://${stripped}`;
    if (!candidates.includes(normalized)) {
      candidates.push(normalized);
    }
  }

  if (candidates.length === 0) return null;

  // Prefer explicit application portals or institution .bel.tr / .gov.tr URLs over generic references
  const preferred = candidates.find(
    (u) =>
      /turkiye\.gov\.tr|kariyerkapisi\.gov\.tr|basvuru/i.test(u) ||
      /\.bel\.tr\b/i.test(u),
  );
  return preferred ?? candidates[0];
}

const SECTION_HEADING_REGEX =
  /^(?:genel\s+sart|ozel\s+sart|basvuru\s+(?:genel|ozel|sart|tarih|yeri|sekli)|aranan\s+(?:genel\s+|ozel\s+)?sart|istenilen\s+belge|sinav\s+(?:yeri|tarih|sekl)|degerlendirme|notlar|aciklamalar)\b/;

function foldTurkishForMatching(text: string): string {
  return text
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[âîû]/g, (m) => ({ â: 'a', î: 'i', û: 'u' }[m] || m));
}

function filterSubsumedTitles(labels: string[]): string[] {
  const unique = dedupeNormalized(labels);
  return unique.filter((label) => {
    const norm = normalizeTrSearch(label);
    return !unique.some((other) => {
      if (other === label) return false;
      const otherNorm = normalizeTrSearch(other);
      return otherNorm.length > norm.length && otherNorm.includes(norm);
    });
  });
}

export function findDistinctPositionTitles(text: string): string[] {
  const foldedText = foldTurkishForMatching(text);
  const matched = KNOWN_POSITION_TITLES
    .filter(({ pattern }) => pattern.test(foldedText))
    .map((entry) => entry.label);
  return filterSubsumedTitles(matched);
}

function matchMostSpecificTitleOnLine(line: string): string | null {
  const foldedLine = foldTurkishForMatching(line);
  const matched = KNOWN_POSITION_TITLES
    .filter(({ pattern }) => pattern.test(foldedLine))
    .map((entry) => entry.label);
  if (matched.length === 0) return null;
  return filterSubsumedTitles(matched)[0] ?? matched[0];
}

function hasRowStructuredIndicator(windowText: string): boolean {
  if (/\bp-?(?:3|93|94)\b/i.test(windowText)) return true;
  return /\b(?:kpss|lisans|onlisans|on\s+lisans|ortaogretim|lise)\b|\b(?:adet|adedi|kontenjan)\s+\d{1,4}\b|\b\d{1,4}\s*(?:adet|kisi|kadro)\b/.test(
    normalizeTrSearch(windowText),
  );
}

function extractRowQuota(windowText: string): number | null {
  const explicitMatch =
    windowText.match(/(?:kadro\s+)?(?:adedi|kontenjan[ıi]?|adet)\s*[:\-]?\s*\n?\s*(\d{1,4})\b/i) ??
    windowText.match(/\b(\d{1,4})\s*(?:adet|kişi|kadro)\b/i);
  if (explicitMatch) {
    const val = Number(explicitMatch[1]);
    if (Number.isFinite(val) && val > 0 && val < 5000) return val;
  }
  const withoutSerial = windowText.replace(/^\s*\d{1,3}[.)|\-\s]+/, '');
  return extractPdfQuota(withoutSerial);
}

function extractUnambiguousGlobalMinScore(
  generalText: string,
  generalCriteria: AnnouncementCriteria,
): number | null {
  if (generalCriteria.minKpssScore === null) return null;
  const distinctScores = new Set<number>();
  const thresholdRegex =
    /(?:en\s+az|taban(?:\s+puan[ıi]?)?|asgari|baraj)\s*[:\-]?\s*(\d{2,3}(?:[.,]\d+)?)\b|\b(?:p-?(?:3|93|94)|kpss)\s*[:\-]?\s*(\d{2,3}(?:[.,]\d+)?)\b/gi;
  for (const m of generalText.matchAll(thresholdRegex)) {
    const idx = m.index ?? 0;
    const preceding = normalizeTrSearch(generalText.slice(Math.max(0, idx - 100), idx));
    if (EXAM_PASS_CONTEXT_REGEX.test(preceding)) continue;
    const raw = m[1] ?? m[2];
    const val = Number((raw ?? '').replace(',', '.'));
    if (Number.isFinite(val) && val >= 50 && val <= 100) {
      distinctScores.add(val);
    }
  }
  if (distinctScores.size > 1) return null;
  return generalCriteria.minKpssScore;
}

function coalesceSameTitlePositions(positions: AnnouncementPosition[]): AnnouncementPosition[] {
  const result: AnnouncementPosition[] = [];
  for (const pos of positions) {
    const titleNorm = normalizeTrSearch(pos.title);
    const compatibleIdx = result.findIndex((existing) => {
      if (normalizeTrSearch(existing.title) !== titleNorm) return false;
      const eduCompatible =
        existing.educationLevel === null ||
        pos.educationLevel === null ||
        existing.educationLevel === pos.educationLevel;
      const kpssCompatible =
        existing.kpssScoreType === null ||
        pos.kpssScoreType === null ||
        existing.kpssScoreType === pos.kpssScoreType;
      return eduCompatible && kpssCompatible;
    });
    if (compatibleIdx === -1) {
      result.push(pos);
      continue;
    }
    const existing = result[compatibleIdx];
    const mergedCriteria: AnnouncementCriteria = {
      ...(existing.criteria ?? pos.criteria!),
      educationLevels: Array.from(
        new Set([
          ...(existing.criteria?.educationLevels ?? []),
          ...(pos.criteria?.educationLevels ?? []),
        ]),
      ),
      kpssScoreTypes: Array.from(
        new Set([
          ...(existing.criteria?.kpssScoreTypes ?? []),
          ...(pos.criteria?.kpssScoreTypes ?? []),
        ]),
      ),
      minKpssScore: existing.minKpssScore ?? pos.minKpssScore,
      maxAge: existing.maxAge ?? pos.maxAge,
      militaryRequired: existing.militaryRequired || pos.militaryRequired,
      requirementsReviewed:
        existing.criteria?.requirementsReviewed === false || pos.criteria?.requirementsReviewed === false
          ? false
          : Boolean(existing.criteria?.requirementsReviewed || pos.criteria?.requirementsReviewed),
    };
    const mergedEdu = existing.educationLevel ?? pos.educationLevel;
    const mergedKpss = existing.kpssScoreType ?? pos.kpssScoreType;
    result[compatibleIdx] = {
      ...existing,
      quota: existing.quota ?? pos.quota,
      educationLevel: mergedEdu,
      kpssScoreType: mergedKpss,
      minKpssScore: existing.minKpssScore ?? pos.minKpssScore,
      maxAge: existing.maxAge ?? pos.maxAge,
      militaryRequired: existing.militaryRequired || pos.militaryRequired,
      criteria: mergedCriteria,
      requirementsSummary: buildPositionRequirementsSummary(mergedCriteria),
    };
  }
  return result;
}

function scanMultiPositionTable(
  baseAnnouncement: Announcement,
  cleanedText: string,
  resolvedCity: string,
  examType: ExamType,
): { positions: AnnouncementPosition[]; generalHeaderText: string } {
  const lines = cleanedText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  interface RawRow {
    title: string;
    sourceLine: string;
    windowText: string;
    lineIndices: number[];
    locations?: Array<{ city: string; quota: number }>;
  }

  const rawRows: RawRow[] = [];
  const headings = lines.flatMap((line, index) => {
    const title = matchMostSpecificTitleOnLine(line);
    return title && /^nitelik ve ozel sartlar\b/.test(normalizeTrSearch(lines[index + 1] ?? ''))
      ? [{ title, index }] : [];
  });
  const detailedRows = headings.flatMap(({ title, index }, offset): RawRow[] => {
    const end = headings[offset + 1]?.index ?? lines.length;
    const block = lines.slice(index + 2, end);
    const table = block.findIndex((line) => /^birimi kisi$/.test(normalizeTrSearch(line)));
    if (table < 0) return [];
    const locations = block.slice(table + 1).flatMap((line) => {
      const match = line.match(/\(([^()]+)\)\s+(\d{1,4})$/);
      return match && Number(match[2]) > 0
        ? [{ city: match[1].toLocaleUpperCase('tr-TR'), quota: Number(match[2]) }] : [];
    });
    if (!locations.length) return [];
    return [{ title, sourceLine: lines[index], windowText: block.slice(0, table).join('\n'),
      lineIndices: block.map((_, i) => index + i + 2).concat(index, index + 1), locations }];
  });
  let i = 0;
  while (i < lines.length) {
    const title = matchMostSpecificTitleOnLine(lines[i]);
    if (!title) {
      i += 1;
      continue;
    }

    const windowLines = [lines[i]];
    const lineIndices = [i];
    let charCount = lines[i].length;
    for (let j = i + 1; j <= Math.min(i + ROW_WINDOW_EXTRA_LINES, lines.length - 1); j += 1) {
      const nextLine = lines[j];
      if (charCount + 1 + nextLine.length > ROW_WINDOW_MAX_CHARS) break;
      if (SECTION_HEADING_REGEX.test(normalizeTrSearch(nextLine))) break;
      const currentWindowHasIndicator = hasRowStructuredIndicator(windowLines.join('\n'));
      if (lines[i].includes('|') && currentWindowHasIndicator && !nextLine.includes('|')) break;
      if (currentWindowHasIndicator && !/^[-*•]\s/.test(lines[i]) && /^[-*•]\s/.test(nextLine)) {
        break;
      }
      const nextTitle = matchMostSpecificTitleOnLine(nextLine);
      if (
        nextTitle &&
        nextTitle !== title &&
        (hasRowStructuredIndicator(nextLine) || !/\b(?:mezun|program|b[öo]l[üu]m)/i.test(nextLine))
      ) {
        break;
      }
      windowLines.push(nextLine);
      lineIndices.push(j);
      charCount += 1 + nextLine.length;
    }

    const windowText = windowLines.join('\n');
    if (!hasRowStructuredIndicator(windowText)) {
      i += 1;
      continue;
    }

    rawRows.push({ title, sourceLine: lines[i], windowText, lineIndices });
    i = lineIndices[lineIndices.length - 1] + 1;
  }

  const candidateRows = detailedRows.length >= 2 && detailedRows.length === headings.length ? detailedRows : rawRows.filter((row) => {
    const isHeadline =
      /\bal[ıi]m\s+ilan[ıi]\b/i.test(row.sourceLine) &&
      !/[|\t]|\b(?:adet|adedi|kontenjan)\b/i.test(row.sourceLine);
    if (!isHeadline) return true;
    const norm = normalizeTrSearch(row.title);
    return !rawRows.some((other) => {
      if (other === row) return false;
      const otherNorm = normalizeTrSearch(other.title);
      return otherNorm.length > norm.length && otherNorm.includes(norm);
    });
  });

  const consumedIndices = new Set<number>();
  for (const row of candidateRows) {
    for (const idx of row.lineIndices) consumedIndices.add(idx);
  }
  const generalHeaderText = lines.filter((_, idx) => !consumedIndices.has(idx)).join('\n');
  const generalCriteria = extractCriteriaFromText(generalHeaderText, resolvedCity);
  const unambiguousGlobalMinScore = extractUnambiguousGlobalMinScore(
    generalHeaderText,
    generalCriteria,
  );

  const built: AnnouncementPosition[] = [];
  const seenKeys = new Set<string>();

  for (const row of candidateRows) {
    const detailedSection = row.locations !== undefined;
    const scopedText = detailedSection && /\bburo personeli\b/.test(normalizeTrSearch(row.title))
      ? row.windowText + '\n' + generalHeaderText.split('\n').filter((line) =>
        /\bburo personeli\b.*\bbilgisayar\b/.test(normalizeTrSearch(line))).join('\n')
      : row.windowText;
    const rawRowCriteria = extractCriteriaFromText(scopedText, resolvedCity);
    const rowCriteria: AnnouncementCriteria = {
      ...rawRowCriteria,
      minKpssScore: rawRowCriteria.minKpssScore ?? unambiguousGlobalMinScore,
      maxAge: rawRowCriteria.maxAge ?? generalCriteria.maxAge ?? null,
      militaryRequired: rawRowCriteria.militaryRequired || generalCriteria.militaryRequired,
      militaryDefermentAccepted: rawRowCriteria.militaryRequired
        ? rawRowCriteria.militaryDefermentAccepted : generalCriteria.militaryDefermentAccepted,
      gender: rawRowCriteria.gender ?? generalCriteria.gender ?? null,
    };
    rowCriteria.requirementsReviewed = canVerifyRequirements(rowCriteria, row.windowText);

    const educationLevel = rowCriteria.educationLevels[0] ?? null;
    const kpssScoreType = rowCriteria.kpssScoreTypes[0] ?? null;
    const dedupeKey = `${normalizeTrSearch(row.title)}|${educationLevel ?? ''}|${kpssScoreType ?? ''}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const rowCity =
      rowCriteria.cities[0] && rowCriteria.cities[0] !== 'TÜRKİYE GENELİ'
        ? rowCriteria.cities[0]
        : resolvedCity;

    for (const location of row.locations ?? [{ city: rowCity, quota: extractRowQuota(row.windowText) }]) built.push({
      id: `${baseAnnouncement.id}-pos-${built.length + 1}`,
      announcementId: baseAnnouncement.id,
      title: row.title,
      unvan: row.title,
      city: location.city,
      district: null,
      quota: location.quota,
      educationLevel,
      kpssScoreType,
      minKpssScore: rowCriteria.minKpssScore,
      maxAge: rowCriteria.maxAge ?? null,
      militaryRequired: rowCriteria.militaryRequired,
      qualificationCodes: [...rowCriteria.qualificationCodes],
      evaluationMethod: evaluationMethodForExamType(examType),
      isInterviewFree: examType === 'kpss_only',
      requirementsSummary: buildPositionRequirementsSummary(rowCriteria),
      criteria: { ...rowCriteria, cities: [location.city] },
    });
  }

  const coalesced = (detailedRows.length >= 2 && detailedRows.length === headings.length ? built : coalesceSameTitlePositions(built))
    .slice(0, MAX_TABLE_POSITIONS)
    .map((pos, idx) => ({
      ...pos,
      id: `${baseAnnouncement.id}-pos-${idx + 1}`,
    }));

  return { positions: coalesced, generalHeaderText };
}

function detectPrimaryPositionTitle(
  announcementTitle: string,
  cleanedText: string,
  distinctTitles: string[],
): string | null {
  const headlineMatch = matchMostSpecificTitleOnLine(announcementTitle);
  if (headlineMatch) {
    if (
      distinctTitles.length === 1 &&
      normalizeTrSearch(distinctTitles[0]).includes(normalizeTrSearch(headlineMatch))
    ) {
      return distinctTitles[0];
    }
    return headlineMatch;
  }
  if (distinctTitles.length > 0) {
    return distinctTitles[0];
  }
  const norm = normalizeTrSearch(`${announcementTitle} ${cleanedText}`);
  if (
    norm.includes('unvan') ||
    norm.includes('kadro') ||
    norm.includes('sinifi') ||
    norm.includes('memur alim')
  ) {
    return announcementTitle.trim() || 'Kamu Personeli';
  }
  return null;
}

function evaluationMethodForExamType(examType: ExamType | undefined): string | null {
  switch (examType) {
    case 'kpss_only':
      return 'KPSS Puan Sıralaması';
    case 'practice_exam':
      return 'Sözlü ve Uygulamalı Sınav';
    case 'oral_exam':
      return 'Sözlü Sınav';
    case 'written_and_oral':
      return 'Yazılı ve Sözlü Sınav';
    default:
      return null;
  }
}

function buildPositionRequirementsSummary(criteria: AnnouncementCriteria): string {
  if (criteria.summaryLines.length > 0) {
    return criteria.summaryLines.join(' | ');
  }
  const parts: string[] = [];
  if (criteria.educationLevels.length > 0) {
    parts.push(`Öğrenim: ${criteria.educationLevels.join(', ')}`);
  }
  if (criteria.kpssScoreTypes.length > 0 || criteria.minKpssScore !== null) {
    parts.push(
      `KPSS ${criteria.kpssScoreTypes.join('/') || ''}${criteria.minKpssScore !== null ? ` >= ${criteria.minKpssScore}` : ''}`.trim(),
    );
  }
  if (criteria.departments && criteria.departments.length > 0) {
    parts.push(`Bölüm: ${criteria.departments.slice(0, 4).join(', ')}`);
  }
  if (criteria.driverLicenses.length > 0) {
    parts.push(`Ehliyet: ${criteria.driverLicenses.join(', ')}`);
  }
  if (criteria.maxAge) {
    parts.push(`Azami yaş: ${criteria.maxAge}`);
  }
  return parts.join(' | ');
}

function buildExtractedTextExcerpt(cleanedText: string, maxLength = EXCERPT_MAX_CHARS): string {
  if (cleanedText.length <= maxLength) {
    return cleanedText;
  }

  const blocks = cleanedText
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length <= 1) {
    return truncateCleanly(cleanedText, maxLength);
  }

  const scored = blocks.map((block, index) => {
    const norm = normalizeTrSearch(block);
    let score = 0;
    if (index === 0) score += 2;
    if (
      norm.includes('unvan') ||
      norm.includes('kadro') ||
      norm.includes('nitelik') ||
      norm.includes('puan turu') ||
      norm.includes('taban puan') ||
      norm.includes('adedi')
    ) {
      score += 5;
    }
    if (
      norm.includes('ozel sart') ||
      norm.includes('aranan sart') ||
      norm.includes('surucu belgesi') ||
      norm.includes('ehliyet') ||
      norm.includes('yasini doldurmamis') ||
      norm.includes('yasindan gun almamis') ||
      norm.includes('mezun olmak')
    ) {
      score += 5;
    }
    if (norm.includes('basvuru') && (norm.includes('tarih') || norm.includes('yeri'))) {
      score += 2;
    }
    return { block, index, score };
  });

  const selectedIndices = new Set<number>();
  let totalLen = 0;

  const prioritized = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  for (const item of prioritized) {
    if (item.score <= 0 && selectedIndices.size > 0) continue;
    const sepLen = selectedIndices.size > 0 ? 2 : 0;
    if (totalLen + sepLen + item.block.length <= maxLength) {
      selectedIndices.add(item.index);
      totalLen += sepLen + item.block.length;
    } else if (selectedIndices.size === 0) {
      return truncateCleanly(item.block, maxLength);
    }
  }

  const orderedBlocks = blocks.filter((_, idx) => selectedIndices.has(idx));
  const combined = orderedBlocks.join('\n\n');
  return truncateCleanly(combined, maxLength);
}

function truncateCleanly(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const slice = text.slice(0, maxLength - 3);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxLength * 0.7 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}...`;
}

/**
 * Enriches an announcement using raw text extracted from its official PDF notice.
 * Pure Edge-compatible TypeScript with zero Node-only imports.
 */
export function enrichAnnouncementFromPdfText(
  baseAnnouncement: Announcement,
  rawText: string,
): Announcement {
  const cleanedText = cleanPdfRawText(rawText);
  if (!cleanedText) {
    return baseAnnouncement;
  }

  const headerSlice = cleanedText.slice(0, 400);
  const baseHasConcreteCity =
    Boolean(baseAnnouncement.city) && baseAnnouncement.city !== 'TÜRKİYE GENELİ';
  const resolvedCity = baseHasConcreteCity
    ? baseAnnouncement.city
    : inferCityFromInstitutionOrText(baseAnnouncement.institution, headerSlice) !== 'TÜRKİYE GENELİ'
      ? inferCityFromInstitutionOrText(baseAnnouncement.institution, headerSlice)
      : inferCityFromInstitutionOrText(baseAnnouncement.institution, cleanedText);

  const pdfCriteria = extractCriteriaFromText(cleanedText, resolvedCity);

  const mergedCities = Array.from(
    new Set(
      [...(baseAnnouncement.criteria.cities ?? []), ...(pdfCriteria.cities ?? []), resolvedCity].filter(
        (c) => Boolean(c) && (resolvedCity === 'TÜRKİYE GENELİ' || c !== 'TÜRKİYE GENELİ'),
      ),
    ),
  );
  if (mergedCities.length === 0) mergedCities.push('TÜRKİYE GENELİ');

  const mergedDepartments = dedupeNormalized([
    ...(baseAnnouncement.criteria.departments ?? []),
    ...(pdfCriteria.departments ?? []),
  ]);

  const mergedEducationLevels = Array.from(
    new Set([
      ...baseAnnouncement.criteria.educationLevels,
      ...pdfCriteria.educationLevels,
    ]),
  );
  const mergedKpssScoreTypes = Array.from(
    new Set([
      ...baseAnnouncement.criteria.kpssScoreTypes,
      ...pdfCriteria.kpssScoreTypes,
    ]),
  );
  const mergedMinKpssScore =
    pdfCriteria.minKpssScore ?? baseAnnouncement.criteria.minKpssScore;
  const mergedDriverLicenses = Array.from(
    new Set([
      ...baseAnnouncement.criteria.driverLicenses,
      ...pdfCriteria.driverLicenses,
    ]),
  );
  const mergedCertificates = Array.from(
    new Set([
      ...baseAnnouncement.criteria.certificates,
      ...pdfCriteria.certificates,
    ]),
  );
  const mergedQualificationCodes = Array.from(
    new Set([
      ...baseAnnouncement.criteria.qualificationCodes,
      ...pdfCriteria.qualificationCodes,
    ]),
  );
  const mergedMaxAge = pdfCriteria.maxAge ?? baseAnnouncement.criteria.maxAge ?? null;
  const mergedGender = pdfCriteria.gender ?? baseAnnouncement.criteria.gender ?? null;
  const extractedTextExcerpt = buildExtractedTextExcerpt(cleanedText, EXCERPT_MAX_CHARS);

  const summaryLines =
    pdfCriteria.summaryLines.length > 0
      ? pdfCriteria.summaryLines
      : baseAnnouncement.criteria.summaryLines;

  const classification = classifyAnnouncement({
    source: baseAnnouncement.source,
    institution: baseAnnouncement.institution,
    title: baseAnnouncement.title,
    description: cleanedText,
  });

  const examType =
    baseAnnouncement.examType && baseAnnouncement.examType !== 'unspecified'
      ? baseAnnouncement.examType
      : classification.examType;
  const employmentType =
    baseAnnouncement.employmentType && baseAnnouncement.employmentType !== 'diger'
      ? baseAnnouncement.employmentType
      : classification.employmentType;

  const distinctTitles = findDistinctPositionTitles(cleanedText);
  const { positions: scannedTablePositions, generalHeaderText } = scanMultiPositionTable(
    baseAnnouncement,
    cleanedText,
    resolvedCity,
    examType,
  );
  const hasMultiPositionTable = scannedTablePositions.length >= 2;

  const tableMinScores = scannedTablePositions
    .map((p) => p.minKpssScore)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const resolvedMergedMinKpssScore = hasMultiPositionTable
    ? tableMinScores.length > 0
      ? Math.min(...tableMinScores)
      : mergedMinKpssScore
    : mergedMinKpssScore;

  const commonHeader = generalHeaderText.split(/(?:^|\n)özel\s+şartlar\s*(?::|\n|$)/iu)[0];
  const requirementsReviewed = hasMultiPositionTable
    ? !hasReviewOnlyConditions(commonHeader) &&
      scannedTablePositions.some((p) => p.criteria?.requirementsReviewed === true)
    : distinctTitles.length === 1 &&
      pdfCriteria.educationLevels.length <= 1 &&
      canVerifyRequirements(pdfCriteria, cleanedText);

  const evidence = rawText.split('\f').flatMap((pageText, index) => {
    const line = pageText.split(/\r?\n/).map((entry) => entry.trim().replace(/ {2,}/g, ' '))
      .find((entry) => /\bKPSS\b|[Pp](?:3|93|94)\b|mezun|öğrenim|sertifika|nitelik/iu.test(entry));
    if (!line) return [];
    const page = index + 1;
    const url = /\.pdf(?:[?#]|$)/i.test(baseAnnouncement.sourceUrl)
      ? baseAnnouncement.sourceUrl.split('#')[0] + '#page=' + page : undefined;
    return [{ excerpt: line.slice(0, 220), page, ...(url ? { url } : {}) }];
  }).slice(0, 5);
  const mergedCriteria: AnnouncementCriteria = {
    evidence,
    detailParserVersion: DETAIL_PARSER_VERSION,
    militaryDefermentAccepted: pdfCriteria.militaryDefermentAccepted,
    computerCourseAccepted: pdfCriteria.computerCourseAccepted,
    requirementsReviewed,
    educationLevels: mergedEducationLevels,
    kpssScoreTypes: mergedKpssScoreTypes,
    minKpssScore: resolvedMergedMinKpssScore,
    cities: mergedCities,
    militaryRequired:
      baseAnnouncement.criteria.militaryRequired || pdfCriteria.militaryRequired,
    driverLicenses: mergedDriverLicenses,
    certificates: mergedCertificates,
    qualificationCodes: mergedQualificationCodes,
    summaryLines,
    departments: mergedDepartments,
    maxAge: mergedMaxAge,
    gender: mergedGender,
    extractedTextExcerpt,
  };

  const totalScannedQuota = scannedTablePositions.reduce((sum, p) => sum + (p.quota ?? 0), 0);
  const resolvedQuota =
    baseAnnouncement.quota ??
    (hasMultiPositionTable && totalScannedQuota > 0 ? totalScannedQuota : extractPdfQuota(cleanedText));
  const resolvedApplyUrl =
    baseAnnouncement.applyUrl ?? extractOfficialApplyUrl(cleanedText);

  let positions: AnnouncementPosition[] = baseAnnouncement.positions
    ? [...baseAnnouncement.positions]
    : [];

  const canReplacePdfPositions = (baseAnnouncement.source === 'iskur' || baseAnnouncement.source === 'sbb') &&
    scannedTablePositions.every(({ quota }) => quota !== null) &&
    (baseAnnouncement.quota === null || totalScannedQuota === baseAnnouncement.quota);
  if (hasMultiPositionTable && (positions.length === 0 || canReplacePdfPositions)) {
    positions = scannedTablePositions;
  } else if (positions.length === 0) {
    const primaryTitle = detectPrimaryPositionTitle(
      baseAnnouncement.title,
      cleanedText,
      distinctTitles,
    );
    const hasStructuredCriteria =
      mergedEducationLevels.length > 0 ||
      mergedKpssScoreTypes.length > 0 ||
      resolvedMergedMinKpssScore !== null ||
      mergedDepartments.length > 0 ||
      mergedDriverLicenses.length > 0 ||
      mergedMaxAge !== null ||
      resolvedQuota !== null;

    if (primaryTitle && hasStructuredCriteria) {
      positions = [
        {
          id: `${baseAnnouncement.id}-pos-1`,
          announcementId: baseAnnouncement.id,
          title: primaryTitle,
          unvan: primaryTitle,
          city: resolvedCity,
          district: null,
          quota: resolvedQuota,
          educationLevel: mergedEducationLevels[0] ?? null,
          kpssScoreType: mergedKpssScoreTypes[0] ?? null,
          minKpssScore: resolvedMergedMinKpssScore,
          maxAge: mergedMaxAge,
          militaryRequired: mergedCriteria.militaryRequired,
          qualificationCodes: [...mergedQualificationCodes],
          evaluationMethod: evaluationMethodForExamType(examType),
          isInterviewFree: examType === 'kpss_only',
          requirementsSummary: buildPositionRequirementsSummary(mergedCriteria),
          criteria: mergedCriteria,
        },
      ];
    }
  }

  const contentHash = computeContentHash({
    id: baseAnnouncement.id,
    institution: baseAnnouncement.institution,
    title: baseAnnouncement.title,
    city: resolvedCity,
    deadlineAt: baseAnnouncement.deadlineAt,
    quota: resolvedQuota,
    criteria: mergedCriteria,
    positionsCount: positions.length,
  });

  return {
    ...baseAnnouncement,
    ...(isFollowupNotice(baseAnnouncement) ? { noticeReferences: officialReferences(cleanedText) } : {}),
    city: resolvedCity,
    quota: resolvedQuota,
    applyUrl: resolvedApplyUrl,
    examType,
    employmentType,
    criteria: mergedCriteria,
    positions,
    positionsCount: positions.length,
    enrichmentStatus: 'enriched',
    contentHash,
  };
}
