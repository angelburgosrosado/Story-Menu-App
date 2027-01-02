/**
 * AI connection layer: the shapes every AI service shares, and the rules for choosing one.
 * Features ask for writing, a picture or speech here and never name a company's API themselves.
 */

export type Capability = 'text' | 'image' | 'speech';

export interface Picture {
    mimeType: string;
    /** Base64, without a data: prefix */
    data: string;
}

export interface Reference extends Picture {
    /** What the picture shows, written for the artist model */
    label: string;
}

export interface TextRequest {
    prompt: string;
    pictures?: Picture[];
    /** JSON Schema. Every property must be required and objects must set additionalProperties: false. */
    schema?: Record<string, any>;
    /** Lets the writer look things up on the web first, at most this many times. Only for services with `searches`. */
    search?: number;
}

export type AspectRatio = '1:1' | '3:4' | '4:3' | '2:3' | '3:2' | '9:16' | '16:9';
export const ASPECT_RATIOS: AspectRatio[] = ['1:1', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9'];

export interface ImageRequest {
    prompt: string;
    /** In the order the artist model should read them */
    references?: Reference[];
    aspectRatio?: AspectRatio;
    /** Quicker and cheaper, for trying ideas out */
    draft?: boolean;
}

export interface SpeechRequest {
    text: string;
    voice?: string;
}

export interface Usage { tokensIn: number; tokensOut: number; /** Times it looked something up on the web, which is paid for each time */ searches?: number }

export interface CallContext {
    /** Google key typed in by the person using the app */
    googleKey?: string;
    /** Google model picked by the admin routing rules */
    googleModel?: string;
    region?: string;
}

export interface AiProvider {
    id: string;
    name: string;
    keyNames: string[];
    /** Why photos of under-18s may go here once the owner approves it, or why they never may */
    minors: { canApprove: boolean; note: string };
    /** It can look things up on the web while it writes */
    searches?: true;
    model: (capability: Capability, ctx: CallContext) => string;
    write?: (request: TextRequest, ctx: CallContext) => Promise<{ text: string; usage: Usage; /** Web addresses it really looked at, when it was asked to search */ seen?: string[] }>;
    draw?: (request: ImageRequest, ctx: CallContext) => Promise<{ picture: Picture; usage: Usage }>;
    speak?: (request: SpeechRequest, ctx: CallContext) => Promise<{ pcm: string; usage: Usage }>;
}

export type AiErrorCode =
    | 'bad_request' | 'not_configured' | 'not_allowed_for_minors' | 'blocked'
    | 'rate_limited' | 'timeout' | 'failed';

const STATUS: Record<AiErrorCode, number> = {
    bad_request: 400, not_configured: 503, not_allowed_for_minors: 422, blocked: 422,
    rate_limited: 429, timeout: 504, failed: 500,
};

/** An error whose message is safe and useful to show to the person using the app. */
export class AiError extends Error {
    status: number;
    constructor(public code: AiErrorCode, message: string) {
        super(message);
        this.status = STATUS[code];
    }
}

/** Services the owner has confirmed are set up to receive photos of under-18s, e.g. "openai,bfl". */
const approvedForMinors = () => (process.env.AI_MINORS_PHOTOS_OK || '').split(',').map(id => id.trim().toLowerCase()).filter(Boolean);

export const allowsMinors = (provider: AiProvider): boolean =>
    provider.minors.canApprove && approvedForMinors().includes(provider.id);

const MIME_BY_SIGNATURE: [string, string][] = [['/9j/', 'image/jpeg'], ['iVBORw0KGgo', 'image/png'], ['UklGR', 'image/webp'], ['R0lGOD', 'image/gif']];

/** Accepts a data URL or bare base64. The type is read from the picture itself, because labels are often wrong. */
export const toPicture = (image: unknown): Picture => {
    if (typeof image !== 'string' || !image) throw new AiError('bad_request', 'A picture is missing.');
    if (/^https?:/i.test(image)) throw new AiError('bad_request', 'Send the picture itself (a data URL or base64), not a web address.');
    const [, labelled, body] = image.match(/^data:([^;,]*)[^,]*,([\s\S]*)$/) || [null, '', image];
    const data = (body as string).replace(/\s/g, '');
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new AiError('bad_request', 'A picture could not be read.');
    const mimeType = MIME_BY_SIGNATURE.find(([start]) => data.startsWith(start))?.[1] || (labelled as string) || 'image/jpeg';
    return { mimeType, data };
};

export const toDataUrl = (picture: Picture): string => `data:${picture.mimeType};base64,${picture.data}`;

const PHOTO_IN_TEXT = /(?:data:image\/[\w.+-]+;base64,)?[A-Za-z0-9+/]{200,}=*/;

/** Older screens paste a photo's data into a written description. Takes it out, so it is never sent as text. */
export const takePhotoOutOfText = (text: unknown): any => {
    if (typeof text !== 'string' || !PHOTO_IN_TEXT.test(text)) return text;
    return text.replace(new RegExp(PHOTO_IN_TEXT, 'g'), '').replace(/whose appearance is defined by this photo:\s*/i, '').trim();
};
