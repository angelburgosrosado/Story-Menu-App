/** Asks when someone was born, and keeps everyone under 18 out. The server asks the same of every account. */
import React, { useState } from 'react';
import { isAdult } from './ageRule';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** What this tab was told. Someone who gave a date under 18 cannot go back and try another one. */
const KEY = 'story_menu_adult';
export const ageInThisTab = (): boolean | null => { try { const said = sessionStorage.getItem(KEY); return said ? said === 'yes' : null; } catch { return null; } };
export const rememberAge = (adult: boolean) => { try { sessionStorage.setItem(KEY, adult ? 'yes' : 'no'); } catch { /* storage is off, so it is asked again */ } };

export interface Born { day: string; month: string; year: string }
export const NOT_BORN: Born = { day: '', month: '', year: '' };
export const birthDateOf = ({ day, month, year }: Born) => `${year.trim()}-${month.padStart(2, '0')}-${day.trim().padStart(2, '0')}`;
export const CHECK_DATE = 'Check the date of birth.';
export const TOO_YOUNG = 'Story.Menu is for people aged 18 and over, so you can’t use it yet.';

/** Month, day and year, because a calendar is slow to scroll back to a birthday */
export const BirthDate: React.FC<{ value: Born; onChange: (born: Born) => void }> = ({ value, onChange }) => {
    const set = (part: Partial<Born>) => onChange({ ...value, ...part });
    return (
        <fieldset className="born">
            <legend>Date of birth</legend>
            <label className="field">Month
                <select required autoComplete="bday-month" value={value.month} onChange={e => set({ month: e.target.value })}>
                    <option value="" disabled>Choose</option>
                    {MONTHS.map((name, i) => <option key={name} value={String(i + 1)}>{name}</option>)}
                </select>
            </label>
            <label className="field">Day<input type="text" inputMode="numeric" autoComplete="bday-day" pattern="\s*[0-9]{1,2}\s*" title="One or two digits" maxLength={2} required value={value.day} onChange={e => set({ day: e.target.value })} /></label>
            <label className="field">Year<input type="text" inputMode="numeric" autoComplete="bday-year" pattern="\s*[0-9]{4}\s*" title="Four digits" maxLength={4} required value={value.year} onChange={e => set({ year: e.target.value })} /></label>
            <p className="hint">We check your age with it and don’t keep the date.</p>
        </fieldset>
    );
};

/** The question on its own. `answer` gets a real date, and may say what went wrong. */
export const AgeForm: React.FC<{ answer: (birthDate: string, adult: boolean) => Promise<void> | void; children?: React.ReactNode }> = ({ answer, children }) => {
    const [born, setBorn] = useState(NOT_BORN);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async () => {
        const birthDate = birthDateOf(born), adult = isAdult(birthDate);
        if (adult === null) return setError(CHECK_DATE);
        setError(''); setBusy(true);
        try { await answer(birthDate, adult); } catch (e: any) { setError(e.message); }
        setBusy(false);
    };
    return (
        <form className="card stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
            <BirthDate value={born} onChange={setBorn} />
            {error && <p className="notice" role="alert">{error}</p>}
            <div className="buttons"><button type="submit" className="btn main" disabled={busy}>Continue</button>{children}</div>
        </form>
    );
};
