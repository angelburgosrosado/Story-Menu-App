import { calculateTokenCost } from '../pricingIntelligence';
import { getChoices, Providers } from './api';

/** What one drawing costs, in tokens, with the service that is chosen */
export const picturePrice = (providers: Providers | null): number => {
    const ready = (providers?.image || []).filter(p => p.configured);
    const service = ready.find(p => p.id === getChoices().image) || ready.find(p => p.default);
    return calculateTokenCost(service?.id === 'openai' ? 'gpt-image-2.6-flare' : 'flux-3.1-image');
};
