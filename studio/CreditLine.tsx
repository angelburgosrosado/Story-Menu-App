/** Who made a story, at the end of its reading page */
import React from 'react';
import type { PublicCredit } from './types';

export const CreditLine: React.FC<{ credit?: PublicCredit }> = ({ credit }) => credit ? (
    <div className="credit-line" lang="en" dir="ltr">
        <p>{credit.name ? <>Made by <strong dir="auto">{credit.name}</strong></> : 'Made by'}</p>
        {credit.profiles.length > 0 && <ul>{credit.profiles.map(p => <li key={p.site}>{p.site} <a href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.label}</a></li>)}</ul>}
    </div>
) : null;
