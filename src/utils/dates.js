const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const countDays = (start, end) => Math.round((end - start) / MS_PER_DAY);

export function startOfTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}