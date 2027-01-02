/** What people use their tokens for, in words, from the address of the request that took them. */
const KINDS: Record<string, string> = {
    image: 'Drawings', persona: 'Drawings', 'generate-panel': 'Drawings', 'generate-cover': 'Drawings',
    story: 'Writing', storyboard: 'Writing', rewrite: 'Writing', suggest: 'Writing', 'suggest-cast': 'Writing', beat: 'Writing',
    'analyze-image': 'Looking at photos', 'find-heads': 'Checking drawings',
    'sandbox-write': 'Admin sandbox', 'sandbox-draw': 'Admin sandbox',
    'news-today': 'News shorts', 'news-add': 'News shorts', 'news-facts': 'News shorts', 'news-short': 'News shorts', 'news-check': 'News shorts',
    speech: 'Reading aloud', 'generate-audio': 'Reading aloud', execute: 'Translation',
};
/** Every kind but 'Other' has to be known here. Translation and older pages use their own addresses. */
export const kindOf = (path: string): string => {
    const name = path.replace(/\/async$/, '').split('/').filter(Boolean).pop() || '';
    return KINDS[name] || (/photo|analy/.test(name) ? 'Looking at photos' : 'Other');
};
