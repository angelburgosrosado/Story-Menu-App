/** Who made a story: the name and profiles its maker wants readers to see. Also runs on the server, so nothing but these sites' own https addresses gets through. */
import type { Credit, PublicCredit, Profile } from './types';

const HANDLE = {
    instagram: /^[A-Za-z0-9._]{1,30}$/, tiktok: /^[A-Za-z0-9._]{2,24}$/, youtube: /^[\p{L}\p{N}._-]{3,30}$/u, x: /^[A-Za-z0-9_]{1,15}$/,
};
export const PROFILES: { id: Profile; name: string; hint: string; hosts?: string[]; to?: (handle: string) => string }[] = [
    { id: 'instagram', name: 'Instagram', hint: '@yourname', hosts: ['instagram.com'], to: h => `https://www.instagram.com/${h}` },
    { id: 'tiktok', name: 'TikTok', hint: '@yourname', hosts: ['tiktok.com'], to: h => `https://www.tiktok.com/@${h}` },
    { id: 'youtube', name: 'YouTube', hint: '@yourchannel', hosts: ['youtube.com'], to: h => `https://www.youtube.com/@${encodeURIComponent(h)}` },
    { id: 'x', name: 'X', hint: '@yourname', hosts: ['x.com', 'twitter.com'], to: h => `https://x.com/${h}` },
    { id: 'website', name: 'Website', hint: 'yoursite.com' },
];

const addressIn = (typed: string): URL | null => {
    try {
        const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^[^/]+\.[^/]+:\d/.test(typed) ? typed : `https://${typed}`);
        return /^https?:$/.test(url.protocol) && !url.username && !url.password && /^[^.]+(\.[^.]+)+$/.test(url.hostname) ? url : null;
    } catch { return null; }
};

/** The address of a profile and how to write it, from a name or a pasted link. Null when it is neither. */
export const profileOf = (id: Profile, typed: unknown): { label: string; url: string } | null => {
    const words = typeof typed === 'string' ? typed.trim().slice(0, 200) : '', site = PROFILES.find(p => p.id === id);
    if (!words || !site) return null;
    if (id === 'website') {
        const url = addressIn(words);
        if (!url) return null;
        url.protocol = 'https:';
        return { label: url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '').slice(0, 40), url: url.href };
    }
    let handle = words;
    if (words.includes('/')) {
        const url = addressIn(words);
        if (!url || !site.hosts!.includes(url.hostname.replace(/^(www|m|mobile)\./, ''))) return null;
        const [first = '', second = ''] = url.pathname.split('/').filter(Boolean);
        // Channels without a name have a number instead
        if (id === 'youtube' && first === 'channel') return /^UC[\w-]{22}$/.test(second) ? { label: 'YouTube', url: `https://www.youtube.com/channel/${second}` } : null;
        try { handle = decodeURIComponent(first); } catch { return null; }
        if ((id === 'youtube' || id === 'tiktok') && !handle.startsWith('@')) return null;
    }
    handle = handle.replace(/^@/, '');
    return HANDLE[id].test(handle) ? { label: `@${handle}`, url: site.to!(handle) } : null;
};

export const publicCredit = (credit: Credit | undefined): PublicCredit | undefined => {
    const name = typeof credit?.name === 'string' ? credit.name.trim().slice(0, 80) : '';
    const profiles = PROFILES.flatMap(p => { const found = profileOf(p.id, credit?.profiles?.[p.id]); return found ? [{ site: p.name, ...found }] : []; });
    return name || profiles.length ? { name, profiles } : undefined;
};
