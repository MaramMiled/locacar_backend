const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Both dates are at UTC midnight, so the result is an exact whole number
export const countDays = (start, end) => Math.round((end - start) / MS_PER_DAY);

// Today at midnight UTC, the same format as the dates we store
export function startOfTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}