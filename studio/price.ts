import { calculateTokenCost } from '../pricingIntelligence';
import { getChoices, Providers } from './api';
import { isSatire } from './story';
import type { Story } from './types';

const MODELS: Record<string, Parameters<typeof calculateTokenCost>[0]> = { openai: 'gpt-image-2.6-flare', google: 'gemini-nano-banana-3' };
/** What one drawing for this story costs, in tokens, with the service that will draw it */
export const picturePrice = (providers: Providers | null, story: Pick<Story, 'cast'>): number => {
    const ready = (providers?.image || []).filter(p => p.configured);
    const service = isSatire(story) ? 'google' : (ready.find(p => p.id === getChoices().image) || ready.find(p => p.default))?.id;
    return calculateTokenCost(MODELS[service || ''] || 'flux-3.1-image');
};
