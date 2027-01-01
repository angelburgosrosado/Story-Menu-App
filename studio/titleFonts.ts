/** The letters of a short story: one typeface for the words, and one for each style of title */
import '@fontsource-variable/literata/index.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/big-shoulders/index.css';
import '@fontsource/almendra/700.css';
import '@fontsource/caprasimo';
import '@fontsource/federo';
import type { TitleStyle } from './types';

export const BOOK_FONT = '"Literata Variable", Georgia, serif';
/** `weight` may also say how wide the letters are. `size` evens out typefaces that look larger or smaller than the others */
export const TITLE_FONTS: Record<TitleStyle, { family: string; weight: number | string; size: number; /** Starts at the edge, where the others stand in the middle */ atEdge?: true }> = {
    modern: { family: '"Archivo Variable", "Arial Black", sans-serif', weight: '800 semi-expanded', size: 0.84, atEdge: true },
    elegant: { family: '"Federo", Georgia, serif', weight: 400, size: 1 },
    round: { family: '"Caprasimo", Georgia, serif', weight: 400, size: 0.88 },
    bold: { family: '"Big Shoulders Variable", "Arial Narrow", sans-serif', weight: 800, size: 1.12 },
    old: { family: '"Almendra", Georgia, serif', weight: 700, size: 1.04 },
};
export const titleFont = (style: TitleStyle): Record<string, string | number> => {
    const { family, weight, size, atEdge } = TITLE_FONTS[style] || TITLE_FONTS.elegant;
    return { '--title': family, '--title-weight': weight, '--title-size': size, '--title-align': atEdge ? 'start' : 'center', '--title-space': atEdge ? '-.02em' : '0',
        /* Beside the edge, a big line starts where the other words do */
        '--line-width': atEdge ? 'calc(38 * var(--size) + 48px)' : '13em' };
};

/** Shown to readers when someone in the story is, or was, a real person. In the language of the story. */
const FICTION: Record<string, string> = {
    en: 'This is fiction. Some of the people in it are real, but what happens here is made up.',
    es: 'Esto es ficción. Algunas de las personas son reales, pero lo que ocurre aquí es inventado.',
    fr: 'Ceci est une fiction. Certaines personnes sont réelles, mais ce qui se passe ici est inventé.',
    de: 'Dies ist eine erfundene Geschichte. Einige der Personen sind real, aber was hier geschieht, ist erdacht.',
    it: 'Questa è un’opera di fantasia. Alcune persone sono reali, ma ciò che accade qui è inventato.',
    pt: 'Isto é ficção. Algumas das pessoas são reais, mas o que acontece aqui é inventado.',
    nl: 'Dit is fictie. Sommige mensen zijn echt, maar wat hier gebeurt is verzonnen.',
    pl: 'To fikcja. Niektóre osoby są prawdziwe, ale wydarzenia zostały zmyślone.',
    uk: 'Це вигадка. Деякі люди справжні, але події вигадані.',
    tr: 'Bu bir kurgudur. Bazı kişiler gerçektir, ancak burada olanlar uydurmadır.',
    ar: 'هذه قصة خيالية. بعض الأشخاص فيها حقيقيون، لكن الأحداث من نسج الخيال.',
    he: 'זהו סיפור בדיוני. חלק מהאנשים אמיתיים, אך האירועים בדויים.',
    hi: 'यह एक काल्पनिक कहानी है। इसमें कुछ लोग वास्तविक हैं, लेकिन घटनाएँ काल्पनिक हैं।',
    ja: 'この物語はフィクションです。実在の人物が登場しますが、出来事は創作です。',
    ko: '이 이야기는 허구입니다. 일부 인물은 실존하지만 사건은 지어낸 것입니다.',
    zh: '本故事纯属虚构。部分人物真实存在，但情节均为虚构。',
};
export const fictionNote = (language: string): string => FICTION[language.slice(0, 2)] || FICTION.en;
