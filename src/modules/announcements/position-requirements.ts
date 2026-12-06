import type { AnnouncementPosition } from './types';

export function reviewedPositionRequirements(positions: AnnouncementPosition[]): string {
  const reviewed = positions.filter(({ criteria }) => criteria?.requirementsReviewed === true);
  return JSON.stringify(Object.fromEntries(reviewed.sort((a, b) => a.id.localeCompare(b.id)).map((position) => {
    const { summaryLines, evidence, extractedTextExcerpt, detailParserVersion, ...criteria } = position.criteria!;
    void [summaryLines, evidence, extractedTextExcerpt, detailParserVersion];
    return [position.id, {
      title: position.title,
      city: position.city,
      educationLevel: position.educationLevel,
      kpssScoreType: position.kpssScoreType,
      minKpssScore: position.minKpssScore,
      maxAge: position.maxAge,
      militaryRequired: position.militaryRequired,
      qualificationCodes: position.qualificationCodes,
      criteria,
    }];
  })));
}
