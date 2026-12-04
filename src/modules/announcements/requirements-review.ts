import { normalizeTrSearch } from '@/lib/turkish';
import type { AnnouncementCriteria } from './types';

export function hasReviewOnlyConditions(text: string): boolean {
  const normalized = normalizeTrSearch(text);
  return /\b(ikamet|tecrube|deneyim|engelli|engellilik|hukumlu|boy sart|boyunda|kilo|vardiyali|silahli|yabanci dil|akademik|ales|yokdil|tezli|saglik kurulu|sgk hizmet|ozel guvenlik kimlik)\b/.test(normalized);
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
