/** The three stories the opening can show. Each one colors the whole page (home.css). In a line, @ is the name of the lead. */
export interface World { id: string; name: string; title: string; line: string; alt: string }

export const LEAD = 'Elena';
export const WORLDS: World[] = [
    { id: 'summer', name: 'Rooftop summer', title: 'The rooftop summer of', line: '@ inherits a rooftop where it is always summer, even in January. One thing can be taken out of the garden, and only once.', alt: 'a rooftop garden in full flower, above a city white with snow' },
    { id: 'ferry', name: 'Night ferry', title: 'The night ferry of', line: 'On the last ferry home, every passenger stands with their back to @. Then one of them says a name that only family knows.', alt: 'the deck of a ferry at night, with passengers who all look away' },
    { id: 'moon', name: 'Café on the moon', title: 'The moon café of', line: '@ runs the only café on the moon. After six quiet years, a second customer walks in.', alt: 'the gray ground of the moon, with a coffee bar and the Earth behind' },
];
export const lineFor = (world: World, name: string) => world.line.replace('@', name.trim() || LEAD);
