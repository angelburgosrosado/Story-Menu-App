/** Today's list for the homepage: the same one the Studio shows. Without it, the page offers ideas and doesn't call them today's news. */
import { useEffect, useState } from 'react';
import type { NewsItem } from '../newsFacts';
import { Headline, IDEAS } from './hosts';

/** As many as fit next to the presenter buttons */
const SHOWN = 5;
export const useHeadlines = (): { headlines: Headline[]; fresh: boolean } => {
    const [today, setToday] = useState<Headline[]>([]);
    useEffect(() => {
        let gone = false;
        fetch('/api/news/today').then(r => r.ok ? r.json() : null).then(list => {
            const items: NewsItem[] = Array.isArray(list?.items) ? list.items : [];
            if (!gone) setToday(items.slice(0, SHOWN).map(i => ({ title: i.title, source: i.sources[0]?.name || '' })));
        }).catch(() => undefined);
        return () => { gone = true; };
    }, []);
    return today.length ? { headlines: today, fresh: true } : { headlines: IDEAS, fresh: false };
};
