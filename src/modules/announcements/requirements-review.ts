import { normalizeTrSearch } from '@/lib/turkish';
import type { AnnouncementCriteria } from './types';

export const DETAIL_PARSER_VERSION = 2;

function foldTrPreservePunctuation(text: string): string {
  if (!text) return '';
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

const REVIEW_BOILERPLATE_PATTERNS: RegExp[] = [
  /\b(?:tecrube(?:si)?|deneyim(?:i)?|hizmet(?:i|\s+suresi)?|yabanci\s+dil|ikamet)\s+(?:sarti\s+)?(?:aranmaz|aranmamaktadir|aranmayacaktir|aranmiyor|gerekmemektedir|istenmemektedir|aranmaksizin)\b/g,
  /\b(?:deneyimsiz|tecrubesiz)\b/g,
  /\bikametgah\s+(?:belgesi|ilmuhaberi|senedi|adresi|bilgisi)\b/g,
  /\bsgk\s+(?:tescil\s+ve\s+)?hizmet\s+dokumu\b/g,
  /\bgorevini\s+devamli\s+yapmasina\s+engel[^.\n]{0,120}(?:saglik\s+kurulu|saglik\s+raporu|akil\s+hastaligi)\b/g,
  /\batama(?:ya\s+hak\s+kazanan|da|si\s+yapilacak)[^.\n]{0,100}saglik\s+kurulu\b/g,
  /\bengelli\s+personel\s+calistirilmasi\b/g,
  /\b657\s+sayili[^.\n]{0,80}(?:48|53)\s*(?:inci|uncu|'inci|'uncu|\.)?\s*madde(?:si(?:nin)?)?\b/g,
];

function stripReviewBoilerplate(text: string): string {
  let cleaned = foldTrPreservePunctuation(text);
  for (const pattern of REVIEW_BOILERPLATE_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }
  return cleaned;
}

export function hasReviewOnlyConditions(text: string): boolean {
  const normalized = normalizeTrSearch(stripReviewBoilerplate(text));
  return /\b(ikamet|tecrube(?:si|li)?|deneyim(?:i|li)?|engelli|engellilik|hukumlu|boy sart|boyunda|kilo|vardiyali|silahli|yabanci dil|akademik|ales|yokdil|tezli|saglik kurulu|sgk hizmet|ozel guvenlik kimlik|seyahate|seyahat engeli|arazide calisma(?:ya|k|yi)?)\b/.test(normalized);
}

export function canVerifyRequirements(criteria: AnnouncementCriteria, officialText: string): boolean {
  if (!officialText || hasReviewOnlyConditions(officialText) ||
      criteria.gender === 'kadin' || criteria.gender === 'erkek') return false;

  const hasEducation = criteria.educationLevels.length > 0 ||
    Boolean(criteria.departments?.length) || criteria.qualificationCodes.length > 0;
  const hasKpss = criteria.kpssScoreTypes.length === 1 && criteria.minKpssScore !== null;
  const noKpss = /\bkpss (?:puani |puan sarti |sarti )?(?:aranmaz|aranmamaktadir|aranmayacaktir|aranmiyor)\b/.test(
    normalizeTrSearch(officialText),
  );
  return hasEducation && (hasKpss || noKpss);
}
