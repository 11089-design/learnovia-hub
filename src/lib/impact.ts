import { addMonths } from "date-fns";

export const IMPACT_LEVELS = [
  { hours: 5, level: "First Steps", certificate: "Volunteer Participation Certificate" },
  { hours: 15, level: "Learning Contributor", certificate: "Bronze Impact Certificate" },
  { hours: 30, level: "Peer Educator", certificate: "Silver Impact Certificate" },
  { hours: 50, level: "Learning Mentor", certificate: "Gold Impact Certificate" },
  { hours: 100, level: "Community Champion", certificate: "Excellence in Volunteering Certificate" },
  { hours: 200, level: "Impact Ambassador", certificate: "Outstanding Community Impact Certificate" },
] as const;
export const PREPARATION_MAX_HOURS = 0.5;

export type ImpactContribution = {
  activity_kind: string;
  subject: string;
  started_at: string | null;
  ended_at: string | null;
  verified_countries: string[];
};

export type ImpactAchievement = {
  key: string;
  name: string;
  detail: string;
};

export function getImpactProgress(hours: number) {
  const total = Math.max(0, hours);
  const earned = [...IMPACT_LEVELS].reverse().find((level) => total >= level.hours) ?? null;
  const next = IMPACT_LEVELS.find((level) => total < level.hours) ?? null;
  const previousHours = earned?.hours ?? 0;
  const progress = next ? Math.min(100, ((total - previousHours) / (next.hours - previousHours)) * 100) : 100;
  return {
    total,
    earned,
    next,
    progress,
    remaining: next ? Math.max(0, next.hours - total) : 0,
  };
}

export function isValidPreparationHours(hours: number) {
  return Number.isFinite(hours) && hours > 0 && hours <= PREPARATION_MAX_HOURS;
}

export function getImpactAchievements(
  contributions: ImpactContribution[],
  totalLearners: number,
): ImpactAchievement[] {
  const subjects = contributions.map((item) => item.subject.toLowerCase());
  const achievements: ImpactAchievement[] = [];

  if (totalLearners >= 100) {
    achievements.push({ key: "learners-100", name: "100 Learners Reached", detail: "100 learners supported across verified contributions." });
  }
  if (subjects.some((subject) => /language|english|spanish|french|hindi|mandarin|writing|esl/.test(subject))) {
    achievements.push({ key: "language-bridge", name: "Language Bridge", detail: "Supported language learning." });
  }
  if (subjects.some((subject) => /stem|science|math|mathematics|robotics|coding|physics|chemistry|biology|engineering/.test(subject))) {
    achievements.push({ key: "stem-educator", name: "STEM Educator", detail: "Led a verified STEM learning contribution." });
  }

  const dates = contributions.flatMap((item) => [item.started_at, item.ended_at])
    .filter((date): date is string => Boolean(date))
    .map((date) => new Date(date))
    .filter((date) => Number.isFinite(date.getTime()));
  const firstDate = dates.length ? new Date(Math.min(...dates.map((date) => date.getTime()))) : null;
  const lastDate = dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null;
  if (firstDate && lastDate && lastDate >= addMonths(firstDate, 3)) {
    achievements.push({ key: "consistent-contributor", name: "Consistent Contributor", detail: "Contributed over at least three months." });
  }
  if (contributions.some((item) => item.activity_kind === "initiative")) {
    achievements.push({ key: "community-builder", name: "Community Builder", detail: "Organised a verified learning initiative." });
  }
  const countries = new Set(contributions.flatMap((item) => item.verified_countries.map((country) => country.trim().toLowerCase()).filter(Boolean)));
  if (countries.size > 1) {
    achievements.push({ key: "global-educator", name: "Global Educator", detail: "Taught learners across multiple countries." });
  }
  return achievements;
}