/** Who may use Story.Menu: people aged 18 and over. The pages ask with this and the server decides with it. */
export const ADULT_AGE = 18;

/** Whether someone born on this day ("1990-04-23") is an adult. Null when it is not a day someone alive could be born on. */
export function isAdult(birthDate: unknown, now = new Date()): boolean | null {
    const [, year, month, day] = (typeof birthDate === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate) || []).map(Number);
    const born = new Date(Date.UTC(year, month - 1, day));
    if (!(born.getTime() <= now.getTime()) || born.getUTCMonth() !== month - 1 || year < now.getUTCFullYear() - 120) return null;
    return Date.UTC(year + ADULT_AGE, month - 1, day) <= now.getTime();
}
