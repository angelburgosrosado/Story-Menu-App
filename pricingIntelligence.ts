export const TOKEN_VALUE_USD = 0.01; // 1 Story Token = $0.01 USD
export const PROFIT_MARGIN_MULTIPLIER = 2.0; // 100% markup to cover infrastructure/free tier

export const AI_MODELS = {
    // Image Models (Cost per image in USD)
    'gemini-2.5-flash-image': { type: 'image', costUsd: 0.03 },
    'gemini-nano-banana-3': { type: 'image', costUsd: 0.047 }, // measured 2027-01-01 at 1K, thinking included
    'dall-e-3': { type: 'image', costUsd: 0.04 },
    'flux-3.1-image': { type: 'image', costUsd: 0.024 }, // fast mode, 2 megapixels
    'gpt-image-2.6-flare': { type: 'image', costUsd: 0.06 }, // estimate: OpenAI bills by token, not by picture
    
    // Text Models (Cost per 1K input tokens + 1K output tokens average in USD)
    'gemini-2.5-flash': { type: 'text', costUsd: 0.00015 },
    'gemini-3.5-flash': { type: 'text', costUsd: 0.0003 },
    'gpt-6-luna': { type: 'text', costUsd: 0.0003 },
    'claude-haiku-5-5': { type: 'text', costUsd: 0.0003 },
    
    // Audio/Voice Models (Cost per generation in USD)
    'gemini-3.8-flash-lite-tts': { type: 'audio', costUsd: 0.01 }, // estimate: Google bills by token
    'gpt-audio-1.5': { type: 'audio', costUsd: 0.015 }, // estimate: OpenAI bills by token, for about ten seconds of sound
    'eleven_flash_v2_5': { type: 'audio', costUsd: 0.01 }, // estimate: ElevenLabs bills by character
};

/** OpenAI's price for one web search, on top of the words (read 2027-01-02: $10 per 1,000) */
export const SEARCH_COST_USD = 0.01;

/** What one request cost us in USD, about. Writing is priced per 1,000 tokens, pictures and speech per piece. */
export const costOf = (modelId: string, { tokensIn, tokensOut, searches = 0 }: { tokensIn: number; tokensOut: number; searches?: number }): number => {
    const model = AI_MODELS[modelId as keyof typeof AI_MODELS];
    return model && model.type !== 'text' ? model.costUsd : ((tokensIn + tokensOut) / 1000) * (model?.costUsd || 0.00015) + searches * SEARCH_COST_USD;
};

/**
 * Calculates the required Story Tokens for a given generation.
 * Ensures the platform always remains profitable.
 */
export function calculateTokenCost(modelId: keyof typeof AI_MODELS, estimatedTokens: number = 1000): number {
    const model = AI_MODELS[modelId];
    if (!model) return 1; // Fallback to 1 token

    let costUsd = 0;
    if (model.type === 'image' || model.type === 'audio') {
        costUsd = model.costUsd;
    } else {
        costUsd = (estimatedTokens / 1000) * model.costUsd;
    }

    // Apply markup
    const markedUpUsd = costUsd * PROFIT_MARGIN_MULTIPLIER;
    
    // Convert to Story Tokens (round up to nearest integer to avoid fractional tokens)
    const tokensRequired = Math.ceil(markedUpUsd / TOKEN_VALUE_USD);
    
    // Minimum charge of 1 Token per action
    return Math.max(1, tokensRequired);
}
