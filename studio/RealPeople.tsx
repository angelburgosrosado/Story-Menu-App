import React from 'react';
import type { ScreenProps } from './parts';
import { mustSayFiction, nameOf, saysFiction } from './story';

/** Whether readers are told that a story with real people in it is made up. With someone from the library in it, they always are. */
export const RealPeople: React.FC<Pick<ScreenProps, 'session' | 'view'>> = ({ session, view: { story } }) => {
    const always = mustSayFiction(story);
    return (
        <label className="check"><input type="checkbox" checked={saysFiction(story)} disabled={always} onChange={e => { const realPeople = e.target.checked; session.edit(s => ({ ...s, realPeople })); }} />
            <span><strong>Someone in it is a real person.</strong> A note at the end tells readers that the {nameOf(story)} is made up.{always && ' It stays on, because someone from the public people library is in it.'}</span></label>
    );
};
