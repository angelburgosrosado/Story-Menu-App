/** Who presents the news in the opening: people we made up, so nobody real is used to promote the site. Pictures are in public/site. */
export interface Host { id: string; name: string; alt: string }
export const HOSTS_SHOWN: Host[] = [
    { id: 'amara', name: 'Amara', alt: 'a news presenter with short curls and a cobalt blue blazer, holding a tablet' },
    { id: 'mateo', name: 'Mateo', alt: 'a news presenter with a trimmed beard and a charcoal suit' },
    { id: 'june', name: 'June', alt: 'a reporter with a black bob and a green coat, holding a microphone' },
];
export interface Headline { title: string; source: string }
/** Ideas for when there is no list of today */
export const IDEAS: Headline[] = [
    { title: 'What the James Webb telescope found lately', source: 'Space' },
    { title: 'The next total solar eclipse', source: 'Science' },
    { title: 'The newest species scientists have named', source: 'Nature' },
    { title: 'The latest world records in sport', source: 'Sport' },
];
