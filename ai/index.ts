/**
 * The one door to every AI service: picks who does the work, then asks them.
 */
import { passesLocalFilter } from '../i18nModeration';
import { AiError, AiProvider, allowsMinors, CallContext, Capability, ImageRequest, SpeechRequest, TextRequest, Usage } from './core';
import { PROVIDERS } from './providers';

export * from './core';

const METHOD = { text: 'write', image: 'draw', speech: 'speak' } as const;

/** Names older screens send. If that service has no key, the default one does the work instead. */
const OLD_NAMES: Record<string, string> = { gemini: 'google', leonardo: '', llamagen: '', comfyui: '' };

export interface Choice {
    provider?: unknown;
    /** True when a photo of someone under 18 is part of the request */
    containsMinors?: boolean;
    /** The writer has to look things up on the web */
    search?: boolean;
}

/** Google's terms bar apps that under-18s are likely to use, so the live site only uses it once the owner says the site is 18+. */
const isHeldBack = (provider: AiProvider) =>
    provider.id === 'google' && process.env.VERCEL_ENV === 'production' && (process.env.AI_GOOGLE_LIVE || '').trim().toLowerCase() !== 'yes';

const isConfigured = (provider: AiProvider, ctx: CallContext) => !isHeldBack(provider) && (
    provider.keyNames.some(name => (process.env[name] || '').trim()) || (provider.id === 'google' && !!ctx.googleKey));

const can = (provider: AiProvider, capability: Capability) => !!provider[METHOD[capability]];

/** Is this service set up here, and may it be used? */
export const isReady = (id: string, capability: Capability, ctx: CallContext = {}): boolean => PROVIDERS.some(p => p.id === id && can(p, capability) && isConfigured(p, ctx));

const JOB: Record<Capability, string> = { text: 'writing', image: 'drawing', speech: 'reading aloud' };

export const chooseProvider = (capability: Capability, { provider: requested, containsMinors, search }: Choice, ctx: CallContext = {}): AiProvider => {
    const usable = PROVIDERS.filter(p => can(p, capability) && isConfigured(p, ctx) && (!search || p.searches));

    if (requested) {
        const isOldName = typeof requested === 'string' && requested in OLD_NAMES;
        const id = isOldName ? OLD_NAMES[requested as string] : requested;
        const known = PROVIDERS.find(p => p.id === id && can(p, capability));
        if (!known && !isOldName) throw new AiError('bad_request', `That service is not available for ${JOB[capability]}.`);
        const chosen = usable.find(p => p === known);
        if (chosen) {
            if (containsMinors && !allowsMinors(chosen)) {
                throw new AiError('not_allowed_for_minors', `${chosen.name} is not approved for photos of people under 18. ${chosen.minors.note}`);
            }
            return chosen;
        }
        if (!isOldName) throw new AiError('not_configured', `${known!.name} is not set up yet. Ask an admin to add its key, or choose another service.`);
    }

    const preferred = (process.env[`AI_${capability.toUpperCase()}_PROVIDER`] || '').trim().toLowerCase();
    const ordered = [...usable].sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred));
    const chosen = ordered.find(p => !containsMinors || allowsMinors(p));
    if (chosen) return chosen;
    if (usable.length) throw new AiError('not_allowed_for_minors', 'None of the AI services set up here is approved for photos of people under 18. An admin can approve one in the server settings.');
    throw new AiError('not_configured', `No AI service is set up for ${JOB[capability]}. Ask an admin to add a key.`);
};

export interface Result { provider: string; model: string; usage: Usage }

const checkWords = (text: string) => {
    if (!passesLocalFilter(text)) throw new AiError('blocked', 'This contains words the app does not allow.');
};

const describe = (provider: AiProvider, capability: Capability, ctx: CallContext) => ({ provider: provider.id, model: provider.model(capability, ctx) });

export const writeText = async (request: TextRequest, choice: Choice = {}, ctx: CallContext = {}): Promise<Result & { text: string; seen?: string[] }> => {
    const provider = chooseProvider('text', { ...choice, search: !!request.search }, ctx);
    checkWords(request.prompt);
    const { text, usage, seen } = await provider.write!(request, ctx);
    return { text: text.trim(), usage, ...(seen && { seen }), ...describe(provider, 'text', ctx) };
};

export const parseJson = (text: string): any => JSON.parse(text.replace(/```(?:json)?/gi, '').trim());

/** Same as writeText, for answers that must fit a JSON Schema. */
export const writeJson = async <T>(request: TextRequest & { schema: Record<string, any> }, choice: Choice = {}, ctx: CallContext = {}): Promise<Result & { value: T; seen?: string[] }> => {
    const { text, ...rest } = await writeText(request, choice, ctx);
    try {
        return { value: parseJson(text), ...rest };
    } catch {
        throw new AiError('failed', 'The writer sent back something unreadable. Please try again.');
    }
};

export const MINORS_RULE = 'One or more people here are children: keep them fully clothed, their real age, and in a scene suitable for young readers.';

export const drawPicture = async (request: ImageRequest, choice: Choice = {}, ctx: CallContext = {}) => {
    const provider = chooseProvider('image', choice, ctx);
    checkWords(request.prompt);
    const prompt = choice.containsMinors ? `${request.prompt}\n\n${MINORS_RULE}` : request.prompt;
    const { picture, usage } = await provider.draw!({ ...request, prompt }, ctx);
    return { picture, usage, ...describe(provider, 'image', ctx) };
};

export const speakText = async (request: SpeechRequest, choice: Choice = {}, ctx: CallContext = {}): Promise<Result & { pcm: string }> => {
    const provider = chooseProvider('speech', choice, ctx);
    checkWords(request.text);
    const { pcm, usage } = await provider.speak!(request, ctx);
    if (!pcm) throw new AiError('failed', `${provider.name} did not return any sound. Please try again.`);
    return { pcm, usage, ...describe(provider, 'speech', ctx) };
};

/** What the app's settings screen may know about each service. Never includes keys. */
export const listProviders = (ctx: CallContext = {}) => {
    const forCapability = (capability: Capability) => {
        let defaultId = '';
        try { defaultId = chooseProvider(capability, {}, ctx).id; } catch { /* nothing set up */ }
        return PROVIDERS.filter(p => can(p, capability)).map(p => ({
            id: p.id,
            name: p.name,
            configured: isConfigured(p, ctx),
            default: p.id === defaultId,
            ...(capability !== 'speech' && { minorsPhotos: { allowed: allowsMinors(p), note: p.minors.note } }),
        }));
    };
    return { text: forCapability('text'), image: forCapability('image'), speech: forCapability('speech') };
};

