const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Both dates are at UTC midnight, so the result is an exact whole number
export const countDays = (start, end) => Math.round((end - start) / MS_PER_DAY);