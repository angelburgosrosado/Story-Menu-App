/** Who presents the news in the opening: people we made up, so nobody real is used to promote the site. Pictures are in public/site. */
export interface Host { id: string; name: string; alt: string }
export const HOSTS_SHOWN: Host[] = [
    { id: 'amara', name: 'Amara', alt: 'a news presenter with short curls and a cobalt blue blazer, holding a tablet' },
    { id: 'mateo', name: 'Mateo', alt: 'a news presenter with a trimmed beard and a charcoal suit' },
    { id: 'june', name: 'June', alt: 'a reporter with a black bob and a green coat, holding a microphone' },
];
/** What the opening shows until today's list is there (MOCK-UP: real headlines of January 2, 2027, by hand) */
export interface Headline { title: string; source: string }
export const HEADLINES: Headline[] = [
    { title: 'What is La Niña? All you need to know about El Niño’s cool counterpart in 2027', source: 'Euronews' },
    { title: 'Space 2027: Missions, technologies and trends to watch', source: 'Euronews' },
    { title: 'Seven of the biggest sporting events worth travelling for in 2027', source: 'Euronews' },
    { title: 'Ryanair launches 180 new flight routes for 2027', source: 'Euronews' },
];
