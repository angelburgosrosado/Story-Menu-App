/** Who can present the news in the opening. Only people from long ago, as in the Studio (canHost in newsFacts.ts). Pictures are in public/site. */
export interface Host { id: string; name: string; letters: string; alt: string }
export const HOSTS_SHOWN: Host[] = [
    { id: 'franklin', name: 'Benjamin Franklin', letters: 'Franklin', alt: 'Benjamin Franklin in round glasses and a brown coat' },
    { id: 'cleopatra', name: 'Cleopatra', letters: 'Cleopatra', alt: 'Cleopatra in a white dress with a gold and blue collar' },
    { id: 'joan', name: 'Joan of Arc', letters: 'Joan', alt: 'Joan of Arc in steel armor' },
];
export const SAMPLE_TOPIC = 'Why are we closest to the sun in January?';
