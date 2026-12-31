/** Pictures and a caption to post, made from the finished story */
import React, { useEffect, useState } from 'react';
import { captionOf, cardsOf, makeCards } from './cards';
import type { Card } from './cards';
import { pictureOf, saveCards } from './download';
import { Problem, ScreenProps } from './parts';
import { publicStory } from './story';

const NAMES: Record<Card['kind'], string> = { cover: 'The cover', opening: 'How it starts', line: 'The big line', end: 'An invitation to read it' };

export const SocialCards: React.FC<Pick<ScreenProps, 'session' | 'view'>> = ({ session, view }) => {
    const { story, busy, errors, shareToken } = view;
    const shown = publicStory(story), cards = cardsOf(shown);
    /** Changes when a card would look different, and not with every letter typed elsewhere */
    const look = JSON.stringify([shown.title, shown.language, shown.front, shown.prose!.titleStyle, cards]);
    const [made, setMade] = useState<{ look: string; blobs: Blob[]; urls: string[] } | null>(null);
    const [failed, setFailed] = useState('');
    const [copied, setCopied] = useState('');

    useEffect(() => {
        let left = false;
        const timer = setTimeout(() => {
            makeCards(shown, pictureOf(session)).then(blobs => {
                if (left) return;
                setFailed('');
                setMade({ look, blobs, urls: blobs.map(b => URL.createObjectURL(b)) });
            }, e => { if (!left) setFailed(e instanceof Error ? e.message : 'The cards could not be made. Please try again.'); });
        }, made ? 500 : 0);
        return () => { left = true; clearTimeout(timer); };
    // Everything the cards show is in `look`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [look, session]);
    useEffect(() => () => made?.urls.forEach(url => URL.revokeObjectURL(url)), [made]);

    const caption = story.caption ?? captionOf(shown);
    const link = shareToken ? `${window.location.origin}/read/${shareToken}` : '';
    const copy = () => navigator.clipboard.writeText(link && !caption.includes(link) ? `${caption.trim()}\n\n${link}` : caption).then(() => setCopied(caption + link), () => setCopied('no'));
    const ready = made?.look === look;
    return (
        <section className="stack tight" aria-label="Cards to post">
            <h2>Cards to post</h2>
            <p className="quiet">Made from the cover, the opening and the big line. They fit an Instagram or Facebook post.</p>
            {failed ? <p className="notice">{failed}</p> : <ul className="post-cards" tabIndex={0} aria-label="The cards, in order" aria-busy={!ready}>
                {cards.map((card, i) => <li key={card.kind}>{made?.urls[i] && made.blobs.length === cards.length && <img src={made.urls[i]} alt={'text' in card ? `${NAMES[card.kind]}: ${card.text}` : `${NAMES[card.kind]}: ${shown.title}`} />}</li>)}
            </ul>}
            <label className="field">Caption<textarea rows={6} dir="auto" maxLength={2000} value={caption}
                onChange={e => { const text = e.target.value; session.edit(s => ({ ...s, caption: text })); }}
                onBlur={() => { if (story.caption !== undefined && !story.caption.trim()) session.update(({ caption: _, ...s }) => s); }} /></label>
            <div className="post-buttons">
                <button type="button" className="btn" disabled={!ready || busy.has('cards')} onClick={() => { void saveCards(session, made!.blobs); }}>{ready || failed ? 'Save the cards' : 'Making the cards'}</button>
                <button type="button" className="btn" onClick={() => { void copy(); }}>{copied === caption + link ? 'Caption copied' : 'Copy the caption'}</button>
            </div>
            {copied === 'no' && <p className="notice">This browser blocked copying. Select the caption and copy it yourself.</p>}
            <p className="quiet">{link ? 'The reading link is added at the end when you copy the caption.' : 'Copy the reading link first, and the caption brings it along.'}</p>
            <Problem error={errors.cards} />
        </section>
    );
};
