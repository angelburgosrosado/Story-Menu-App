/** Small pieces every screen uses. */
import React, { useState } from 'react';
import type { Account } from './account';
import type { ApiError, Providers } from './api';
import { showPlans } from './billing';
import type { Session, SessionView } from './session';
import type { Step } from './types';

export interface ScreenProps {
    session: Session;
    view: SessionView;
    account: Account | null;
    providers: Providers | null;
    go: (step: Step) => void;
    signIn: () => void;
    /** The place in the bar above for the button that goes on with the story */
    bar?: HTMLElement | null;
}

export const Choice: React.FC<{ label: string; options: [string, string][]; value: string; onPick: (value: string) => void; columns?: number }> = ({ label, options, value, onPick, columns = 3 }) => (
    <fieldset className="choice">
        <legend>{label}</legend>
        <div style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {options.map(([id, name]) => <button key={id} type="button" className="btn seg" aria-pressed={value === id} onClick={() => onPick(id)}>{name}</button>)}
        </div>
    </fieldset>
);

export const Problem: React.FC<{ error?: ApiError; signIn?: () => void; children?: React.ReactNode }> = ({ error, signIn, children }) => error ? (
    <div className="notice" role="alert">
        <p>{error.message}</p>
        {error.status === 401 && signIn && <button type="button" className="btn" onClick={signIn}>Sign in</button>}
        {error.status === 402 && <button type="button" className="btn" onClick={showPlans}>Plans and tokens</button>}
        {children}
    </div>
) : null;

/** A button that asks once more before something that cannot be undone */
export const Confirm: React.FC<{ label: string; question: string; confirm: string; onConfirm: () => void; className?: string }> = ({ label, question, confirm, onConfirm, className = 'btn' }) => {
    const [asking, setAsking] = useState(false);
    if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{label}</button>;
    return (
        <span className="notice confirm" role="group" aria-label={question}>
            <span>{question}</span>
            <span className="buttons">
                <button type="button" className="btn" autoFocus onClick={() => { setAsking(false); onConfirm(); }}>{confirm}</button>
                <button type="button" className="btn" onClick={() => setAsking(false)}>Cancel</button>
            </span>
        </span>
    );
};

export const LANGUAGE_NAMES: [string, string][] = [
    ['en-US', 'English'], ['es-MX', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['it-IT', 'Italiano'], ['pt-BR', 'Português'], ['nl-NL', 'Nederlands'],
    ['pl-PL', 'Polski'], ['uk-UA', 'Українська'], ['tr-TR', 'Türkçe'], ['ar-EG', 'العربية'], ['he-IL', 'עברית'], ['hi-IN', 'हिन्दी'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['zh-CN', '中文'],
];
export const Languages: React.FC<{ label: string; value: string; onPick: (code: string) => void; disabled?: boolean }> = ({ label, value, onPick, disabled }) => (
    <label className="field">{label}
        <select value={value} disabled={disabled} onChange={e => onPick(e.target.value)}>
            {LANGUAGE_NAMES.map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
    </label>
);
