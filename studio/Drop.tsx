/** A button that opens a short list under it. A choice, Escape, or a click anywhere else closes it. */
import React, { useEffect, useRef, useState } from 'react';

export const Drop: React.FC<{ label: React.ReactNode; name?: string; className?: string; disabled?: boolean; children: React.ReactNode }> = ({ label, name, className = '', disabled, children }) => {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
        document.addEventListener('pointerdown', away);
        document.addEventListener('focusin', away);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); document.removeEventListener('keydown', key); };
    }, [open]);
    return (
        <div className={`drop ${className}`} ref={box}>
            <button type="button" aria-expanded={open} aria-label={name} disabled={disabled} onClick={() => setOpen(!open)}>{label}<svg aria-hidden="true" width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 1.5l5 5 5-5" /></svg></button>
            {open && <ul onClick={() => setOpen(false)}>{children}</ul>}
        </div>
    );
};
