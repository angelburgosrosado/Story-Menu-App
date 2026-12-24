/**
 * Screen Name: Backend Server Controller
 * Purpose: Central API backend, Gemini LLM integrations, provider-agnostic AI routing, and system orchestrator
 * Version: 2.3.3
 * Date: 2026-12-23
 * Phase: Phase 6 - Production Launch Stability
 * What changed in this revision:
 *   - Google pictures use a current model with the character reference pictures, and stand in for Leonardo when it has no key
 *   - A picture that cannot be drawn now returns an error instead of a stock photo
 *   - The last page resolves the story, and mentions the reader's choice only when one was made
 *   - Story pages now receive each character's name, personality and look, and the chosen language and style
 *   - The likeness photo and face swap follow the character the page is about, including the villain
 *   - Admin login no longer accepts a password written in the code; it uses ADMIN_LOGIN_PASSWORD
 *   - Database reconnect now needs an admin, and the unused public connection check is gone
 *   - Removed the public route that returned the database connection string
 *   - Character vault list and delete now need sign-in and only reach the caller's own characters
 *   - Configured rawBody capture in express.json verify callback for authentic Stripe webhook signature verification
 *   - Fixed prompt_templates seed JSON serialization for Neon PostgreSQL JSONB columns
 *   - Confirmed story_goals importance column compatibility with string values
 * 
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { AiError, AiProvider, CallContext, Capability, Choice, chooseProvider, drawPicture, listProviders, parseJson, speakText, takePhotoOutOfText, toDataUrl, toPicture, writeJson, writeText } from './ai';
import type { Reference, Usage } from './ai';
import { drawingRequest, headsRequest, isDrawingRequest, photoRequest, storyboardRequest, suggestionRequest, tidyHeads, tidyPhotoReading, tidyStoryboard, tidySuggestion } from './ai/story';
import { databaseUrl, getDbPool, isDatabaseConnected, initializeDatabaseSchema, resetConnectionState } from './db';
import { getRole, getSavedSetting, isBootstrapAdmin, spendTokens } from './db/store';
import { ALLOWED_ORIGINS, getSessionUser, hasConfirmedEmail } from './auth/session';
import { createAuthProxy } from './auth/proxy';
import { createBillingRouter, grantPurchase } from './routes/billing';
import { createLibraryRouter } from './routes/library';
import { calculateTokenCost, AI_MODELS } from './pricingIntelligence';
import apiV1Router from './routes/v1/index';
import { createStoriesRouter } from './routes/stories';
import classroomRouter from './routes/classroom';
import adminRoutesRouter from './routes/admin';
import adminAiRouter from './routes/admin-ai';
import adminUsersRouter from './routes/admin-users';
import adminContentRouter from './routes/admin-content';
import adminCreativeRouter from './routes/admin-creative';
import adminModerationRouter from './routes/admin-moderation';
import adminSystemRouter from './routes/admin-system';
import adminAnalyticsRouter from './routes/admin-analytics';
import adminCharactersRouter from './routes/admin-characters';
import { isRetiredPassword, matchesConfiguredAdmin } from './adminLogin';
import { setMemoryDb as setAdminHelpersDb } from './admin-helpers';
import { GENRES, STYLE_KEYWORDS, ART_STYLES, StartingFormat, CreatorFlow, StoryGoal } from './types';
import { CastMemberBrief, describeCastMember, focusCharacter } from './storyCast';
import Stripe from 'stripe';
import { DEFAULT_CATEGORIES, DEFAULT_FORMATS, DEFAULT_FLOWS, DEFAULT_GOALS, DEFAULT_USAGE_MODES, DEFAULT_PERSONAS, DEFAULT_STYLES, DEFAULT_PROMPT_TEMPLATES, DEFAULT_LANGUAGES, DEFAULT_GLOSSARY, DEFAULT_WORKFLOWS, DEFAULT_VOICES, DEFAULT_SOUNDTRACKS, DEFAULT_NARRATION_WORKFLOWS } from './admin-constants';

import { generalLimiter, aiGenerationLimiter, pictureCheckLimiter, authLimiter, checkoutLimiter, enforceTokenBudget } from './middleware/rateLimit';
import { securityHeaders, validate, validateImageUpload, geminiSuggestSchema } from './middleware/security';
import { logger } from './middleware/logger';
import { errorTracker } from './middleware/errorTracker';
import { requireRole } from './middleware/rbac';
import { jobQueue } from './middleware/jobQueue';
import { enqueueGenerationJob, getGenerationJobStatus, startGenerationWorker, closeGenerationQueue, GenerationJobData } from './jobs/queue';

let startupError: any = null;

if (!process.env.VERCEL) {
    process.on('uncaughtException', (err) => {
        console.error('🚨 UNCAUGHT EXCEPTION:', err && (err.stack || err.message || err));
        process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
        console.error('⚠️ UNHANDLED PROMISE REJECTION:', reason);
    });
}


const app = express();

let _filename = '';
let _dirname = '';
if (typeof __filename !== 'undefined' && __filename) {
    _filename = __filename;
} else {
    try {
        _filename = fileURLToPath(import.meta.url);
    } catch {
        _filename = '';
    }
}

if (typeof __dirname !== 'undefined' && __dirname) {
    _dirname = __dirname;
} else if (_filename) {
    _dirname = path.dirname(_filename);
} else {
    _dirname = process.cwd();
}

/** Whether an account may use the admin screens: by its role, or by being named in ADMIN_EMAIL. */
async function isAdminUser(email: string): Promise<boolean> {
    if (!email) return false;
    if (isBootstrapAdmin(email)) return true;
    const role = await getRole(email);
    return role === 'admin' || role === 'super_admin';
}

/** Charges an account. Admins can go below zero, everyone else needs the balance. */
async function consumeTokens(email: string, amount: number): Promise<boolean> {
    if (!email) return false;
    const isAdmin = await isAdminUser(email);
    // Someone who came in with the admin password may have no account to charge
    if (isAdmin && (await getRole(email)) === null) return true;
    return spendTokens(email, amount, isAdmin && await hasConfirmedEmail(email));
}

// Safely load local .env credentials if they exist in the root folder
try {
    const envPath = path.join(process.cwd(), '.env');
     if (!fs.existsSync(envPath)) {
        fs.mkdirSync(envPath, { recursive: true });
    }
} catch (err) {}

/** A setting from the admin screens, or the hosting setting with the same name. */
async function getSettingValue(key: string): Promise<string> {
    const saved = await getSavedSetting(key);
    if (saved) return saved;
    const memorySetting = !isDatabaseConnected() && memoryDb.app_settings?.find((s:any) => s.key_name === key.toLowerCase());
    return (memorySetting && memorySetting.key_value) || process.env[key.toUpperCase()] || '';
}

export function setupServer(app: express.Application) {
    try {
        const envPath = path.join(process.cwd(), '.env');
        const envContent = fs.readFileSync(envPath, 'utf8');
        envContent.split('\n').forEach((line) => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const eqIdx = trimmed.indexOf('=');
                if (eqIdx !== -1) {
                    const key = trimmed.substring(0, eqIdx).trim();
                    const val = trimmed.substring(eqIdx + 1).trim();
                    if (key && !process.env[key]) {
                        process.env[key] = val;
                    }
                }
            }
        });
        console.info("💡 Local .env configuration loaded successfully.");
    } catch (err) {
        console.warn("Could not read local .env file:", err);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// AI ENGINE SEED DATA — Providers, Models, Workflows, Routing Rules, Fallbacks

// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_AI_PROVIDERS = [
    {
        id: "prov-google", slug: "google-ai", displayName: "Google Gemini",
        providerType: "multimodal", apiKeyEnvVar: "GEMINI_API_KEY",
        baseUrl: "https://generativelanguage.googleapis.com",
        capabilities: ["text", "image", "audio", "multimodal"],
        status: "Active", internalTestingOnly: false, sortOrder: 1,
        notes: "Primary provider for text, image generation, and TTS narration."
    },
    {
        id: "prov-openai", slug: "openai-api", displayName: "OpenAI GPT",
        providerType: "text", apiKeyEnvVar: "OPENAI_API_KEY",
        baseUrl: "https://api.openai.com",
        capabilities: ["text"],
        status: "Configured", internalTestingOnly: true, sortOrder: 2,
        notes: "Secondary text provider. Used as fallback for story outline when Gemini is degraded."
    },
    {
        id: "prov-elevenlabs", slug: "elevenlabs-voice", displayName: "ElevenLabs Speech",
        providerType: "narration", apiKeyEnvVar: "ELEVENLABS_API_KEY",
        baseUrl: "https://api.elevenlabs.io",
        capabilities: ["audio", "narration"],
        status: "Configured", internalTestingOnly: true, sortOrder: 3,
        notes: "Premium voice narration provider. High User tier and above."
    },
    {
        id: "prov-leonardo", slug: "leonardo-ai", displayName: "Leonardo.AI",
        providerType: "image", apiKeyEnvVar: "LEONARDO_API_KEY",
        baseUrl: "https://cloud.leonardo.ai/api/rest/v1",
        capabilities: ["image"],
        status: "Configured", internalTestingOnly: true, sortOrder: 4,
        notes: "Specialist image provider for comic panels and cover art. High User tier."
    },
    {
        id: "prov-anthropic", slug: "anthropic-claude", displayName: "Anthropic Claude",
        providerType: "text", apiKeyEnvVar: "ANTHROPIC_API_KEY",
        baseUrl: "https://api.anthropic.com",
        capabilities: ["text"],
        status: "Planned", internalTestingOnly: true, sortOrder: 5,
        notes: "Planned third text provider for long-form story drafts."
    }
];

const DEFAULT_AI_MODELS = [
    // Google Gemini — Text / Multimodal
    {
        id: "model-gemini-flash", providerId: "prov-google", slug: "gemini-2.5-flash",
        displayName: "Gemini 2.5 Flash", capabilityTypes: ["text", "multimodal"],
        costTier: "Low", performanceTier: "Standard", maxTokens: 8192,
        status: "Active", internalTestingOnly: false,
        notes: "Default model for Free tier text generation and suggestions."
    },
    {
        id: "model-gemini-pro", providerId: "prov-google", slug: "gemini-2.5-pro",
        displayName: "Gemini 2.5 Pro", capabilityTypes: ["text", "multimodal"],
        costTier: "Medium", performanceTier: "Premium", maxTokens: 32768,
        status: "Active", internalTestingOnly: false,
        notes: "Premium text model for High User tier. Richer story outlines and narrative detail."
    },
    // Google Gemini — Image Generation
    {
        id: "model-gemini-image", providerId: "prov-google", slug: "gemini-2.5-flash-image",
        displayName: "Gemini Image Flash", capabilityTypes: ["image", "multimodal"],
        costTier: "Medium", performanceTier: "Standard", maxTokens: 0,
        status: "Active", internalTestingOnly: false,
        notes: "Used for character sheet and persona generation. Supports reference images."
    },
    {
        id: "model-imagen4", providerId: "prov-google", slug: "imagen-4.0-generate-001",
        displayName: "Imagen 4", capabilityTypes: ["image"],
        costTier: "High", performanceTier: "Ultra", maxTokens: 0,
        status: "Active", internalTestingOnly: false,
        notes: "High-quality scene panel and cover generation for Entry and High User tiers."
    },
    // Google Gemini — TTS Narration
    {
        id: "model-gemini-tts", providerId: "prov-google", slug: "gemini-3.8-flash-lite-tts",
        displayName: "Gemini TTS Flash", capabilityTypes: ["audio", "narration"],
        costTier: "Low", performanceTier: "Standard", maxTokens: 0,
        status: "Active", internalTestingOnly: false,
        notes: "Free and Entry tier narration using Gemini built-in TTS voices."
    },
    // OpenAI
    {
        id: "model-gpt-4o", providerId: "prov-openai", slug: "gpt-4o",
        displayName: "GPT-4o", capabilityTypes: ["text"],
        costTier: "High", performanceTier: "Ultra", maxTokens: 128000,
        status: "Configured", internalTestingOnly: true,
        notes: "Text fallback provider for outline generation when Gemini quota is exhausted."
    },
    // ElevenLabs
    {
        id: "model-eleven-mono", providerId: "prov-elevenlabs", slug: "eleven_monolingual_v1",
        displayName: "ElevenLabs Monolingual v1", capabilityTypes: ["audio", "narration"],
        costTier: "High", performanceTier: "Ultra", maxTokens: 0,
        status: "Configured", internalTestingOnly: true,
        notes: "Premium narration for High User tier. Best for English single-voice stories."
    },
    // Leonardo.AI
    {
        id: "model-leonardo-comic", providerId: "prov-leonardo", slug: "leonardo-comic-v2",
        displayName: "Leonardo Comic v2", capabilityTypes: ["image"],
        costTier: "High", performanceTier: "Ultra", maxTokens: 0,
        status: "Configured", internalTestingOnly: true,
        notes: "Specialist comic-style image model. High User tier comic panel generation."
    }
];

const DEFAULT_AI_WORKFLOWS = [
    {
        id: "flow-text-outline", slug: "text_outline_generation", title: "Story Outline Brainstorm",
        workflowType: "Outline", capabilityTypes: ["text"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-flash", status: "Active", internalTestingOnly: false,
        description: "Generates chapter-by-chapter story blueprints and narrative beats."
    },
    {
        id: "flow-text-beat", slug: "beat_content_generation", title: "Scene Beat Writer",
        workflowType: "BeatContent", capabilityTypes: ["text"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-flash", status: "Active", internalTestingOnly: false,
        description: "Writes per-panel captions, dialogue, and scene descriptions."
    },
    {
        id: "flow-image-scene", slug: "image_scene_generation", title: "Scene Comic Panel",
        workflowType: "SceneImage", capabilityTypes: ["image"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-image", status: "Active", internalTestingOnly: false,
        description: "Generates vertical comic panels from scene descriptions and character references."
    },
    {
        id: "flow-image-cover", slug: "cover_image_generation", title: "Story Cover Art",
        workflowType: "CoverImage", capabilityTypes: ["image"], defaultProviderId: "prov-google",
        defaultModelId: "model-imagen4", status: "Active", internalTestingOnly: false,
        description: "Generates full-page story covers with title treatment and character composition."
    },
    {
        id: "flow-image-character", slug: "character_sheet_generation", title: "Character Sheet Builder",
        workflowType: "CharacterImage", capabilityTypes: ["image", "multimodal"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-image", status: "Active", internalTestingOnly: false,
        description: "Generates full-body character sheets from persona descriptions and reference photos."
    },
    {
        id: "flow-narration", slug: "narration_generation", title: "Story Narration",
        workflowType: "Narration", capabilityTypes: ["audio", "narration"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-tts", status: "Active", internalTestingOnly: false,
        description: "Converts story text to spoken narration audio per scene or chapter."
    },
    {
        id: "flow-translation", slug: "translation_generation", title: "Story Translation",
        workflowType: "Translation", capabilityTypes: ["text"], defaultProviderId: "prov-google",
        defaultModelId: "model-gemini-flash", status: "Active", internalTestingOnly: false,
        description: "Translates story content panel-by-panel or chapter-by-chapter with glossary support."
    }
];

const DEFAULT_AI_ROUTING_RULES: any[] = [
    // ── Story Outline (text_outline_generation) ─────────────────────────────
    { id: "rule-free-outline",    workflowSlug: "text_outline_generation",  planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-entry-outline",   workflowSlug: "text_outline_generation",  planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-pro-outline",     workflowSlug: "text_outline_generation",  planTier: "High User",  environment: "production", providerId: "prov-google",    modelId: "model-gemini-pro",  status: "Active", priority: 1 },
    // ── Beat Content (beat_content_generation) ──────────────────────────────
    { id: "rule-free-beat",       workflowSlug: "beat_content_generation",  planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-entry-beat",      workflowSlug: "beat_content_generation",  planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-pro-beat",        workflowSlug: "beat_content_generation",  planTier: "High User",  environment: "production", providerId: "prov-google",    modelId: "model-gemini-pro",  status: "Active", priority: 1 },
    // ── Scene Panel Image (image_scene_generation) ──────────────────────────
    { id: "rule-free-scene",      workflowSlug: "image_scene_generation",   planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-image", status: "Active", priority: 1 },
    { id: "rule-entry-scene",     workflowSlug: "image_scene_generation",   planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-imagen4",      status: "Active", priority: 1 },
    { id: "rule-pro-scene",       workflowSlug: "image_scene_generation",   planTier: "High User",  environment: "production", providerId: "prov-leonardo",  modelId: "model-leonardo-comic", status: "Active", priority: 1 },
    // ── Cover Art (cover_image_generation) ─────────────────────────────────
    { id: "rule-free-cover",      workflowSlug: "cover_image_generation",   planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-image", status: "Active", priority: 1 },
    { id: "rule-entry-cover",     workflowSlug: "cover_image_generation",   planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-imagen4",      status: "Active", priority: 1 },
    { id: "rule-pro-cover",       workflowSlug: "cover_image_generation",   planTier: "High User",  environment: "production", providerId: "prov-google",    modelId: "model-imagen4",      status: "Active", priority: 1 },
    // ── Narration (narration_generation) ────────────────────────────────────
    { id: "rule-free-narr",       workflowSlug: "narration_generation",     planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-tts",   status: "Active", priority: 1 },
    { id: "rule-entry-narr",      workflowSlug: "narration_generation",     planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-gemini-tts",   status: "Active", priority: 1 },
    { id: "rule-pro-narr",        workflowSlug: "narration_generation",     planTier: "High User",  environment: "production", providerId: "prov-elevenlabs", modelId: "model-eleven-mono",  status: "Active", priority: 1 },
    // ── Translation (translation_generation) ────────────────────────────────
    { id: "rule-free-trans",      workflowSlug: "translation_generation",   planTier: "Free",       environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-entry-trans",     workflowSlug: "translation_generation",   planTier: "Entry",      environment: "production", providerId: "prov-google",    modelId: "model-gemini-flash", status: "Active", priority: 1 },
    { id: "rule-pro-trans",       workflowSlug: "translation_generation",   planTier: "High User",  environment: "production", providerId: "prov-google",    modelId: "model-gemini-pro",   status: "Active", priority: 1 },
    // ── Character Sheet (character_sheet_generation) ─────────────────────────
    { id: "rule-free-char",       workflowSlug: "character_sheet_generation", planTier: "Free",     environment: "production", providerId: "prov-google",    modelId: "model-gemini-image", status: "Active", priority: 1 },
    { id: "rule-entry-char",      workflowSlug: "character_sheet_generation", planTier: "Entry",    environment: "production", providerId: "prov-google",    modelId: "model-gemini-image", status: "Active", priority: 1 },
    { id: "rule-pro-char",        workflowSlug: "character_sheet_generation", planTier: "High User",environment: "production", providerId: "prov-google",    modelId: "model-gemini-image", status: "Active", priority: 1 }
];

const DEFAULT_AI_FALLBACK_CONFIGS: any[] = [
    {
        id: "fallback-text-outline", workflowSlug: "text_outline_generation",
        primaryProviderId: "prov-google", primaryModelId: "model-gemini-pro",
        fallbackProviderId: "prov-google", fallbackModelId: "model-gemini-flash",
        triggerConditions: ["quota_exceeded", "rate_limited", "provider_error"],
        status: "Active"
    },
    {
        id: "fallback-image-scene", workflowSlug: "image_scene_generation",
        primaryProviderId: "prov-leonardo", primaryModelId: "model-leonardo-comic",
        fallbackProviderId: "prov-google", fallbackModelId: "model-imagen4",
        triggerConditions: ["provider_error", "timeout"],
        status: "Active"
    },
    {
        id: "fallback-narration", workflowSlug: "narration_generation",
        primaryProviderId: "prov-elevenlabs", primaryModelId: "model-eleven-mono",
        fallbackProviderId: "prov-google", fallbackModelId: "model-gemini-tts",
        triggerConditions: ["quota_exceeded", "provider_error"],
        status: "Active"
    }
];

const memoryDb = {
    users: [] as any[],
    character_vault: [] as any[],
    projects: [] as any[],
    project_casting: [] as any[],
    content_categories: [...DEFAULT_CATEGORIES],
    starting_formats: [...DEFAULT_FORMATS],
    creator_flows: [...DEFAULT_FLOWS],
    story_goals: [...DEFAULT_GOALS],
    personas: [...DEFAULT_PERSONAS] as any[],
    usage_modes: [...DEFAULT_USAGE_MODES] as any[],
    reference_images: [] as any[],
    role_assignments: [] as any[],
    styles: [...DEFAULT_STYLES] as any[],
    prompt_templates: [...DEFAULT_PROMPT_TEMPLATES] as any[],
    image_generation_jobs: [] as any[],
    panel_generation_requests: [] as any[],
    cover_generation_requests: [] as any[],
    generated_assets: [] as any[],
    languages: [...DEFAULT_LANGUAGES] as any[],
    glossary_entries: [...DEFAULT_GLOSSARY] as any[],
    translation_workflows: [...DEFAULT_WORKFLOWS] as any[],
    project_language_settings: [] as any[],
    translation_units: [] as any[],
    translation_jobs: [] as any[],
    language_availability_rules: [] as any[],
    voices: [...DEFAULT_VOICES] as any[],
    soundtrack_items: [...DEFAULT_SOUNDTRACKS] as any[],
    narration_workflows: [...DEFAULT_NARRATION_WORKFLOWS] as any[],
    project_narration_settings: [] as any[],
    narration_units: [] as any[],
    narration_jobs: [] as any[],
    audio_assets: [] as any[],
    voice_availability_rules: [] as any[],
    ai_providers: [...DEFAULT_AI_PROVIDERS] as any[],
    ai_models: [...DEFAULT_AI_MODELS] as any[],
    ai_workflows: [...DEFAULT_AI_WORKFLOWS] as any[],
    ai_routing_rules: [...DEFAULT_AI_ROUTING_RULES] as any[],
    ai_fallback_configs: [] as any[],
    ai_plan_tier_maps: [] as any[],
    admin_users: [] as any[],
    admin_sessions: [] as any[],
    subscription_plans: [] as any[],
    webhook_logs: [] as any[],
    app_settings: [
        { key_name: 'stripe_publishable_key', key_value: process.env.STRIPE_PUBLISHABLE_KEY || '', is_secret: false },
        { key_name: 'stripe_secret_key', key_value: process.env.STRIPE_SECRET_KEY || '', is_secret: true },
        { key_name: 'paypal_client_id', key_value: process.env.PAYPAL_CLIENT_ID || '', is_secret: false },
        { key_name: 'paypal_secret', key_value: process.env.PAYPAL_SECRET || '', is_secret: true }
    ] as any[],
};

// Insert a default anonymous creator in-memory
memoryDb.users.push({
    id: '00000000-0000-0000-0000-000000000000',
    email: 'local-creator@infinite.multiverse',
    created_at: new Date()
});

// Seed fallback configs into memoryDb
memoryDb.ai_fallback_configs.push(...DEFAULT_AI_FALLBACK_CONFIGS);

// ─── In-memory fallback handlers for async generation jobs ──────────────────
jobQueue.on('generate-image', async (data: GenerationJobData) => {
    const { kind, jobId, requestId, assetId, payload } = data;
    const previewUrls = [
        'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&q=80&w=300',
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=300',
        'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&q=80&w=300'
    ];
    const previewUrl = kind === 'cover'
        ? 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=400'
        : previewUrls[Math.floor(Math.random() * previewUrls.length)];

    const job = memoryDb.image_generation_jobs.find((j: any) => j.id === jobId);
    if (job) {
        job.status = 'Completed';
        job.outputAssetIds = [assetId];
        job.completedAt = new Date().toISOString();
    }
    if (kind === 'panel') {
        const request = memoryDb.panel_generation_requests.find((r: any) => r.id === requestId);
        if (request) {
            request.generationState = 'Completed';
            request.selectedAssetId = assetId;
            request.variantAssetIds = [assetId];
        }
    } else if (kind === 'cover') {
        const request = memoryDb.cover_generation_requests.find((r: any) => r.id === requestId);
        if (request) {
            request.generationState = 'Completed';
            request.selectedAssetId = assetId;
            request.variantAssetIds = [assetId];
        }
    }
    memoryDb.generated_assets.push({
        id: assetId, assetType: kind === 'cover' ? 'Cover' : 'Panel', sourceJobId: jobId, sourceRequestId: requestId,
        previewUrl, status: 'Completed', selected: true, approved: true, archived: false,
        moderationState: 'Approved', createdAt: new Date().toISOString()
    });
});

jobQueue.on('generate-audio', async (data: GenerationJobData) => {
    const { jobId, requestId, assetId, payload } = data;
    const { text, voiceId, projectId, parentContentId } = payload;
    const unitId = requestId || crypto.randomUUID();
    const job = memoryDb.narration_jobs.find((j: any) => j.id === jobId);
    if (job) {
        job.status = 'Completed';
        job.resultBindingIds = [assetId];
        job.completedAt = new Date().toISOString();
    }
    memoryDb.narration_units.push({
        id: unitId, projectId: projectId || 'current-project', parentContentType: 'Panel',
        parentContentId: parentContentId || 'current-panel', textBindingId: 'caption-text',
        sourceText: text, languageCode: 'en-US', assignedVoiceId: voiceId || 'voice-narrator-1',
        narrationMode: 'narrator-only', pacingMode: 'standard', status: 'Completed',
        reviewStatus: 'Approved', outputAssetId: assetId, overrideApplied: false
    });
    memoryDb.audio_assets.push({
        id: assetId, assetType: 'Panel', sourceJobId: jobId, sourceUnitId: unitId,
        previewUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        status: 'Completed', selected: true, approved: true, archived: false,
        moderationState: 'Approved', durationMs: 4500, createdAt: new Date().toISOString()
    });
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isValidUuid(val: string): boolean {
    return UUID_REGEX.test(val);
}

// ─────────────────────────────────────────────────────────────────────────────
// resolveAIRoute — Provider-Agnostic Routing Boundary
//
// All AI calls MUST resolve their provider + model through this function.
// This is the single choke-point that reads routing rules, applies plan-tier
// logic, and returns a concrete {providerId, modelId, modelSlug, providerSlug}.
// ─────────────────────────────────────────────────────────────────────────────
interface AIRouteResolution {
    providerId: string;
    modelId: string;
    modelSlug: string;
    providerSlug: string;
    resolvedBy: 'rule' | 'workflow_default' | 'hardcoded_fallback';
}

class InsufficientTokens extends Error {}

function resolveAIRoute(
    workflowSlug: string,
    userTier: string = 'Free',
    env: string = 'production'
): AIRouteResolution {
    const tiers = [userTier, 'Free'];
    const rules: any[] = memoryDb.ai_routing_rules || [];

    // Find the highest-priority active rule matching workflow + tier + env
    for (const tier of tiers) {
        const match = rules
            .filter(r =>
                r.workflowSlug === workflowSlug &&
                r.planTier === tier &&
                (r.environment === env || r.environment === 'production') &&
                r.status === 'Active'
            )
            .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))[0];

        if (match) {
            const model = (memoryDb.ai_models || []).find((m: any) => m.id === match.modelId);
            const provider = (memoryDb.ai_providers || []).find((p: any) => p.id === match.providerId);
            return {
                providerId: match.providerId,
                modelId: match.modelId,
                modelSlug: model?.slug || match.modelId,
                providerSlug: provider?.slug || match.providerId,
                resolvedBy: 'rule'
            };
        }
    }

    // Fallback: use the workflow's default model
    const workflow = (memoryDb.ai_workflows || []).find((w: any) => w.slug === workflowSlug);
    if (workflow?.defaultModelId) {
        const model = (memoryDb.ai_models || []).find((m: any) => m.id === workflow.defaultModelId);
        const provider = (memoryDb.ai_providers || []).find((p: any) => p.id === workflow.defaultProviderId);
        return {
            providerId: workflow.defaultProviderId || 'prov-google',
            modelId: workflow.defaultModelId,
            modelSlug: model?.slug || 'gemini-2.5-flash',
            providerSlug: provider?.slug || 'google-ai',
            resolvedBy: 'workflow_default'
        };
    }

    // Last resort: Gemini Flash for text, Gemini Image for image types
    const isImageWorkflow = workflowSlug.includes('image') || workflowSlug.includes('cover') || workflowSlug.includes('character');
    const isAudioWorkflow = workflowSlug.includes('narration');
    return {
        providerId: 'prov-google',
        modelId: isAudioWorkflow ? 'model-gemini-tts' : isImageWorkflow ? 'model-gemini-image' : 'model-gemini-flash',
        modelSlug: isAudioWorkflow ? 'gemini-3.8-flash-lite-tts' : isImageWorkflow ? 'gemini-2.5-flash-image' : 'gemini-2.5-flash',
        providerSlug: 'google-ai',
        resolvedBy: 'hardcoded_fallback'
    };
}

// Helper: look up a user's plan tier from memoryDb or DB
async function getUserTier(email: string): Promise<string> {
    if (!email || email === 'unknown') return 'Free';
    try {
        const pool = getDbPool();
        if (pool) {
            const res = await pool.query('SELECT tier FROM users WHERE email = $1 LIMIT 1', [email]);
            return res.rows[0]?.tier || 'Free';
        }
        const user = memoryDb.users.find((u: any) => u.email === email);
        return user?.tier || 'Free';
    } catch {
        return 'Free';
    }
}

const isConnectionError = (err: any) => {
    if (!err) return false;
    const msg = String(err.message || '').toLowerCase();
    const code = String(err.code || '');
    return code.startsWith('08') || 
           code === 'ECONNREFUSED' || 
           code === 'ENOTFOUND' || 
           code === 'ETIMEDOUT' || 
           msg.includes('connection') || 
           msg.includes('timeout') || 
           msg.includes('socket');
};

async function configureApp(app: express.Express): Promise<express.Express> {
    const isCompiledFile = _dirname.includes('dist') || _filename.includes('dist') || _filename.endsWith('.cjs');
    const isCloudRun = !!process.env.K_SERVICE || !!process.env.K_REVISION || process.env.GOOGLE_CLOUD_PROJECT !== undefined;
    const hasCompiledAssets = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'));
    
    // Dev server should only run in production mode if explicitly set to 'production' or if there is no server.ts in workspace
    const isProductionMode = process.env.NODE_ENV === "production" || 
                             isCompiledFile || 
                             (isCloudRun && !fs.existsSync(path.join(process.cwd(), 'server.ts'))) ||
                             (!fs.existsSync(path.join(process.cwd(), 'server.ts')) && hasCompiledAssets);

    let port = process.env.PORT ? parseInt(process.env.PORT) : 3001;
    if (process.env.PORT) {
        try {
            const cleanedPortStr = process.env.PORT.toString().replace(/['"]/g, '').trim();
            const parsedPort = parseInt(cleanedPortStr, 10);
            if (!isNaN(parsedPort) && parsedPort > 0) {
                port = parsedPort;
            }
        } catch {}
    }

    // CORS Configuration for story.menu and decoupled clients
    // Signed-in requests are only answered for these addresses. The app's own pages need no permission.
    app.use(cors({
        origin: ALLOWED_ORIGINS,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }));

    app.use(express.json({
        limit: '50mb',
        verify: (req: any, _res, buf) => {
            if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/stripe')) {
                req.rawBody = buf;
            }
        }
    }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));
    
    // Task 1.7: Security headers on all responses
    app.use(securityHeaders);

    // Task 1.3: Rate limiting middleware — abuse protection
    app.use('/api/', generalLimiter);

    // Task 1.8: Structured request logging
    app.use(logger.requestMiddleware);

    
    /** The admin behind an admin-password session, or null. */
    const adminSession = async (authHeader: unknown): Promise<string | null> => {
        if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
        const token = authHeader.slice('Bearer '.length).trim();
        if (!token) return null;
        const pool = getDbPool();
        if (pool) {
            const { rows } = await pool.query('SELECT username FROM admin_sessions WHERE token = $1 AND expires_at > NOW()', [token]);
            return rows[0]?.username || null;
        }
        const session = memoryDb.admin_sessions?.find((s: any) => s.token === token);
        return session && new Date(session.expires_at) > new Date() ? session.username : null;
    };

    /**
     * Attach the verified caller identity to every API request and make sure
     * no handler can act on a client-supplied identity. Any `userEmail` sent in
     * the request body is replaced with the verified email (or removed).
     */
    const attachVerifiedIdentity = async (req: any, _res: any, next: any) => {
        req.verifiedEmail = '';
        try {
            const admin = await adminSession(req.headers.authorization);
            req.user = admin ? null : await getSessionUser(req);
            req.isPasswordAdmin = !!admin;
            req.verifiedEmail = admin || req.user?.email || '';
        } catch (e: any) {
            console.warn('[auth] identity resolution failed:', e.message);
            req.identityUnavailable = true;
        }
        if (req.body && typeof req.body === 'object' && 'userEmail' in req.body) {
            req.body.userEmail = req.verifiedEmail || undefined;
        }
        next();
    };

    app.use('/api/auth', (req, res, next) => (req.method === 'POST' ? authLimiter(req, res, next) : next()), createAuthProxy());

    // /api/v1 uses its own API-key Bearer scheme; webhooks are signature-verified.
    app.use('/api/', (req: any, res: any, next: any) => {
        if (req.path.startsWith('/v1/') || req.path.startsWith('/webhooks/')) return next();
        return attachVerifiedIdentity(req, res, next);
    });

    const refuse = (req: any, res: any) => req.identityUnavailable
        ? res.status(503).json({ error: 'Accounts are not answering right now. Try again in a minute.' })
        : res.status(401).json({ error: 'Authentication required' });

    const requireUser = (req: any, res: any, next: any) => (req.verifiedEmail ? next() : refuse(req, res));

    /** Like requireUser, for anything stored under an account: an admin-password session has none. */
    const requireAccount = (req: any, res: any, next: any) => (req.user ? next() : refuse(req, res));

    const requireAdmin = async (req: any, res: any, next: any) => {
        if (!req.verifiedEmail) return refuse(req, res);
        try {
            // An address nobody has confirmed could belong to someone else, so it never opens the admin screens
            if (req.isPasswordAdmin || (req.user.emailVerified && await isAdminUser(req.verifiedEmail))) {
                req.adminEmail = req.verifiedEmail;
                return next();
            }
            return res.status(403).json({ error: 'Forbidden: Admin access required' });
        } catch (err: any) {
            console.error(`[requireAdmin] Error: ${err.message}`);
            return res.status(500).json({ error: 'Internal Server Error during auth' });
        }
    };

    // --- CUSTOM ADMIN AUTH ---
    // Must stay above the /api/admin routers: they need a signed-in admin, which would block signing in.
    function hashPassword(password: string, salt: string) {
        return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    }

    app.post('/api/admin/login', authLimiter, async (req, res) => {
        const { username, password } = req.body;
        if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) return res.status(400).json({ error: 'Missing username or password' });
        if (isRetiredPassword(password)) return res.status(401).json({ error: 'Invalid credentials' });

        try {
            const configuredAdmin = matchesConfiguredAdmin(username, password);
            let userResult;
            if (configuredAdmin) {
                // Already verified against the hosting settings, so no stored account is needed
            } else if (isDatabaseConnected()) {
                const pool = getDbPool();
                if (pool) {
                    
                    const { rows } = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
                    userResult = rows[0];
                }
            } else {
                userResult = memoryDb.admin_users?.find((u:any) => u.username === username);
            }

            if (!configuredAdmin && (!userResult || hashPassword(password, userResult.salt) !== userResult.password_hash)) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }

            const token = crypto.randomBytes(32).toString('hex');
            const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

            if (isDatabaseConnected()) {
                const pool = getDbPool();
                if (pool) {
                    await pool.query('INSERT INTO admin_sessions (token, username, expires_at) VALUES ($1, $2, $3)', [token, username, expiresAt]);
                }
            } else {
                memoryDb.admin_sessions = memoryDb.admin_sessions || [];
                memoryDb.admin_sessions.push({ token, username, expires_at: expiresAt.toISOString() });
            }

            res.json({ token, username });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Server error' });
        }
    });

    // ─── Route modules (extracted from monolith) ─────────────────────────
    // Admin routers are protected by requireAdmin. All admin route groups have
    // been migrated to extracted routers and removed from this file.
    app.use('/api/v1', apiV1Router);
    app.use('/api/classroom', requireAccount, classroomRouter);
    app.use('/api/stories', createStoriesRouter({ getPool: () => getDbPool(), requireUser }));
    app.use('/api/admin', requireAdmin, adminRoutesRouter);
    app.use('/api/admin', requireAdmin, adminAiRouter);
    app.use('/api/admin', requireAdmin, adminUsersRouter);
    app.use('/api/admin', requireAdmin, adminContentRouter);
    app.use('/api/admin', requireAdmin, adminCreativeRouter);
    app.use('/api/admin', requireAdmin, adminModerationRouter);
    app.use('/api/admin', requireAdmin, adminSystemRouter);
    app.use('/api/admin', requireAdmin, adminAnalyticsRouter);
    app.use('/api/admin', requireAdmin, adminCharactersRouter);

    // Bridge: pass memoryDb to extracted routers
    try {
        const [
            { setMemoryDb: setAdminDb },
            { setMemoryDb: setAiDb, setRouteResolver },
            { setMemoryDb: setUsersDb },
            { setMemoryDb: setContentDb },
            { setMemoryDb: setCreativeDb },
            { setMemoryDb: setModerationDb },
            { setMemoryDb: setSystemDb },
            { setMemoryDb: setAnalyticsDb },
            { setMemoryDb: setCharactersDb },
            { setMemoryDb: setAdminHelpersDb }
        ] = await Promise.all([
            import('./routes/admin'),
            import('./routes/admin-ai'),
            import('./routes/admin-users'),
            import('./routes/admin-content'),
            import('./routes/admin-creative'),
            import('./routes/admin-moderation'),
            import('./routes/admin-system'),
            import('./routes/admin-analytics'),
            import('./routes/admin-characters'),
            import('./admin-helpers')
        ]);

        setAdminDb(memoryDb); setAiDb(memoryDb); setUsersDb(memoryDb); setContentDb(memoryDb);
        setCreativeDb(memoryDb); setModerationDb(memoryDb); setSystemDb(memoryDb); setAnalyticsDb(memoryDb); setCharactersDb(memoryDb);
        setAdminHelpersDb(memoryDb);

        // Bind AI resolver from helper module to admin-ai router so legacy routes stay consistent
        setRouteResolver((workflowSlug: string, userTier?: string, env?: string) => resolveAIRoute(workflowSlug, userTier, env));
    } catch (e: any) { console.warn('Route module bridge skipped:', e.message); }

    // Task 2.8: HSTS + HTTPS enforcement
    app.use((req: any, res: any, next: any) => {
        if (process.env.NODE_ENV === 'production' && !req.secure && req.headers['x-forwarded-proto'] !== 'https') {
            return res.redirect(301, `https://${req.headers.host}${req.url}`);
        }
        if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
            res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
        }
        next();
    });

    // ─── SEO: robots.txt & multilingual sitemap ──────────────────────────────
    app.get('/robots.txt', (_req, res) => {
        res.type('text/plain').send(
`User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Sitemap: https://storymenu.app/sitemap.xml`
        );
    });

    app.get('/sitemap.xml', (_req, res) => {
        res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://storymenu.app/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>1.0</priority>
  </url>
  <url>
    <loc>https://storymenu.app/es/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
  <url>
    <loc>https://storymenu.app/ja/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
  <url>
    <loc>https://storymenu.app/pt/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
  <url>
    <loc>https://storymenu.app/fr/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
  <url>
    <loc>https://storymenu.app/de/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
  <url>
    <loc>https://storymenu.app/ko/</loc>
    <xhtml:link rel="alternate" hreflang="en"        href="https://storymenu.app/"/>
    <xhtml:link rel="alternate" hreflang="es"        href="https://storymenu.app/es/"/>
    <xhtml:link rel="alternate" hreflang="ja"        href="https://storymenu.app/ja/"/>
    <xhtml:link rel="alternate" hreflang="pt-BR"     href="https://storymenu.app/pt/"/>
    <xhtml:link rel="alternate" hreflang="fr"        href="https://storymenu.app/fr/"/>
    <xhtml:link rel="alternate" hreflang="de"        href="https://storymenu.app/de/"/>
    <xhtml:link rel="alternate" hreflang="ko"        href="https://storymenu.app/ko/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://storymenu.app/"/>
    <changefreq>weekly</changefreq><priority>0.9</priority>
  </url>
</urlset>`);
    });
    // ─────────────────────────────────────────────────────────────────────────

    // Prepare the tables in the background so the server can start answering straight away
    console.info(`[db] ${databaseUrl() ? `Using ${maskConnectionUri(databaseUrl())}` : 'No database is configured; nothing will be saved.'}`);
    initializeDatabaseSchema().catch((e) => console.warn("Could not prepare the database tables:", e.message));

    /**
     * SECURELY MASK DATABASE URI PASSWORDS FOR DIAGNOSIS
     */
    function maskConnectionUri(urlStr: string | undefined): string {
        if (!urlStr) return '';
        try {
            const doubleSlashIdx = urlStr.indexOf('://');
            if (doubleSlashIdx === -1) return 'invalid-url';
            
            const protocol = urlStr.substring(0, doubleSlashIdx);
            const rest = urlStr.substring(doubleSlashIdx + 3);
            
            const firstSlashInRest = rest.indexOf('/');
            const authority = firstSlashInRest === -1 ? rest : rest.substring(0, firstSlashInRest);
            const dbName = firstSlashInRest === -1 ? '' : rest.substring(firstSlashInRest + 1);
            
            const lastAtIdx = authority.lastIndexOf('@');
            if (lastAtIdx === -1) {
                return `${protocol}://${authority}/${dbName}`; // no credentials
            }
            
            const credentials = authority.substring(0, lastAtIdx);
            const hostPort = authority.substring(lastAtIdx + 1);
            
            const colonInCreds = credentials.indexOf(':');
            let user = credentials;
            if (colonInCreds !== -1) {
                user = credentials.substring(0, colonInCreds);
            }
            
            return `${protocol}://${user}:******@${hostPort}/${dbName}`;
        } catch (e) {
            return 'invalid-url';
        }
    }

    /** Whether the database answers and its tables are ready. */
    app.get('/api/db-status', async (_req, res) => {
        const pool = getDbPool();
        if (!pool) return res.json({ connected: false, status: 'not_configured' });
        try {
            await initializeDatabaseSchema();
            await pool.query('SELECT 1');
            return res.json({ connected: true, status: 'ok' });
        } catch (error: any) {
            console.error('[db] Status check failed:', error.message);
            return res.json({ connected: false, status: 'offline' });
        }
    });

    /** Opens fresh database connections and checks the tables again. */
    app.post('/api/db-reconnect', requireAdmin, async (_req, res): Promise<any> => {
        try {
            await resetConnectionState();
            await initializeDatabaseSchema();
            const connected = isDatabaseConnected();
            return res.json({ success: connected, status: connected ? 'ok' : 'offline', message: connected ? 'The database is connected and its tables are ready.' : 'No database address is set for this server.' });
        } catch (err: any) {
            return res.status(500).json({ success: false, error: err.message || 'The database did not answer.' });
        }
    });

    /**
     * CLOUD RUN ENVIRONMENT CONFIGURATION DETECTION
     */
    app.get('/api/cloudrun-config', (req, res) => {
        // Core Cloud Run environment vars: K_SERVICE, K_REVISION, K_CONFIGURATION
        const service = process.env.K_SERVICE || '';
        const revision = process.env.K_REVISION || '';
        const configuration = process.env.K_CONFIGURATION || '';
        const hasKEnv = !!(service || revision || configuration);
        
        // Inside our hosting runtime, check if we're inside a container (Cloud Run infrastructure)
        const isCloudRun = hasKEnv || process.env.GOOGLE_CLOUD_PROJECT !== undefined || (process.cwd && process.cwd().includes('/applet') || process.cwd().includes('/workspace'));

        res.json({
            isCloudRun,
            service: service || 'infinite-heroes-remix-app',
            revision: revision || 'remix-v1-prod',
            configuration: configuration || 'infinite-heroes-config',
            project: process.env.GOOGLE_CLOUD_PROJECT || 'ai-studio-multiverse-sandbox',
            port: port.toString(),
            region: process.env.CLOUD_RUN_REGION || 'us-east1'
        });
    });

    /**
     * AI ROUTES
     * Every feature goes through the ./ai connection layer. The /api/gemini addresses are older names for the same routes.
     */

    // Costs are stored per 1,000 tokens for writing, and per piece for pictures and speech
    const logAiUsage = async (email: string, operation: string, modelId: string, { tokensIn, tokensOut }: Usage) => {
        try {
            const model = AI_MODELS[modelId as keyof typeof AI_MODELS];
            const costUsd = model && model.type !== 'text' ? model.costUsd : ((tokensIn + tokensOut) / 1000) * (model?.costUsd || 0.00015);
            const pool = getDbPool();
            if (pool) {
                await pool.query(
                    'INSERT INTO ai_usage_logs (user_email, operation, model, tokens_in, tokens_out, cost_usd) VALUES ($1, $2, $3, $4, $5, $6)',
                    [email, operation, modelId, tokensIn, tokensOut, costUsd]
                );
            }
        } catch (e) {
            console.error("Failed to log AI usage to database:", e);
        }
    };

    /** The routing rules only hold Google model names that still work, so other services keep their own defaults. */
    const aiContext = (req: any, workflow?: string, tier?: string): CallContext => {
        const route = workflow ? resolveAIRoute(workflow, tier, process.env.NODE_ENV) : null;
        return {
            googleKey: (req.headers['x-gemini-key'] as string) || undefined,
            region: req.headers['x-region'] as string,
            googleModel: route?.providerSlug === 'google-ai' ? route.modelSlug : undefined,
        };
    };

    /** Picks the service first, so nobody is charged tokens for something that is not set up. */
    const chargeFor = async (req: any, capability: Capability, choice: Choice, ctx: CallContext, size: number, email = req.verifiedEmail): Promise<AiProvider> => {
        const service = chooseProvider(capability, choice, ctx);
        if (!(await consumeTokens(email, calculateTokenCost(service.model(capability, ctx) as any, size)))) throw new InsufficientTokens();
        return service;
    };

    const logged = <T extends { model: string; usage: Usage }>(req: any, result: T): T => {
        logAiUsage(req.verifiedEmail || 'unknown', req.path, result.model, result.usage);
        return result;
    };

    const aiHandler = (name: string, run: (req: any, res: any) => Promise<any>) => async (req: any, res: any): Promise<any> => {
        try {
            return await run(req, res);
        } catch (e: any) {
            if (e instanceof InsufficientTokens) return res.status(402).json({ error: 'Insufficient tokens' });
            if (e instanceof AiError) {
                console.warn(`[ai] ${name}: ${e.code}: ${e.message}`);
                return res.status(e.status).json({ error: e.message, code: e.code });
            }
            console.error(`[ai] ${name} failed:`, e);
            return res.status(500).json({ error: `${name} failed. Please try again.`, code: 'failed' });
        }
    };

    /** Both the current address and the older one */
    const aiPaths = (name: string) => [`/api/ai/${name}`, `/api/gemini/${name}`];

    // Kids mode pastes the child's photo into the hero's written description. It must never travel as text.
    app.use(['/api/ai', '/api/gemini'], (req: any, _res: any, next: any) => {
        const body = req.body;
        if (body && typeof body === 'object') {
            for (const field of ['heroVisuals', 'friendVisuals', 'villainVisuals']) {
                const { text, photo } = takePhotoOutOfText(body[field]);
                if (!photo) continue;
                body[field] = text;
                if (field === 'heroVisuals') req.kidPhoto = photo;
            }
            for (const member of Object.values(body.cast && !Array.isArray(body.cast) ? body.cast : {}) as any[]) {
                if (member?.look) member.look = takePhotoOutOfText(member.look).text;
            }
        }
        next();
    });

    app.get('/api/ai/providers', (req: any, res: any) => res.json(listProviders(aiContext(req))));

    app.post('/api/ai/read-photos', requireUser, aiGenerationLimiter, aiHandler('Reading the photos', async (req, res) => {
        const { request, containsMinors, count } = photoRequest(req.body);
        const [choice, ctx] = [{ provider: req.body.provider, containsMinors }, aiContext(req)];
        await chargeFor(req, 'text', choice, ctx, 1000 * count);
        const { value, provider, model } = logged(req, await writeJson(request, choice, ctx));
        return res.json({ ...tidyPhotoReading(value, count), provider, model });
    }));

    app.post('/api/ai/suggest-cast', requireUser, aiGenerationLimiter, aiHandler('Suggesting the cast', async (req, res) => {
        const request = suggestionRequest(req.body);
        const [choice, ctx] = [{ provider: req.body.provider }, aiContext(req)];
        await chargeFor(req, 'text', choice, ctx, 2000);
        const { value, provider, model } = logged(req, await writeJson(request, choice, ctx));
        return res.json({ ...tidySuggestion(value, Array.isArray(req.body.cast) && req.body.cast.length > 0), provider, model });
    }));

    app.post('/api/ai/storyboard', requireUser, aiGenerationLimiter, aiHandler('Planning the storyboard', async (req, res) => {
        const plan = storyboardRequest(req.body);
        const [choice, ctx] = [{ provider: req.body.provider }, aiContext(req)];
        await chargeFor(req, 'text', choice, ctx, 5000);
        const { value, provider, model } = logged(req, await writeJson(plan.request, choice, ctx));
        return res.json({ ...tidyStoryboard(value, plan), provider, model });
    }));

    // Part of drawing a panel, so it costs the person nothing extra
    app.post('/api/ai/find-heads', requireUser, pictureCheckLimiter, aiHandler('Placing the words', async (req, res) => {
        const { request, containsMinors, cast } = headsRequest(req.body);
        const { value } = logged(req, await writeJson(request, { provider: req.body.provider, containsMinors }, aiContext(req)));
        return res.json({ heads: tidyHeads(value, cast) });
    }));

    app.post(aiPaths('speech'), aiGenerationLimiter, aiHandler('Speech generation', async (req, res) => {
        const { text, voiceName, provider } = req.body;
        if (!text) return res.status(400).json({ error: 'Text prompt is required.' });
        const ctx = aiContext(req, 'narration', await getUserTier(req.verifiedEmail));
        await chargeFor(req, 'speech', { provider }, ctx, 1);
        const { pcm } = logged(req, await speakText({ text, voice: voiceName }, { provider }, ctx));
        return res.json({ base64Audio: pcm });
    }));

// Helper function for Leonardo Image Upload
const uploadToLeonardo = async (base64Str: string, apiKey: string) => {
    const initRes = await fetch("https://cloud.leonardo.ai/api/rest/v1/init-image", {
        method: "POST",
        headers: { "Authorization": `Bearer ${apiKey.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ extension: "jpg" })
    });
    if (!initRes.ok) throw new Error(`Init image failed: ${await initRes.text()}`);
    const initData: any = await initRes.json();
    const uploadDetails = initData.uploadInitImage;
    
    const buffer = Buffer.from(base64Str, 'base64');
    let uploadRes;
    if (uploadDetails.fields) {
        const formData = new FormData();
        const fieldsObj = JSON.parse(uploadDetails.fields);
        for (const [key, value] of Object.entries(fieldsObj)) formData.append(key, value as string);
        formData.append('file', new Blob([buffer], { type: 'image/jpeg' }), "image.jpg");
        uploadRes = await fetch(uploadDetails.url, { method: "POST", body: formData });
    } else {
        uploadRes = await fetch(uploadDetails.url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: buffer });
    }
    if (!uploadRes.ok) throw new Error(`Upload to S3 failed: ${await uploadRes.text()}`);
    return uploadDetails.id;
};


    app.post('/api/leonardo/persona', async (req, res): Promise<any> => {
        const { desc, artStyle, userEmail, referenceImage, gender, age, ethnicity, isRandom } = req.body;
        
        // Only consume tokens if a userEmail is provided (bypassed for landing page free preview)
        if (userEmail) {
            if (!(await consumeTokens(userEmail, calculateTokenCost('gemini-3.5-flash', 1000)))) return res.status(402).json({ error: 'Insufficient tokens' });
        }
        
        const characterDesc = desc || `A detailed character portrait`;
        const demogEthnicity = ethnicity && ethnicity !== 'Not Set' ? `${ethnicity} ` : '';
        const demogGender = gender && gender !== 'Neutral' ? gender : 'person';
        const demogAge = age || 'Young Adult';
        
        const apiKey = process.env.LEONARDO_API_KEY;
        if (!apiKey) {
            console.warn("LEONARDO_API_KEY is not defined. Falling back to mocked image.");
            return res.json({ 
                imageUrl: "https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=500&q=80",
                desc
            });
        }
        
        try {
            let initImageId = null;
            if (referenceImage && !isRandom) {
                console.log("Uploading avatar reference to Leonardo...");
                initImageId = await uploadToLeonardo(referenceImage, apiKey);
                console.log(`Upload successful. ID: ${initImageId}`);
            }

            const modelMapping: Record<string, string> = {
                "3D Render": "debdf72a-91a4-467b-bf61-cc02bdeb69c6",
                "Acrylic": "3cbb655a-7ca4-463f-b697-8a03ad67327c",
                "Anime General": "b2a54a51-230b-4d4f-ad4e-8409bf58645f",
                "Creative": "6fedbf1f-4a17-45ec-84fb-92fe524a29ef",
                "Dynamic": "111dc692-d470-4eec-b791-3475abac4c46",
                "Fashion": "594c4a08-a522-4e0e-b7ff-e4dac4b6b622",
                "Game Concept": "09d2b5b5-d7c5-4c02-905d-9f84051640f4",
                "Graphic Design 3D": "7d7c2bc5-4b12-4ac3-81a9-630057e9e89f",
                "Illustration": "645e4195-f63d-4715-a3f2-3fb1e6eb8c70",
                "None": "556c1ee5-ec38-42e8-955a-1e82dad0ffa1",
                "Portrait": "8e2bc543-6ee2-45f9-bcd9-594b6ce84dcd",
                "Portrait Cinematic": "4edb03c9-8a26-4041-9d01-f85b5d4abd71",
                "Ray Traced": "b504f83c-3326-4947-82e1-7fe9e839ec0f",
                "Stock Photo": "5bdc3f2a-1be6-4d1c-8e77-992a30824a2c",
                "Watercolor": "1db308ce-c7ad-4d10-96fd-592fa6b75cc4"
            };

            // The UUIDs provided are internal Leonardo Preset Style IDs. The public REST API 
            // requires these to be passed as ENUM strings in the `presetStyle` parameter 
            // alongside the `alchemy: true` flag, rather than as models or elements.
            const styleToPresetEnum: Record<string, string> = {
                // Legacy / Landing Page ones
                "3D Render": "RENDER_3D",
                "Anime General": "ANIME",
                "Creative": "CREATIVE",
                "Dynamic": "DYNAMIC",
                "Illustration": "ILLUSTRATION",
                "Ray Traced": "RAYTRACED",
                "None": "NONE",
                "Acrylic": "CREATIVE", 
                "Fashion": "PHOTOGRAPHY",
                "Game Concept": "CREATIVE",
                "Graphic Design 3D": "RENDER_3D",
                "Portrait": "PHOTOGRAPHY",
                "Portrait Cinematic": "PHOTOGRAPHY",
                "Stock Photo": "PHOTOGRAPHY",
                "Watercolor": "SKETCH_COLOR",
                
                // Authorized ART_STYLES from types.ts
                "Photorealistic Cartoon Style": "RENDER_3D",
                "Cinema 3D Rendering": "RENDER_3D",
                "8 Panel Comic": "ILLUSTRATION",
                "Roblox Players Comic Gen": "RENDER_3D",
                "Minecraft Players Comic Gen": "RENDER_3D",
                "Roblox Player Generator": "RENDER_3D",
                "Vibrant Comic Book": "ILLUSTRATION",
                "Studio Ghibli AI": "ANIME",
                "Watercolor Comic Strip": "SKETCH_COLOR",
                "Paper Cut Style": "CREATIVE",
                "Retro Sci-Fi": "ILLUSTRATION",
                "Minimalist Comic Art": "ILLUSTRATION"
            };

            const payload: any = {
                prompt: `Masterpiece portrait of a ${demogAge} ${demogEthnicity}${demogGender}, ${artStyle === 'None' ? 'beautiful' : artStyle} style. Highly detailed, perfect lighting, stylized character art. ${characterDesc}`.substring(0, 1450),
                modelId: "1e60896f-3c26-4296-8ecc-53e2afecc132", // Leonardo Diffusion XL base
                width: 768,
                height: 1024,
                num_images: 1,
                alchemy: true,
                presetStyle: styleToPresetEnum[artStyle] || "DYNAMIC"
            };

            if (initImageId) {
                payload.controlnets = [
                    {
                        initImageId: initImageId,
                        initImageType: "UPLOADED",
                        preprocessorId: 133, // 133 is Character Reference. 67 is Style Reference.
                        strengthType: "High"
                    }
                ];
            }

            console.log("Sending generation request to Leonardo API...");
            const response = await fetch("https://cloud.leonardo.ai/api/rest/v1/generations", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${apiKey.trim()}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Leonardo API returned code: ${response.status}. Details: ${errText}`);
            }

            const data: any = await response.json();
            const generationId = data.sdGenerationJob?.generationId;
            if (!generationId) {
                throw new Error("Leonardo API did not return a generationId.");
            }

            console.log(`Leonardo generation started. Job ID: ${generationId}. Waiting for completion...`);
            
            // Poll for completion
            let imageUrl = null;
            for (let i = 0; i < 30; i++) {
                await new Promise(r => setTimeout(r, 4000)); // wait 4 seconds
                const pollRes = await fetch(`https://cloud.leonardo.ai/api/rest/v1/generations/${generationId}`, {
                    headers: { "Authorization": `Bearer ${apiKey.trim()}` }
                });
                if (pollRes.ok) {
                    const pollData: any = await pollRes.json();
                    const status = pollData.generations_by_pk?.status;
                    if (status === 'COMPLETE') {
                        imageUrl = pollData.generations_by_pk?.generated_images?.[0]?.url;
                        console.log("Leonardo image generation complete!");
                                break;
                    } else if (status === 'FAILED') {
                        throw new Error("Leonardo API generation job failed.");
                    }
                }
            }

            if (imageUrl) {
                return res.json({ imageUrl, desc: characterDesc });
            } else {
                throw new Error("Polling timed out or image URL not found.");
            }

        } catch (e: any) {
            console.error("Leonardo persona api failed:", e.message);
            return res.status(500).json({ error: e.message || "Persona generation failed" });
        }
    });

    app.post(aiPaths('persona'), aiGenerationLimiter, aiHandler('Persona generation', async (req, res) => {
        const { desc, selectedGenre, artStyle, provider } = req.body;
        if (!desc) return res.status(400).json({ error: 'Description is required' });
        const style = artStyle || (selectedGenre === 'Custom' ? "Modern American comic book art" : `${selectedGenre} comic`);
        const ctx = aiContext(req, 'character-sheet', await getUserTier(req.verifiedEmail));
        await chargeFor(req, 'image', { provider }, ctx, 1);
        const { picture } = logged(req, await drawPicture({
            prompt: `STYLE: Masterpiece ${style} character sheet, detailed ink, neutral background. FULL BODY. Character: ${desc}`,
            aspectRatio: '1:1',
        }, { provider }, ctx));
        return res.json({ base64: picture.data, desc });
    }));

    app.post(aiPaths('suggest'), aiGenerationLimiter, aiHandler('Suggestion generation', async (req, res) => {
        const { fieldName, currentValue, genre, roleType, characterName, concept, provider } = req.body;
        if (!fieldName) return res.status(400).json({ error: 'fieldName is required' });
        const userTier = await getUserTier(req.verifiedEmail);
        const ctx = aiContext(req, fieldName === 'storyBlueprint' ? 'outline' : 'beat', userTier);
        await chargeFor(req, 'text', { provider }, ctx, 500);
        const suggest = async (prompt: string) => logged(req, await writeText({ prompt }, { provider }, ctx)).text;

            if (fieldName === 'storyBlueprint') {
                const { storyTone, customPremise } = req.body;
                const prompt = `You are an expert comic book director, master novelist, and creative consulting editor.
We are developing a narrative comic/novel that progresses through EXACTLY 10 pages/beats, and we need a detailed, cohesive "Story Blueprint".
A Story Blueprint consists of an array of exactly 10 chapter-level beats (pages), each having:
- "chapterNum": (from 1 to 10)
- "title": A short, intriguing visual title or scene title (max 5 words).
- "goal": A clear, dramatic target narrative event or objective for that page/beat (max 30 words), specifying how the plot or character relationships develop.

Saga Context:
- GENRE: ${genre || 'Adventure'}
- CUSTOM PREMISE / CORE DRIVER: ${customPremise || '(None)'}
- TONE: ${storyTone || 'Exciting'}

Please draft a cohesive, highly engaging plot arc of 10 pages. Ensure that:
- Chapter 1: Inciting incident that introduces the protagonists and establishes the conflict.
- Chapter 3: Setting up the dramatic decision.
- Chapter 4-8: Escalating complications, rising actions, rising tension, secrets revealed, and stakes raised.
- Chapter 9: The ultimate climax and focal confrontation.
- Chapter 10: The resolution, cliffhanger, or final choice result.

Provide a JSON array containing the 10 finalized chapter-level goals, adhering EXACTLY to this JSON structure:
[
  {
    "chapterNum": 1,
    "title": "A short creative title",
    "goal": "Introduce the protagonist and first confrontation with the main conflict."
  }
]

Ensure the output is valid, solid JSON, and contains ONLY the JSON block, no markdown formatting blocks like \`\`\`json or trailing characters.`;

                const responseText = await suggest(prompt);
                try {
                    const parsed = parseJson(responseText);
                    return res.json({ blueprint: parsed });
                } catch (jsonErr) {
                    console.warn("JSON parse failed for storyBlueprint suggest, returning manual fallback:", responseText);
                    const fallback = Array.from({ length: 10 }, (_, i) => ({
                        chapterNum: i + 1,
                        title: `Beat ${i + 1}`,
                        goal: `Continue the ${genre || 'Custom'} story with escalating drama and character development.`
                    }));
                    return res.json({ blueprint: fallback });
                }
            }

            if (fieldName === 'personaBrainstorm') {
                const prompt = `You are an expert game designer, character designer, and comic book developer.
We need a deep, rich, and highly compelling character concept sheet for a ${roleType || 'Hero'} in a ${genre || 'adventure'} story.
User provided name/clue: "${characterName || ''}"
User provided bio/concept hint: "${concept || ''}"

Provide a JSON object containing the finalized suggestions for this character's persona development, adhering EXACTLY to this JSON structure:
{
  "name": "The finalized name of the character",
  "description": "A compelling 2-3 sentence character bio/description emphasizing personality, core motivations, and role in the narrative.",
  "visuals": "A high-fidelity prompt description of their hair, clothing, physical aesthetics, and distinct items (e.g., 'slick silver-blue hair, a rugged brass-plated duster coat, tactical cargo pants and metallic boots'). Max 25 words.",
  "powers": "A brief description of their core powers, source of energy, or special talents (e.g., 'cellular gravity synthesis, absorbing electromagnetic spectrum energy')",
  "identitySchema": {
    "persistence_layer": {
      "biometric_backbone": "A descriptive phase detailing their core unchanging physical attributes: face shape, details, hair color/style, specific eye shape and color, and age.",
      "structural_constants": "A description of unchanging structural identifiers (e.g., specific distinct scar, face painting patterns, mechanical gears, unique constant jewelry).",
      "chromatic_anchor": "Color ambiance guidelines, shadow contrast characteristics, and highlighting aesthetic for rendering (e.g. cold neon backlight reflections, heavy ink shadows)."
    },
    "adaptive_layer": {
      "sartorial_style": "The general fashion genre or design style (e.g. vintage gothic tactical steampunk, sleek high-society cybernetic cloak).",
      "active_wardrobe": "A high-fidelity detailing of the primary apparel, armor, or vestments worn by this character in the current saga."
    },
    "rendering_directives": {
      "art_style_lock": "A solid, specific stylistic lock statement to align visual styles (e.g., Deep Inkwash Gothic Novel, Neon Noir Comic Art).",
      "continuity_weight": "HIGH"
    }
  }
}

Ensure the output is valid, solid JSON, and contains ONLY the JSON block, no markdown formatting blocks like \`\`\`json or trailing characters.`;

                const responseText = await suggest(prompt);
                try {
                    const parsed = parseJson(responseText);
                    return res.json(parsed);
                } catch (jsonErr) {
                    console.warn("JSON parse failed, returning raw backup text:", responseText);
                    return res.json({
                        name: characterName || "Alpha Champion",
                        description: concept || "A mysterious force of the multiverse.",
                        visuals: "Distinct apparel aligned with the chosen story path.",
                        powers: "Latent reality bending properties."
                    });
                }
            }

            let promptField = `You are a professional comic book writer and creative consultant.
Optimize and improve the text for the field: "${fieldName}" to make it extremely creative, high-fidelity, and fitting for a ${genre || 'Comic Book'} story.

Current Value: "${currentValue || '(none - generate from scratch)'}"

Provide a single, polished, exceptionally creative, and ready-to-use recommendation.
Rules:
1. Return ONLY the finalized suggested text itself. Do not provide any commentary, quotes, explanations, or introductory text.
2. Ensure the tone matches the ${genre || 'Comic book'} genre.
3. For hair/clothing visual designs, use descriptive visual language suitable for an image generator.
4. For plot/story directives, offer a compelling narrative direction.
5. Max 35 words. Keep it concise, focused, and punchy.`;

            return res.json({ suggestion: await suggest(promptField) });
    }));

    app.post(aiPaths('enhance-kid-story'), aiGenerationLimiter, aiHandler('Story enhancement', async (req, res) => {
        const { rawText, provider } = req.body;
        if (!rawText) return res.status(400).json({ error: "Missing rawText" });
        const ctx = aiContext(req, 'beat', await getUserTier(req.verifiedEmail));
        await chargeFor(req, 'text', { provider }, ctx, 500);

            const promptField = `
You are a creative writing coach for children. The user has dictated a story idea using speech-to-text, which might contain grammatical errors, run-on sentences, or disjointed thoughts.

Raw Dictation: "${rawText}"

Your task:
1. Fix grammar and clarify the narrative.
2. Enhance the story to be imaginative and cohesive, but keep it in the voice of a young author.
3. Incentivize the kid by making the story sound epic and structured, showing them how their raw thoughts can turn into a real story!
4. Return ONLY the final enhanced story paragraph, no introductory text, no quotes. Make it a few sentences long (max 50 words).
`;

            const { text } = logged(req, await writeText({ prompt: promptField }, { provider }, ctx));
            return res.json({ enhancedStory: text });
    }));
 
    interface CharacterIdentitySchema {
      actor_id: string;
      archetype_role: 'Hero' | 'Co-Star' | 'Nemesis';
      persistence_layer: {
        biometric_backbone: string;
        structural_constants: string;
        chromatic_anchor: string;
      };
      adaptive_layer: {
        sartorial_style: string;
        active_wardrobe: string;
      };
      rendering_directives: {
        art_style_lock: string;
        continuity_weight: 'LOW' | 'MEDIUM' | 'HIGH';
      };
    }

    function compileSystemPrompt(character: CharacterIdentitySchema, environmentContext: string): string {
      const { persistence_layer, adaptive_layer, rendering_directives } = character;
      
      // Enforce rigid emphasis syntax on biometrics to maintain likeness cohesion
      const weight = rendering_directives.continuity_weight === 'HIGH' ? '1.4' : '1.1';

      return `
    [SYSTEM DIRECTIVE: CORE CHARACTER COHESION CRITICAL]
    You must enforce absolute visual continuity for the character ID: ${character.actor_id}.
    
    1. IMMUTABLE BIOMETRICS:
       - Core Likeness: (${persistence_layer.biometric_backbone}:${weight})
       - Structural Visual Anchors: (${persistence_layer.structural_constants}:${weight})
       - Core Highlights: ${persistence_layer.chromatic_anchor}
    
    2. ADAPTIVE CONTEXT:
       - Base Fashion Style: ${adaptive_layer.sartorial_style}
       - Current Frame Wardrobe: ${adaptive_layer.active_wardrobe}
    
    3. RENDERING ENGINE PARAMS:
       - Esthetic Style: ${rendering_directives.art_style_lock}
       - Environment Synapse Integration: ${environmentContext}
       
    EXECUTION RULE: Do not allow background color bleeds to alter core physical anchors. Face, hair texture, and physical markers must remain identical from frame to frame.
      `.trim();
    }

    app.post(aiPaths('beat'), aiGenerationLimiter, aiHandler('Beat generation', async (req, res) => {
        const ctx = aiContext(req, 'beat', await getUserTier(req.verifiedEmail));
        const choice: Choice = { provider: req.body.provider };
        await chargeFor(req, 'text', choice, ctx, 2000);
        const {
            history = [],
            pageNum,
            isDecisionPage,
            selectedGenre,
            artStyle,
            selectedLanguage,
            storyTone,
            customPremise,
            creativeDirectives,
            richMode,
            heroVisuals,
            friendVisuals,
            villainVisuals,
            villainDna = "",
            nemesisDNA,
            soundPrompt = "",
            friendInstruction,
            villainInstruction,
            langName,
            storyBlueprint,
            cast = {}
        } = req.body;

        const isFinalPage = pageNum === 10; // MAX_STORY_PAGES = 10

        const historyText = history.map((p: any) => 
          `[Page ${p.pageIndex}] [Focus: ${p.narrative?.focus_char}] (Caption: "${p.narrative?.caption || ''}") (Dialogue: "${p.narrative?.dialogue || ''}") (Scene: ${p.narrative?.scene}) ${p.resolvedChoice ? `-> USER CHOICE: "${p.resolvedChoice}"` : ''}`
         ).join('\n');

        // Determine Core Story Driver (Genre vs Custom Premise)
        let coreDriver = `GENRE: ${selectedGenre}. VISUAL STYLE: ${artStyle || 'Default'}. TONE: ${storyTone}.`;
        if (selectedGenre === 'Custom') {
            coreDriver = `STORY PREMISE: ${customPremise || "A totally unique, unpredictable adventure"}. (Follow this premise strictly over standard genre tropes).`;
        } else if (customPremise?.trim()) {
            coreDriver += ` STORY PREMISE: ${customPremise.trim()}.`;
        }
        if (soundPrompt && soundPrompt.trim()) {
            coreDriver += ` SONIC TONE / AUDITORY WORLD: ${soundPrompt.trim()}.`;
        }
        
        const guardrails = `
        NEGATIVE CONSTRAINTS:
        1. UNLESS GENRE IS "Dark Sci-Fi" OR "Superhero Action" OR "Custom": DO NOT use technical jargon like "Quantum", "Timeline", "Portal", "Multiverse", or "Singularity".
        2. IF GENRE IS "Teen Drama" OR "Lighthearted Comedy": The "stakes" must be SOCIAL, EMOTIONAL, or PERSONAL (e.g., a rumor, a competition, a broken promise, being late, embarrassing oneself). Do NOT make it life-or-death. Keep it grounded.
        3. Avoid "The artifact" or "The device" unless established earlier.
        `;

        const safeLangName = langName || 'English';
        let instruction = `Continue the story. ALL OUTPUT TEXT (Captions, Dialogue, Choices) MUST BE IN ${safeLangName.toUpperCase()}. ${coreDriver} ${guardrails}`;
        
        // INJECT AI SETTINGS PROMPTS
        if (process.env.AI_SYSTEM_PROMPT_COMIC) {
            instruction = `${process.env.AI_SYSTEM_PROMPT_COMIC}\n\n` + instruction;
        }
        if (process.env.MODERATION_RULES) {
            instruction += `\n\nGLOBAL MODERATION RULES: ${process.env.MODERATION_RULES}`;
        }

        if (richMode) {
            instruction += " RICH/NOVEL MODE ENABLED. Prioritize deeper character thoughts, descriptive captions, and meaningful dialogue exchanges over short punchlines.";
        }

        if (creativeDirectives?.trim()) {
            instruction += `\nADDITIONAL MULTIVERSE DIRECTIONS/CONTEXT (USER PROVIDED): ${creativeDirectives}. Weve this specific guidance and context smoothly into this page's plot events and dialogue!`;
        }

        const parsedBlueprint = Array.isArray(storyBlueprint) ? storyBlueprint : [];
        const activeBlueprintNode = parsedBlueprint.find((b: any) => b.chapterNum === pageNum);
        if (activeBlueprintNode && activeBlueprintNode.goal?.trim()) {
            instruction += `\n🎯 CHAPTER ${pageNum} DIRECT GOAL & NARRATIVE GUIDELINE: "${activeBlueprintNode.title ? activeBlueprintNode.title + ' - ' : ''}${activeBlueprintNode.goal}". You MUST focus this page's script, events, dialogue, and caption to fulfill this specific goal seamlessly!`;
        }

        if (isFinalPage) {
            instruction += " FINAL PAGE. RESOLVE THE STORY: settle the main problem, show how the characters have changed, and give a clear ending. Do not end on a cliffhanger unless the goal for this page asks for one.";
            const readerChoice = history.find((p: any) => p.resolvedChoice);
            if (readerChoice) {
                instruction += ` Show how the reader's choice on page ${readerChoice.pageIndex}, "${readerChoice.resolvedChoice}", led to this ending.`;
            }
        } else if (isDecisionPage) {
            instruction += " End with a PSYCHOLOGICAL choice about VALUES, RELATIONSHIPS, or RISK. (e.g., Truth vs. Safety, Forgive vs. Avenge). The options must NOT be simple physical actions like 'Go Left'.";
        } else {
            if (pageNum === 1) {
                instruction += " INCITING INCIDENT. An event disrupts the status quo. Establish the genre's intended mood. (If Slice of Life: A social snag/surprise. If Adventure: A call to action).";
            } else if (pageNum <= 4) {
                instruction += " RISING ACTION. The heroes engage with the new situation. Focus on dialogue, character dynamics, and initial challenges.";
            } else if (pageNum <= 8) {
                instruction += " COMPLICATION. A twist occurs! A secret is revealed, a misunderstanding deepens, or the path is blocked. (Keep intensity appropriate to Genre - e.g. Social awkwardness for Comedy, Danger for Horror).";
            } else {
                instruction += " CLIMAX. The confrontation with the main conflict. The truth comes out, the contest ends, or the battle is fought.";
            }
        }

        const capLimit = richMode ? "max 35 words. Detailed narration or internal monologue" : "max 15 words";
        const diaLimit = richMode ? "max 30 words. Rich, character-driven speech" : "max 12 words";

        let characterCohesionDirectives = "";
        try {
            if (nemesisDNA) {
                const parsedDNA = typeof nemesisDNA === 'string' ? JSON.parse(nemesisDNA) : nemesisDNA;
                if (parsedDNA && parsedDNA.persistence_layer) {
                    characterCohesionDirectives = "\n" + compileSystemPrompt(parsedDNA, coreDriver);
                }
            }
        } catch (err) {
            console.warn("Could not parse or compile nemesisDNA in backend:", err);
        }

        const castLine = (member: CastMemberBrief | undefined, look?: string) => describeCastMember(member || (look ? { look } : undefined));

        const prompt = `
You are writing a comic book script. PAGE ${pageNum} of 10.
TARGET LANGUAGE FOR TEXT: ${safeLangName} (CRITICAL: CAPTIONS, DIALOGUE, CHOICES MUST BE IN THIS LANGUAGE).
${coreDriver}

CHARACTERS (VISUALS & LIKENESSES):
- HERO: Active. ${castLine(cast.hero, heroVisuals)}
- CO-STAR: ${friendInstruction || 'Not yet introduced.'} ${castLine(cast.friend, friendVisuals)}
- ARC-RIVAL / VILLAIN: ${villainInstruction || 'Not yet introduced.'} ${castLine(cast.villain, villainVisuals)}${villainDna ? ` SPECIAL DNA / CORE POWER SOURCE: ${villainDna}` : ""}
${characterCohesionDirectives}

PREVIOUS PANELS (READ CAREFULLY):
${historyText.length > 0 ? historyText : "Start the adventure."}

RULES:
1. NO REPETITION. Do not use the same captions or dialogue from previous pages.
2. IF CO-STAR IS ACTIVE, THEY MUST APPEAR FREQUENTLY.
3. VARIETY. If page ${pageNum-1} was an action shot, make this one a reaction or wide shot.
4. LANGUAGE: All user-facing text MUST be in ${safeLangName}.
5. Avoid saying "CO-star" and "hero" in the text captions. Use names if established, or generic descriptors.

INSTRUCTION: ${instruction}

OUTPUT STRICT JSON ONLY (No markdown formatting):
{
  "caption": "Unique narrator text in ${safeLangName}. (${capLimit}).",
  "dialogue": "Unique speech in ${safeLangName}. (${diaLimit}). Optional.",
  "scene": "Vivid visual description (ALWAYS IN ENGLISH for the artist model). MUST mention 'HERO', 'CO-STAR', or 'ARC-RIVAL'/'VILLAIN' if they are present.",
  "focus_char": "hero" OR "friend" OR "villain" OR "other",
  "choices": ["Option A in ${safeLangName}", "Option B in ${safeLangName}"] (Only if decision page)
}
`;

        const string = { type: 'string' };
        const { value } = logged(req, await writeJson<any>({
            prompt,
            schema: {
                type: 'object',
                properties: { caption: string, dialogue: string, scene: string, focus_char: string, choices: { type: 'array', items: string } },
                required: ['caption', 'dialogue', 'scene', 'focus_char', 'choices'],
                additionalProperties: false,
            },
        }, choice, ctx));
        return res.json(value);
    }));

    app.post(aiPaths('analyze-image'), aiGenerationLimiter, aiHandler('Image analysis', async (req, res) => {
        const { imageBase64, prompt, provider, containsMinors } = req.body;
        if (!imageBase64) return res.status(400).json({ error: 'imageBase64 is required' });
        const pictures = [toPicture(imageBase64)];
        const [choice, ctx] = [{ provider, containsMinors: containsMinors === true }, aiContext(req, 'beat', await getUserTier(req.verifiedEmail))];
        await chargeFor(req, 'text', choice, ctx, 1000);
        const { text } = logged(req, await writeText({
            prompt: prompt || "Describe this image in detail. Focus on the art style, characters, mood, and narrative elements visible.",
            pictures,
        }, choice, ctx));
        return res.json({ analysis: text });
    }));

    app.post(aiPaths('image'), aiGenerationLimiter, aiHandler('Drawing the picture', async (req, res) => {
        if (isDrawingRequest(req.body)) {
            const { request, containsMinors } = drawingRequest(req.body);
            const [choice, ctx] = [{ provider: req.body.provider, containsMinors }, aiContext(req)];
            await chargeFor(req, 'image', choice, ctx, 1);
            const { picture, provider, model } = logged(req, await drawPicture(request, choice, ctx));
            return res.json({ imageUrl: toDataUrl(picture), provider, model });
        }

        const {
            beat,
            type,
            styleEra,
            styleKeywords,
            artStyle,
            heroVisuals,
            friendVisuals,
            villainVisuals,
            selectedGenre,
            selectedLanguage,
            heroRef,
            friendRef,
            villainRef,
            provider
        } = req.body;
        const userTier = await getUserTier(req.verifiedEmail);
        const ctx = aiContext(req, type === 'cover' || type === 'back_cover' ? 'cover-art' : 'scene-panel', userTier);
        const choice: Choice = { provider, containsMinors: req.body.containsMinors === true };
        const references: Reference[] = [];

        // Kids mode sends the child's own photo. It goes to an approved service or it goes nowhere.
        if (req.kidPhoto) {
            try {
                chooseProvider('image', { containsMinors: true }, ctx);
                Object.assign(choice, { provider: undefined, containsMinors: true });
                references.push({ label: 'REFERENCE [HERO, a child, photo to redraw in the art style]', ...toPicture(req.kidPhoto) });
            } catch {
                console.warn("[ai] No service is approved for children's photos, so this page is drawn from the description only.");
            }
        }

        // Leonardo, LlamaGen and ComfyUI have their own code below, and none is approved for children's photos
        const ownCode = choice.provider === 'llamagen' || choice.provider === 'comfyui' || (choice.provider === 'leonardo' && !!process.env.LEONARDO_API_KEY);
        if (ownCode) {
            if (choice.containsMinors) throw new AiError('not_allowed_for_minors', 'This service is not approved for photos of people under 18. Choose another one.');
            if (!(await consumeTokens(req.verifiedEmail, calculateTokenCost('gemini-2.5-flash-image', 1)))) throw new InsufficientTokens();
        } else {
            await chargeFor(req, 'image', choice, ctx, 1);
        }

        [
            { ref: heroRef, role: 'HERO' },
            { ref: friendRef, role: 'CO-STAR' },
            { ref: villainRef, role: 'ARC-RIVAL' },
        ].forEach(({ ref, role }, i) => {
            if (!ref?.base64) return;
            references.push({ label: `REFERENCE ${i + 1} [${role} PRIMARY AVATAR]`, ...toPicture(ref.base64) });
            if (ref.headBase64) references.push({ label: `${role} HAIR STYLE & HEAD REFERENCE`, ...toPicture(ref.headBase64) });
            if (ref.clothesBase64) references.push({ label: `${role} CLOTHING & APPAREL DESIGN REFERENCE`, ...toPicture(ref.clothesBase64) });
        });

        const getPhysicalTraits = async (base64Img: string | undefined, characterRole: string): Promise<string> => {
            if (!base64Img) return "";
            try {
                const { text } = logged(req, await writeText({
                    prompt: `Analyze this face and provide a highly concise physical description (age, gender, hair style, eye color, jawline, facial hair, skin tone) formatted as a single sentence. Focus only on permanent facial/head features. Do not describe the background or image quality.`,
                    pictures: [toPicture(base64Img)],
                }, { containsMinors: choice.containsMinors }, aiContext(req, 'beat', userTier)));
                return text ? `[Physical traits for ${characterRole}: ${text}]` : "";
            } catch (e: any) {
                console.error(`Failed to extract traits for ${characterRole}:`, e.message);
                return "";
            }
        };

        const heroTraits = await getPhysicalTraits(heroRef?.base64, "Hero");
        const friendTraits = await getPhysicalTraits(friendRef?.base64, "Co-star");
        const villainTraits = await getPhysicalTraits(villainRef?.base64, "Arc-rival");

        let promptText = `STYLE: ${artStyle || styleEra || selectedGenre} art style. VISUAL AESTHETICS: ${styleKeywords || ''}. `;
        
        if (heroVisuals?.trim() || heroTraits) {
            promptText += `HERO GUIDELINES (Use Hero references to align likeness, hair/head suggestions and clothing style): ${heroVisuals || ''} ${heroTraits}. `;
        }
        if ((friendVisuals?.trim() || friendTraits) && friendRef) {
            promptText += `CO-STAR GUIDELINES (Use Co-star references to align likeness, hair/head suggestions and clothing style): ${friendVisuals || ''} ${friendTraits}. `;
        }
        if ((villainVisuals?.trim() || villainTraits) && villainRef) {
            promptText += `VILLAIN GUIDELINES (Use Arc-rival references to align likeness, hair/head suggestions and clothing style): ${villainVisuals || ''} ${villainTraits}. `;
        }
        
        if (type === 'cover') {
            promptText += `TYPE: Comic Book Cover. TITLE: "INFINITE HEROES" (OR LOCALIZED TRANSLATION IN ${selectedLanguage || 'EN'}). Main visual: Dynamic action shot of [HERO] following the primary avatar, hair suggestion and clothing detail references.`;
            if (villainRef) {
                promptText += ` Looming threateningly in back, we see ARC-RIVAL [VILLAIN] following the primary avatar, hair suggestion and clothing detail references.`;
            }
        } else if (type === 'back_cover') {
            promptText += `TYPE: Comic Back Cover. FULL PAGE VERTICAL ART. Dramatic teaser. Text: "NEXT ISSUE SOON".`;
        } else {
            promptText += `TYPE: Vertical comic panel. SCENE: ${beat?.scene}. `;
            promptText += `INSTRUCTIONS: Maintain strict character likeness. If scene mentions 'HERO', you MUST use the HERO references (Primary, hair/head reference, and clothing reference). If scene mentions 'CO-STAR' or 'SIDEKICK', you MUST use the CO-STAR references (Primary, hair/head reference, and clothing reference). If scene mentions 'ARC-RIVAL' or 'VILLAIN' or 'NEMESIS', you MUST use the ARC-RIVAL references (Primary, hair/head reference, and clothing reference). `;
            
            if (beat?.caption) promptText += ` INCLUDE CAPTION BOX: "${beat.caption}"`;
            if (beat?.dialogue) promptText += ` INCLUDE SPEECH BUBBLE: "${beat.dialogue}"`;
        }

        // 1. LLAMAGEN.AI INTEGRATION (Dedicated Comic API)
        if (provider === 'llamagen') {
            console.log("Image generation request routed to LlamaGen.ai Comic API");
            const apiKey = process.env.LLAMAGEN_API_KEY;
            if (!apiKey) {
                console.warn("LLAMAGEN_API_KEY is not defined.");
                return res.status(503).json({ error: "Image generation with LlamaGen is not set up yet. Ask an admin to add its key, or choose another image provider." });
            }
            try {
                let llamagenResult: string | null = null;
                try {
                    const comicPkg = await import('comic' as any);
                    const generator = new comicPkg.ComicGenerator({ apiKey });
                    const comicResponse = await generator.create({
                        panels: [{ prompt: promptText, characterReference: heroRef?.base64 }],
                        style: styleEra || selectedGenre,
            artStyle,
                        resolution: "1024x1024"
                    });
                    llamagenResult = comicResponse.panels?.[0]?.imageUrl || comicResponse.imageUrl;
                } catch (pkgErr) {
                    console.log("Native 'comic' npm package not loaded, calling LlamaGen REST endpoint directly...");
                    const fetchRes = await fetch("https://api.llamagen.ai/v1/comic/generate", {
                        method: "POST",
                        headers: {
                            "Authorization": `Bearer ${apiKey.trim()}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            prompt: promptText,
                            style: styleEra || selectedGenre,
            artStyle,
                            character_references: heroRef?.base64 ? [heroRef.base64] : []
                        })
                    });
                    if (fetchRes.ok) {
                        const data: any = await fetchRes.json();
                        llamagenResult = data.imageUrl || data.url;
                    } else {
                        throw new Error(`LlamaGen REST failed with status: ${fetchRes.status}`);
                    }
                }

                if (llamagenResult) {
                    return res.json({ imageUrl: llamagenResult });
                }
                throw new Error("LlamaGen returned empty result");
            } catch (err: any) {
                console.error("LlamaGen API error:", err.message);
                return res.status(500).json({ error: `LlamaGen failed: ${err.message}` });
            }
        }

        // 2. STABLE DIFFUSION (ComfyUI Workflow API)
        if (provider === 'comfyui') {
            console.log("Image generation request routed to ComfyUI Workflow Engine");
            const comfyUrl = process.env.COMFYUI_API_URL || "http://127.0.0.1:8188";
            try {
                const comfyPromptPayload = {
                    prompt: {
                        "3": {
                            "class_type": "KSampler",
                            "inputs": {
                                "seed": Math.floor(Math.random() * 1000000),
                                "steps": 20,
                                "cfg": 7,
                                "sampler_name": "euler",
                                "scheduler": "normal",
                                "denoise": 1,
                                "model": ["4", 0],
                                "positive": ["6", 0],
                                "negative": ["7", 0],
                                "latent_image": ["5", 0]
                            }
                        },
                        "4": {
                            "class_type": "CheckpointLoaderSimple",
                            "inputs": {
                                "ckpt_name": "sd_xl_base_1.0.safetensors"
                            }
                        },
                        "5": {
                            "class_type": "EmptyLatentImage",
                            "inputs": {
                                "width": 512,
                                "height": 768,
                                "batch_size": 1
                            }
                        },
                        "6": {
                            "class_type": "CLIPTextEncode",
                            "inputs": {
                                "text": promptText,
                                "clip": ["4", 1]
                            }
                        },
                        "7": {
                            "class_type": "CLIPTextEncode",
                            "inputs": {
                                "text": "blurry, low quality, bad hands, distorted",
                                "clip": ["4", 1]
                            }
                        },
                        "9": {
                            "class_type": "VAEDecode",
                            "inputs": {
                                "samples": ["3", 0],
                                "vae": ["4", 2]
                            }
                        },
                        "10": {
                            "class_type": "SaveImage",
                            "inputs": {
                                "filename_prefix": "story_menu_output",
                                "images": ["9", 0]
                            }
                        }
                    }
                };

                const comfyResponse = await fetch(`${comfyUrl}/prompt`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(comfyPromptPayload)
                });

                if (!comfyResponse.ok) {
                    throw new Error(`ComfyUI connection failed at ${comfyUrl}`);
                }

                const comfyData: any = await comfyResponse.json();
                console.log(`ComfyUI queue accepted. Prompt ID: ${comfyData.prompt_id}`);
                // The finished picture is never collected from ComfyUI, so there is nothing real to show yet
                return res.status(501).json({ error: "ComfyUI accepted the picture, but this app cannot collect it yet. Choose another image provider." });
            } catch (err: any) {
                console.warn("ComfyUI server offline. Error:", err.message);
                return res.status(500).json({ error: `ComfyUI offline: ${err.message}` });
            }
        }

        // Helper function for Leonardo Image Upload
        const uploadToLeonardo = async (base64Str: string, apiKey: string) => {
            const initRes = await fetch("https://cloud.leonardo.ai/api/rest/v1/init-image", {
                method: "POST",
                headers: { "Authorization": `Bearer ${apiKey.trim()}`, "Content-Type": "application/json" },
                body: JSON.stringify({ extension: "jpg" })
            });
            if (!initRes.ok) throw new Error(`Init image failed: ${await initRes.text()}`);
            const initData: any = await initRes.json();
            const uploadDetails = initData.uploadInitImage;
            
            const buffer = Buffer.from(base64Str, 'base64');
            let uploadRes;
            if (uploadDetails.fields) {
                const formData = new FormData();
                const fieldsObj = JSON.parse(uploadDetails.fields);
                for (const [key, value] of Object.entries(fieldsObj)) formData.append(key, value as string);
                formData.append('file', new Blob([buffer], { type: 'image/jpeg' }), "image.jpg");
                uploadRes = await fetch(uploadDetails.url, { method: "POST", body: formData });
            } else {
                uploadRes = await fetch(uploadDetails.url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: buffer });
            }
            if (!uploadRes.ok) throw new Error(`Upload to S3 failed: ${await uploadRes.text()}`);
            return uploadDetails.id;
        };

        // 3. LEONARDO.AI INTEGRATION (Character Reference API)
        // Leonardo is the app's default choice, so without its key the page is drawn by the default service instead of failing
        if (provider === 'leonardo' && process.env.LEONARDO_API_KEY) {
            console.log("Image generation request routed to Leonardo.ai Platform API");
            const apiKey = process.env.LEONARDO_API_KEY;
            try {
                const controlnets: any[] = [];
                const processCharacterRef = async (charRef: any) => {
                    if (charRef?.base64) {
                        console.log(`Uploading character reference for ${charRef.name} to Leonardo...`);
                        const id = await uploadToLeonardo(charRef.base64, apiKey);
                        controlnets.push({
                            initImageId: id,
                            initImageType: "UPLOADED",
                            preprocessorId: 133, // 133 = Character Reference in SDXL models
                            strengthType: "High" // High strength ensures structural facial likeness
                        });
                    }
                };

                const focusRef = focusCharacter<any>(type, beat?.focus_char, { hero: heroRef, friend: friendRef, villain: villainRef });
                // A page about someone outside the cast only borrows the hero's likeness when the hero is in the scene
                await processCharacterRef(focusRef || (/\bhero\b/i.test(beat?.scene || '') ? heroRef : null));

                // Enhance prompt to fight photograph bias and enforce camera angle
                const styleEnforcer = `(((${artStyle ? `${String(artStyle).toUpperCase()} STYLE` : 'COMIC BOOK ART STYLE, 2D'} ILLUSTRATION, FICTIONAL UNIVERSE)))`+" heavily stylized, vibrant colors, dynamic shading. NOT a photograph. NOT realistic. (close-up portrait:1.2), clearly visible face, facing the camera, unmasked, highly detailed facial features.";
                const payload: any = {
                    prompt: `${styleEnforcer} ${promptText}`.substring(0, 1450),
                    modelId: "1e60896f-3c26-4296-8ecc-53e2afecc132",
                    width: 768,
                    height: 1024,
                    num_images: 1,
                    promptMagic: true
                };

                if (controlnets.length > 0) {
                    payload.controlnets = controlnets;
                }

                const response = await fetch("https://cloud.leonardo.ai/api/rest/v1/generations", {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${apiKey.trim()}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                });

                if (response.ok) {
                    const data: any = await response.json();
                    const generationId = data.sdGenerationJob?.generationId;
                    
                    if (!generationId) {
                        return res.status(502).json({ error: "Leonardo did not start the picture. Please try again." });
                    }

                    console.log(`Leonardo generation started. Job ID: ${generationId}. Waiting for completion...`);
                    
                    let finalUrl = null;
                    // Poll for completion (up to 20 attempts, waiting 3 seconds each)
                    for (let i = 0; i < 20; i++) {
                        await new Promise(resolve => setTimeout(resolve, 3000));
                        const pollRes = await fetch(`https://cloud.leonardo.ai/api/rest/v1/generations/${generationId}`, {
                            headers: {
                                "Authorization": `Bearer ${apiKey.trim()}`,
                                "accept": "application/json"
                            }
                        });
                        
                        if (pollRes.ok) {
                            const pollData: any = await pollRes.json();
                            const status = pollData.generations_by_pk?.status;
                            console.log(`Poll ${i+1}/20 for ${generationId}: Status = ${status}`);
                            
                            if (status === 'COMPLETE') {
                                finalUrl = pollData.generations_by_pk?.generated_images?.[0]?.url;
                                if (finalUrl) {
                                    console.log("Leonardo image generation complete!");
                                break;
                                }
                            } else if (status === 'FAILED') {
                                throw new Error("Leonardo API generation job failed.");
                            }
                        }
                    }

                    if (!finalUrl) {
                        return res.status(504).json({ error: "The picture took too long to draw. Please try again.", jobId: generationId });
                    }

                    // --- PASS 2: FACE SWAP VIA REPLICATE ---
                    const replicateToken = process.env.REPLICATE_API_TOKEN;
                    if (replicateToken && focusRef?.base64) {
                        console.log("Replicate API token found. Initiating Pass 2: Face Swapping...");
                        try {
                            // Only the character this page is about gets their face swapped in
                            const primaryFaceBase64 = focusRef.base64;
                            
                                const replicateRes = await fetch("https://api.replicate.com/v1/predictions", {
                                method: "POST",
                                headers: {
                                    "Authorization": `Bearer ${replicateToken.trim()}`,
                                    "Content-Type": "application/json"
                                },
                                body: JSON.stringify({
                                    // Using lucataco/faceswap model
                                    version: "9a4298548422074c3f57258c5d544497314ae4112df80d116f0d2109e843d20d",
                                    input: {
                                        target_image: finalUrl,
                                        swap_image: `data:image/jpeg;base64,${primaryFaceBase64}`
                                    }
                                })
                            });

                            if (replicateRes.ok) {
                                const replicateData: any = await replicateRes.json();
                                let predictionId = replicateData.id;
                                console.log(`Replicate face swap started. ID: ${predictionId}`);
                                
                                // Poll Replicate for completion
                                for (let j = 0; j < 20; j++) {
                                    await new Promise(resolve => setTimeout(resolve, 2000));
                                    const pollRepRes = await fetch(`https://api.replicate.com/v1/predictions/${predictionId}`, {
                                        headers: { "Authorization": `Bearer ${replicateToken.trim()}` }
                                    });
                                    if (pollRepRes.ok) {
                                        const repPollData: any = await pollRepRes.json();
                                        if (repPollData.status === 'succeeded') {
                                            console.log("Face swap complete!");
                                            finalUrl = repPollData.output;
                                            break;
                                        } else if (repPollData.status === 'failed') {
                                            console.warn("Face swap failed, using original generated image.");
                                            break;
                                        }
                                    }
                                }
                            } else {
                                console.warn("Replicate API request failed. Using original generated image.");
                            }
                        } catch (swapErr: any) {
                            console.error("Face swapping error:", swapErr.message);
                        }
                    }

                    return res.json({ imageUrl: finalUrl, jobId: generationId });
                }
                const errText = await response.text();
                throw new Error(`Leonardo API returned code: ${response.status}. Details: ${errText}`);
            } catch (err: any) {
                console.error("Leonardo.ai API error:", err.message, err.stack);
                return res.status(500).json({ error: `Leonardo failed: ${err.message}` });
            }
        }

        const { picture } = logged(req, await drawPicture({ prompt: promptText, references, aspectRatio: '3:4' }, choice, ctx));
        return res.json({ imageUrl: toDataUrl(picture) });
    }));

    app.use('/api', createLibraryRouter({ requireUser, requireAccount, defaultPersonas: DEFAULT_PERSONAS }));
    app.use('/api/checkout', createBillingRouter({ requireAccount, getSetting: getSettingValue }));

    // ─── Task 3.8: Content Auto-Moderation ──────────────────────────────

    app.post('/api/moderate/check', async (req, res): Promise<any> => {
        const { text, context = 'story' } = req.body;
        if (!text || typeof text !== 'string') return res.status(400).json({ error: 'Text required' });
        const flaggedPatterns = [/\b(hate|kill|die|murder)\b/i, /\b(spam|scam|phishing)\b/i, /\b(nsfw|xxx|porn)\b/i];
        const flags: string[] = [];
        for (const pattern of flaggedPatterns) { if (pattern.test(text)) flags.push(pattern.source); }
        return res.json({
            safe: flags.length === 0, flags, score: flags.length === 0 ? 0 : Math.min(flags.length * 0.3, 1.0),
            recommendation: flags.length === 0 ? 'approve' : flags.length >= 3 ? 'reject' : 'review',
            checkedAt: new Date().toISOString(),
        });
    });

    /**
     * STRIPE WEBHOOK HANDLER (Task 1.2)
     * Verifies webhook signatures and processes payment events server-side.
     * This is the authoritative source for payment status — never trust the client.
     */
    app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res): Promise<any> => {
        const stripeKey = await getSettingValue('stripe_secret_key');
        if (!stripeKey) {
            console.warn('[Stripe Webhook] Stripe key not configured, ignoring webhook');
            return res.status(200).json({ received: true });
        }

        const stripe = new Stripe(stripeKey, { apiVersion: '2025-02-24.acacia' as any });
        const sig = req.headers['stripe-signature'];
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

        if (!webhookSecret) {
            console.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET not set — cannot verify signature');
            return res.status(500).json({ error: 'Webhook secret not configured' });
        }

        let event: Stripe.Event;
        try {
            event = stripe.webhooks.constructEvent((req as any).rawBody || req.body, sig as string, webhookSecret);
        } catch (err: any) {
            console.error(`[Stripe Webhook] Signature verification failed: ${err.message}`);
            return res.status(400).json({ error: `Webhook Error: ${err.message}` });
        }

        console.info(`[Stripe Webhook] Received event: ${event.type} (${event.id})`);

        try {
            switch (event.type) {
                case 'payment_intent.succeeded': {
                    const intent = event.data.object as Stripe.PaymentIntent;
                    await grantPurchase(intent);
                    break;
                }
                case 'invoice.payment_succeeded': {
                    const invoice = event.data.object as Stripe.Invoice;
                    const subscriptionId = (invoice as any).subscription as string;
                    if (subscriptionId) {
                        await renewSubscription(subscriptionId, invoice);
                    }
                    break;
                }
                case 'invoice.payment_failed': {
                    const invoice = event.data.object as Stripe.Invoice;
                    console.warn(`[Stripe Webhook] Payment failed for subscription ${(invoice as any).subscription}`);
                    // Downgrade to free tier on payment failure
                    if (invoice.customer_email) {
                        await deactivateSubscription(invoice.customer_email, 'payment_failed');
                    }
                    break;
                }
                case 'customer.subscription.deleted': {
                    const subscription = event.data.object as Stripe.Subscription;
                    const customerId = subscription.customer as string;
                    // Look up email from customer
                    try {
                        const customer = await stripe.customers.retrieve(customerId) as Stripe.Customer;
                        if (customer.email) {
                            await deactivateSubscription(customer.email, 'subscription_cancelled');
                        }
                    } catch (e: any) {
                        console.warn(`[Stripe Webhook] Could not retrieve customer ${customerId}: ${e.message}`);
                    }
                    break;
                }
                default:
                    console.info(`[Stripe Webhook] Unhandled event type: ${event.type}`);
            }
        } catch (err: any) {
            console.error(`[Stripe Webhook] Error processing ${event.type}: ${err.message}`);
            return res.status(500).json({ error: 'Webhook processing failed' });
        }

        res.json({ received: true });
    });

    /**
     * Renew subscription on successful invoice payment.
     */
    async function renewSubscription(subscriptionId: string, invoice: Stripe.Invoice): Promise<void> {
        const pool = getDbPool();
        if (pool) {
            try {
                await pool.query(
                    'UPDATE users SET subscription_status = $1, last_payment_at = NOW() WHERE subscription_id = $2',
                    ['active', subscriptionId]
                );
                console.info(`[Stripe Webhook] Renewed subscription ${subscriptionId}`);
            } catch (err: any) {
                console.error(`[Stripe Webhook] DB error renewing subscription: ${err.message}`);
            }
        }
    }

    /**
     * Deactivate subscription (downgrade to free tier).
     */
    async function deactivateSubscription(email: string, reason: string): Promise<void> {
        const pool = getDbPool();
        if (pool) {
            try {
                await pool.query(
                    'UPDATE users SET tier = $1, subscription_status = $2 WHERE LOWER(email) = LOWER($3)',
                    ['Free', `deactivated_${reason}`, email]
                );
                console.info(`[Stripe Webhook] Deactivated subscription for ${email}: ${reason}`);
            } catch (err: any) {
                console.error(`[Stripe Webhook] DB error deactivating subscription: ${err.message}`);
            }
        }
    }

    /**
     * 1.2 ADMINISTRATIVE SAAS API ENDPOINTS
     * NOTE: Settings, plans, formats, and AI engine admin routes have been
     * migrated to extracted routers and are protected by requireAdmin at the
     * router mount. Remaining inline admin routes below will be extracted in
     * subsequent PRs. Do NOT add new admin routes here — extend the appropriate
     * router under routes/.
     */


    // View SaaS Customers and checkout tracking
    

    // Update Customer subscription status manually

    // Delete customer profile manually

    // Grant or Set Tokens for a specific user (Tier Economies)

    // View AI Cost Analytics

    // --- DIAGNOSTIC ENDPOINT (PUBLIC) ---
    app.get('/api/public/debug-env', (req, res) => {
        return res.json({
            timestamp: new Date().toISOString(),
            geminiKeyStatus: process.env.GEMINI_API_KEY ? 'Loaded' : 'MISSING',
            stripeKeyStatus: process.env.STRIPE_SECRET_KEY ? 'Loaded' : 'MISSING'
        });
    });

    // --- DYNAMIC LANDING PAGE ---
    app.get('/api/public/landing', async (req, res): Promise<any> => {
        try {
            const saved = await getSavedSetting('landing_page_config');
            if (saved) return res.json(JSON.parse(saved));
        } catch (e: any) {
            console.warn("Failed to read the landing page settings:", e.message);
        }
        return res.json({});
    });




    // --- SUBSCRIPTION PLANS (POSTGRES / MEMORY DB FALLBACK) ---
    app.get('/api/public/plans', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) {
            return res.json(memoryDb.subscription_plans || []);
        }
        const pool = getDbPool();
        try {
            const result = await pool.query('SELECT * FROM subscription_plans ORDER BY created_at ASC');
            const plans = result.rows.map(r => ({
                id: r.id.toString(),
                name: r.name,
                description: r.description,
                priceSubscription: parseFloat(r.price_subscription),
                priceOneTime: parseFloat(r.price_one_time),
                features: r.features || []
            }));
            return res.json(plans);
        } catch (e: any) {
            console.error("Failed to load public plans from Postgres", e);
            return res.json([]);
        }
    });


    // ─────────────────────────────────────────────────────────────────────────
    // NEW WIZARD ROUTING: FORMATS, FLOWS, GOALS
    // ─────────────────────────────────────────────────────────────────────────

    // Public API endpoints
    app.get('/api/formats', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.starting_formats || DEFAULT_FORMATS);
        const pool = getDbPool();
        try {
            const result = await pool.query('SELECT * FROM starting_formats ORDER BY sort_order ASC');
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_FORMATS);
        }
    });

    app.get('/api/flows', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.creator_flows || DEFAULT_FLOWS);
        const pool = getDbPool();
        try {
            const result = await pool.query('SELECT * FROM creator_flows ORDER BY sort_order ASC');
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_FLOWS);
        }
    });

    app.get('/api/goals', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.story_goals || DEFAULT_GOALS);
        const pool = getDbPool();
        try {
            const result = await pool.query('SELECT * FROM story_goals ORDER BY sort_order ASC');
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_GOALS);
        }
    });

    // Admin API endpoints: Flows




    // Admin API endpoints: Goals




    // ─────────────────────────────────────────────────────────────────────────
    // PERSONAS, USAGE MODES, REFERENCE IMAGES, ROLE ASSIGNMENTS API
    // ─────────────────────────────────────────────────────────────────────────

    // Public / User Usage Modes APIs
    app.get('/api/usage-modes', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.usage_modes || DEFAULT_USAGE_MODES);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM usage_modes WHERE status = 'Active' ORDER BY sortOrder ASC");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_USAGE_MODES);
        }
    });

    // User mock Reference Image Upload API
    app.post('/api/assets/upload-url', async (req, res): Promise<any> => {
        try {
            const { mimeType, fileName } = req.body;
            if (!fileName || !mimeType) {
                return res.status(400).json({ error: "fileName and mimeType are required" });
            }

            const assetId = `img-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

            // There is no separate picture store: an empty address tells the page to send the picture with the request
            return res.json({ uploadUrl: '', assetId, publicUrl: '' });
        } catch (e: any) {
            console.error("Error generating signed URL:", e);
            return res.status(500).json({ error: "Failed to generate upload URL", details: e.message });
        }
    });

    app.post('/api/reference-images', async (req, res): Promise<any> => {
        const { fileName, mimeType, previewUrl } = req.body;
        const data = {
            id: crypto.randomUUID(),
            fileName: fileName || 'photo-reference.jpg',
            mimeType: mimeType || 'image/jpeg',
            previewUrl: previewUrl || '',
            uploadStatus: 'Completed',
            cropStatus: 'Cropped',
            moderationStatus: 'Pending',
            consentVerified: true,
            approvedForGeneration: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        if (!isDatabaseConnected()) {
            memoryDb.reference_images = memoryDb.reference_images || [];
            memoryDb.reference_images.push(data);
            return res.json(data);
        }
        const pool = getDbPool();
        try {
            await pool.query(
                `INSERT INTO reference_images (id, fileName, mimeType, previewUrl, uploadStatus, cropStatus, moderationStatus, consentVerified, approvedForGeneration)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                    data.id, data.fileName, data.mimeType, data.previewUrl, data.uploadStatus,
                    data.cropStatus, data.moderationStatus, data.consentVerified, data.approvedForGeneration
                ]
            );
            return res.json(data);
        } catch (e: any) {
            return res.status(500).json({ error: e.message });
        }
    });

    // Admin API endpoints: Usage Modes




    // Public / User Styles APIs
    app.get('/api/styles', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.styles || DEFAULT_STYLES);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM styles WHERE visibilityState = 'Active' ORDER BY sortOrder ASC");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_STYLES);
        }
    });


    // Public / User Languages APIs
    app.get('/api/languages', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.languages || DEFAULT_LANGUAGES);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM languages WHERE status = 'Active' ORDER BY sortOrder ASC");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_LANGUAGES);
        }
    });

    // Public / User Glossary entries APIs
    app.get('/api/glossary', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.glossary_entries || DEFAULT_GLOSSARY);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM glossary_entries WHERE status = 'Active' ORDER BY sortOrder ASC");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_GLOSSARY);
        }
    });

    // Public / User Translation workflows APIs
    app.get('/api/translation/workflows', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.translation_workflows || DEFAULT_WORKFLOWS);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM translation_workflows WHERE status = 'Active'");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_WORKFLOWS);
        }
    });

    // Real, high-fidelity translation service execution with glossary preservation
    app.post('/api/translation/execute', async (req, res): Promise<any> => {
        const { text, sourceLang, targetLang, projectId, userEmail } = req.body;
        const email = userEmail || 'local-creator@infinite.multiverse';
        const userTier = await getUserTier(email);
        const route = resolveAIRoute('translation_generation', userTier, process.env.NODE_ENV);

        if (!(await consumeTokens(email, calculateTokenCost(route.modelSlug as any, 500)))) {
            return res.status(402).json({ error: 'Insufficient tokens' });
        }

        if (!text) return res.status(400).json({ error: 'Text content is required for translation.' });

        const glossaryList = !isDatabaseConnected() 
            ? (memoryDb.glossary_entries || DEFAULT_GLOSSARY)
            : (await getDbPool().query("SELECT * FROM glossary_entries WHERE status = 'Active'")).rows;

        // Filter glossary terms matching the source/target languages
        const matchingGlossary = glossaryList.filter((entry: any) => 
            entry.sourceLanguageCode === sourceLang && entry.targetLanguageCode === targetLang
        );

        let translated = "";
        try {
            let prompt = `You are a professional multilingual translator. Translate the following text from source language code "${sourceLang}" to target language code "${targetLang}".\n\n`;
            
            if (matchingGlossary.length > 0) {
                prompt += `GLOSSARY AND PROTECTED TERMS (Apply these translations strictly case-insensitively, and do NOT translate them otherwise):\n`;
                matchingGlossary.forEach((entry: any) => {
                    prompt += `- "${entry.sourceTerm}" must translate to "${entry.preferredTranslation}"\n`;
                });
                prompt += `\n`;
            }

            prompt += `TEXT TO TRANSLATE:\n"""\n${text}\n"""\n\n`;
            prompt += `INSTRUCTIONS:\n`;
            prompt += `1. Translate the entire text naturally into the destination language.\n`;
            prompt += `2. Keep any styling, layout characters, or newlines intact.\n`;
            prompt += `3. Output ONLY the final translated text. Do not add comments, quotes around the outside of the translation, or explanations.\n`;

            translated = logged(req, await writeText({ prompt }, {}, aiContext(req, 'translation_generation', userTier))).text;
            // Clean up wrapping quotes if the writer erroneously added them
            if (translated.startsWith('"') && translated.endsWith('"')) {
                translated = translated.substring(1, translated.length - 1);
            }
        } catch (e: any) {
            console.error("AI translation execution failed, falling back to rule-based placeholder:", e.message);
            translated = `[Translated to ${targetLang}]: ${text}`;
            // Fallback glossary preservation
            matchingGlossary.forEach((entry: any) => {
                const regex = new RegExp(entry.sourceTerm, 'gi');
                if (text.match(regex)) {
                    translated = translated.replace(new RegExp(entry.sourceTerm, 'gi'), entry.preferredTranslation);
                }
            });
        }

        const jobId = crypto.randomUUID();
        const unitId = crypto.randomUUID();

        const job = {
            id: jobId, projectId: projectId || 'current-project', providerId: route.providerId,
            modelId: route.modelId, workflowId: "workflow-translation-standard",
            sourceLanguageCode: sourceLang, targetLanguageCode: targetLang, translationMode: "Standard",
            status: "Completed", retryCount: 0, resultBindingIds: [unitId], createdAt: new Date().toISOString()
        };

        const unit = {
            id: unitId, projectId: projectId || 'current-project', parentContentType: 'Panel',
            parentContentId: 'current-panel', fieldType: 'dialogue', sourceText: text,
            sourceLanguageCode: sourceLang, translatedText: translated, targetLanguageCode: targetLang,
            translationStatus: 'Approved', reviewStatus: 'Approved', protectedTermIds: [],
            glossaryEntryIds: matchingGlossary.map((g: any) => g.id), overrideApplied: false
        };

        if (!isDatabaseConnected()) {
            memoryDb.translation_jobs.push(job);
            memoryDb.translation_units.push(unit);
        } else {
            const pool = getDbPool();
            await pool.query(
                `INSERT INTO translation_jobs (id, projectId, providerId, modelId, workflowId, sourceLanguageCode, targetLanguageCode, translationMode, status, retryCount, resultBindingIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
                [job.id, job.projectId, job.providerId, job.modelId, job.workflowId, job.sourceLanguageCode, job.targetLanguageCode, job.translationMode, job.status, job.retryCount, JSON.stringify(job.resultBindingIds)]
            );
            await pool.query(
                `INSERT INTO translation_units (id, projectId, parentContentType, parentContentId, fieldType, sourceText, sourceLanguageCode, translatedText, targetLanguageCode, translationStatus, reviewStatus, protectedTermIds, glossaryEntryIds, overrideApplied)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
                [unit.id, unit.projectId, unit.parentContentType, unit.parentContentId, unit.fieldType, unit.sourceText, unit.sourceLanguageCode, unit.translatedText, unit.targetLanguageCode, unit.translationStatus, unit.reviewStatus, JSON.stringify(unit.protectedTermIds), JSON.stringify(unit.glossaryEntryIds), unit.overrideApplied]
            );
        }

        return res.json({ success: true, translatedText: translated, job, unit });
    });

    // Public / User Voices APIs
    app.get('/api/narration/voices', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.voices || DEFAULT_VOICES);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM voices WHERE status = 'Active' ORDER BY sortOrder ASC");
            const rows = result.rows.map(r => ({
                ...r,
                languageCodes: typeof r.languageCodes === 'string' ? JSON.parse(r.languageCodes) : r.languageCodes
            }));
            return res.json(rows);
        } catch (e: any) {
            return res.json(DEFAULT_VOICES);
        }
    });

    // Public / User Soundtracks APIs
    app.get('/api/narration/soundtracks', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.soundtrack_items || DEFAULT_SOUNDTRACKS);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM soundtrack_items WHERE status = 'Active' ORDER BY sortOrder ASC");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_SOUNDTRACKS);
        }
    });

    // simulated TTS audio narration generation
    app.post('/api/narration/generate-audio', async (req, res): Promise<any> => {
        const { text, voiceId, projectId, parentContentId } = req.body;
        const jobId = crypto.randomUUID();
        const assetId = crypto.randomUUID();
        const unitId = crypto.randomUUID();

        const job = {
            id: jobId, projectId: projectId || 'current-project', providerId: "elevenlabs-voice-sim",
            modelId: "eleven_monolingual_v1", workflowId: "workflow-audio-standard", voiceId: voiceId || 'voice-narrator-1',
            languageCode: "en-US", narrationMode: "narrator-only", pacingMode: "standard",
            status: "Completed", retryCount: 0, resultBindingIds: [assetId], createdAt: new Date().toISOString()
        };

        const unit = {
            id: unitId, projectId: projectId || 'current-project', parentContentType: 'Panel',
            parentContentId: parentContentId || 'current-panel', textBindingId: 'caption-text',
            sourceText: text, languageCode: "en-US", assignedVoiceId: voiceId || 'voice-narrator-1',
            narrationMode: "narrator-only", pacingMode: "standard", status: 'Completed',
            reviewStatus: 'Approved', outputAssetId: assetId, overrideApplied: false
        };

        const asset = {
            id: assetId, assetType: 'Panel', sourceJobId: jobId, sourceUnitId: unitId,
            previewUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3", // high quality placeholder song
            status: 'Completed', selected: true, approved: true, archived: false,
            moderationState: 'Approved', durationMs: 4500, createdAt: new Date().toISOString()
        };

        if (!isDatabaseConnected()) {
            memoryDb.narration_jobs.push(job);
            memoryDb.narration_units.push(unit);
            memoryDb.audio_assets.push(asset);
        } else {
            const pool = getDbPool();
            await pool.query(
                `INSERT INTO narration_jobs (id, projectId, providerId, modelId, workflowId, voiceId, languageCode, narrationMode, pacingMode, status, retryCount, resultBindingIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [job.id, job.projectId, job.providerId, job.modelId, job.workflowId, job.voiceId, job.languageCode, job.narrationMode, job.pacingMode, job.status, job.retryCount, JSON.stringify(job.resultBindingIds)]
            );
            await pool.query(
                `INSERT INTO narration_units (id, projectId, parentContentType, parentContentId, textBindingId, sourceText, languageCode, assignedVoiceId, narrationMode, pacingMode, status, reviewStatus, outputAssetId, overrideApplied)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
                [unit.id, unit.projectId, unit.parentContentType, unit.parentContentId, unit.textBindingId, unit.sourceText, unit.languageCode, unit.assignedVoiceId, unit.narrationMode, unit.pacingMode, unit.status, unit.reviewStatus, unit.outputAssetId, unit.overrideApplied]
            );
            await pool.query(
                `INSERT INTO audio_assets (id, assetType, sourceJobId, sourceUnitId, previewUrl, status, selected, approved, archived, moderationState, durationMs)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
                [asset.id, asset.assetType, asset.sourceJobId, asset.sourceUnitId, asset.previewUrl, asset.status, asset.selected, asset.approved, asset.archived, asset.moderationState, asset.durationMs]
            );
        }

        return res.json({ success: true, audioUrl: asset.previewUrl, durationMs: asset.durationMs, job, unit, asset });
    });

    // Admin CRUD endpoints for Voices




    // Admin CRUD endpoints for Soundtracks




    // Admin CRUD endpoints for Languages




    // Admin CRUD endpoints for Glossary entries



    app.get('/api/prompt-templates', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) return res.json(memoryDb.prompt_templates || DEFAULT_PROMPT_TEMPLATES);
        const pool = getDbPool();
        try {
            const result = await pool.query("SELECT * FROM prompt_templates WHERE status = 'Active'");
            return res.json(result.rows);
        } catch (e: any) {
            return res.json(DEFAULT_PROMPT_TEMPLATES);
        }
    });

    // Public / User Image Jobs, Panel & Cover Request endpoints
    app.get('/api/image/jobs', async (req, res): Promise<any> => {
        const { projectId } = req.query;
        if (!isDatabaseConnected()) {
            let list = memoryDb.image_generation_jobs || [];
            if (projectId) list = list.filter((j: any) => j.projectId === projectId);
            return res.json(list);
        }
        const pool = getDbPool();
        try {
            const q = projectId 
                ? await pool.query("SELECT * FROM image_generation_jobs WHERE projectId = $1 ORDER BY createdAt DESC", [projectId])
                : await pool.query("SELECT * FROM image_generation_jobs ORDER BY createdAt DESC");
            return res.json(q.rows);
        } catch (e: any) {
            return res.json([]);
        }
    });

    app.get('/api/image/panel-requests', async (req, res): Promise<any> => {
        const { projectId } = req.query;
        if (!isDatabaseConnected()) {
            let list = memoryDb.panel_generation_requests || [];
            if (projectId) list = list.filter((j: any) => j.projectId === projectId);
            return res.json(list);
        }
        const pool = getDbPool();
        try {
            const q = projectId 
                ? await pool.query("SELECT * FROM panel_generation_requests WHERE projectId = $1 ORDER BY createdAt DESC", [projectId])
                : await pool.query("SELECT * FROM panel_generation_requests ORDER BY createdAt DESC");
            return res.json(q.rows);
        } catch (e: any) {
            return res.json([]);
        }
    });

    app.get('/api/image/cover-requests', async (req, res): Promise<any> => {
        const { projectId } = req.query;
        if (!isDatabaseConnected()) {
            let list = memoryDb.cover_generation_requests || [];
            if (projectId) list = list.filter((j: any) => j.projectId === projectId);
            return res.json(list);
        }
        const pool = getDbPool();
        try {
            const q = projectId 
                ? await pool.query("SELECT * FROM cover_generation_requests WHERE projectId = $1 ORDER BY createdAt DESC", [projectId])
                : await pool.query("SELECT * FROM cover_generation_requests ORDER BY createdAt DESC");
            return res.json(q.rows);
        } catch (e: any) {
            return res.json([]);
        }
    });

    app.get('/api/image/assets', async (req, res): Promise<any> => {
        const { sourceRequestId } = req.query;
        if (!isDatabaseConnected()) {
            let list = memoryDb.generated_assets || [];
            if (sourceRequestId) list = list.filter((j: any) => j.sourceRequestId === sourceRequestId);
            return res.json(list);
        }
        const pool = getDbPool();
        try {
            const q = sourceRequestId 
                ? await pool.query("SELECT * FROM generated_assets WHERE sourceRequestId = $1 ORDER BY createdAt DESC", [sourceRequestId])
                : await pool.query("SELECT * FROM generated_assets ORDER BY createdAt DESC");
            return res.json(q.rows);
        } catch (e: any) {
            return res.json([]);
        }
    });

    // Create Simulated Generation Action
    app.post('/api/image/generate-panel', async (req, res): Promise<any> => {
        const { projectId, panelTitle, beatSummary, styleId, personaIds, languageHandlingMode } = req.body;
        const jobId = crypto.randomUUID();
        const requestId = crypto.randomUUID();
        const assetId = crypto.randomUUID();

        const job = {
            id: jobId, projectId, workflowType: "Panel", providerId: "gemini-imagen-sim", modelId: "imagen-3",
            status: "Completed", requestType: "Panel", promptTemplateId: "template-panel-standard",
            styleId, personaIds: personaIds || [], coverMode: false, retryCount: 0,
            outputAssetIds: [assetId], createdAt: new Date().toISOString()
        };

        const panelRequest = {
            id: requestId, projectId, panelTitle, beatSummary, educationalFocus: "Science Vocabulary Integration",
            visualSummary: "Detailed illustrated scene supporting the story beat.", settingDescription: "Classroom / Outdoor setting",
            personaIds: personaIds || [], styleId, languageHandlingMode: languageHandlingMode || 'original',
            promptSafeDescription: `Generated scene for ${panelTitle}`, generationState: 'Completed',
            selectedAssetId: assetId, variantAssetIds: [assetId], createdAt: new Date().toISOString()
        };

        const previewUrls = [
            'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&q=80&w=300',
            'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=300',
            'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&q=80&w=300'
        ];
        const previewUrl = previewUrls[Math.floor(Math.random() * previewUrls.length)];

        const asset = {
            id: assetId, assetType: 'Panel', sourceJobId: jobId, sourceRequestId: requestId,
            previewUrl, status: 'Completed', selected: true, approved: true, archived: false,
            moderationState: 'Approved', createdAt: new Date().toISOString()
        };

        if (!isDatabaseConnected()) {
            memoryDb.image_generation_jobs.push(job);
            memoryDb.panel_generation_requests.push(panelRequest);
            memoryDb.generated_assets.push(asset);
        } else {
            const pool = getDbPool();
            await pool.query(
                `INSERT INTO image_generation_jobs (id, projectId, workflowType, providerId, modelId, status, requestType, promptTemplateId, styleId, personaIds, coverMode, retryCount, outputAssetIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                [job.id, job.projectId, job.workflowType, job.providerId, job.modelId, job.status, job.requestType, job.promptTemplateId, job.styleId, JSON.stringify(job.personaIds), job.coverMode, job.retryCount, JSON.stringify(job.outputAssetIds)]
            );
            await pool.query(
                `INSERT INTO panel_generation_requests (id, projectId, panelTitle, beatSummary, educationalFocus, visualSummary, settingDescription, personaIds, styleId, languageHandlingMode, promptSafeDescription, generationState, selectedAssetId, variantAssetIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
                [panelRequest.id, panelRequest.projectId, panelRequest.panelTitle, panelRequest.beatSummary, panelRequest.educationalFocus, panelRequest.visualSummary, panelRequest.settingDescription, JSON.stringify(panelRequest.personaIds), panelRequest.styleId, panelRequest.languageHandlingMode, panelRequest.promptSafeDescription, panelRequest.generationState, panelRequest.selectedAssetId, JSON.stringify(panelRequest.variantAssetIds)]
            );
            await pool.query(
                `INSERT INTO generated_assets (id, assetType, sourceJobId, sourceRequestId, previewUrl, status, selected, approved, archived, moderationState)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [asset.id, asset.assetType, asset.sourceJobId, asset.sourceRequestId, asset.previewUrl, asset.status, asset.selected, asset.approved, asset.archived, asset.moderationState]
            );
        }
        return res.json({ success: true, asset, panelRequest });
    });

    app.post('/api/image/generate-cover', async (req, res): Promise<any> => {
        const { projectId, title, subtitle, styleId, personaIds } = req.body;
        const jobId = crypto.randomUUID();
        const requestId = crypto.randomUUID();
        const assetId = crypto.randomUUID();

        const job = {
            id: jobId, projectId, workflowType: "Cover", providerId: "gemini-imagen-sim", modelId: "imagen-3",
            status: "Completed", requestType: "Cover", promptTemplateId: "template-cover-standard",
            styleId, personaIds: personaIds || [], coverMode: true, retryCount: 0,
            outputAssetIds: [assetId], createdAt: new Date().toISOString()
        };

        const coverRequest = {
            id: requestId, projectId, title, subtitle, educationalFocus: "Science Cover Topic",
            personaIds: personaIds || [], styleId, visualSummary: "Atmospheric front cover layout.",
            promptSafeDescription: `Generated cover artwork for ${title}`, generationState: 'Completed',
            selectedAssetId: assetId, variantAssetIds: [assetId], createdAt: new Date().toISOString()
        };

        const asset = {
            id: assetId, assetType: 'Cover', sourceJobId: jobId, sourceRequestId: requestId,
            previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=400',
            status: 'Completed', selected: true, approved: true, archived: false,
            moderationState: 'Approved', createdAt: new Date().toISOString()
        };

        if (!isDatabaseConnected()) {
            memoryDb.image_generation_jobs.push(job);
            memoryDb.cover_generation_requests.push(coverRequest);
            memoryDb.generated_assets.push(asset);
        } else {
            const pool = getDbPool();
            await pool.query(
                `INSERT INTO image_generation_jobs (id, projectId, workflowType, providerId, modelId, status, requestType, promptTemplateId, styleId, personaIds, coverMode, retryCount, outputAssetIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                [job.id, job.projectId, job.workflowType, job.providerId, job.modelId, job.status, job.requestType, job.promptTemplateId, job.styleId, JSON.stringify(job.personaIds), job.coverMode, job.retryCount, JSON.stringify(job.outputAssetIds)]
            );
            await pool.query(
                `INSERT INTO cover_generation_requests (id, projectId, title, subtitle, educationalFocus, personaIds, styleId, visualSummary, promptSafeDescription, generationState, selectedAssetId, variantAssetIds)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [coverRequest.id, coverRequest.projectId, coverRequest.title, coverRequest.subtitle, coverRequest.educationalFocus, JSON.stringify(coverRequest.personaIds), coverRequest.styleId, coverRequest.visualSummary, coverRequest.promptSafeDescription, coverRequest.generationState, coverRequest.selectedAssetId, JSON.stringify(coverRequest.variantAssetIds)]
            );
            await pool.query(
                `INSERT INTO generated_assets (id, assetType, sourceJobId, sourceRequestId, previewUrl, status, selected, approved, archived, moderationState)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [asset.id, asset.assetType, asset.sourceJobId, asset.sourceRequestId, asset.previewUrl, asset.status, asset.selected, asset.approved, asset.archived, asset.moderationState]
            );
        }
        return res.json({ success: true, asset, coverRequest });
    });

    // ─── Async generation job endpoints (BullMQ-backed) ────────────────────
    app.post('/api/image/generate-panel/async', async (req, res): Promise<any> => {
        const { projectId, panelTitle, beatSummary, styleId, personaIds, languageHandlingMode } = req.body;
        if (!projectId || !panelTitle) {
            return res.status(400).json({ error: 'Missing projectId or panelTitle' });
        }
        const jobId = crypto.randomUUID();
        const requestId = crypto.randomUUID();
        const assetId = crypto.randomUUID();
        const job = {
            id: jobId, projectId, workflowType: 'Panel', providerId: 'gemini-imagen-sim', modelId: 'imagen-3',
            status: 'Pending', requestType: 'Panel', promptTemplateId: 'template-panel-standard',
            styleId, personaIds: personaIds || [], coverMode: false, retryCount: 0,
            outputAssetIds: [], createdAt: new Date().toISOString()
        };
        const panelRequest = {
            id: requestId, projectId, panelTitle, beatSummary, educationalFocus: 'Science Vocabulary Integration',
            visualSummary: 'Detailed illustrated scene supporting the story beat.', settingDescription: 'Classroom / Outdoor setting',
            personaIds: personaIds || [], styleId, languageHandlingMode: languageHandlingMode || 'original',
            promptSafeDescription: `Generated scene for ${panelTitle}`, generationState: 'Pending',
            selectedAssetId: null, variantAssetIds: [], createdAt: new Date().toISOString()
        };
        if (!isDatabaseConnected()) {
            memoryDb.image_generation_jobs.push(job);
            memoryDb.panel_generation_requests.push(panelRequest);
        } else {
            try {
                const pool = getDbPool();
                await pool.query(
                    `INSERT INTO image_generation_jobs (id, projectId, workflowType, providerId, modelId, status, requestType, promptTemplateId, styleId, personaIds, coverMode, retryCount, outputAssetIds)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                    [job.id, job.projectId, job.workflowType, job.providerId, job.modelId, job.status, job.requestType, job.promptTemplateId, job.styleId, JSON.stringify(job.personaIds), job.coverMode, job.retryCount, JSON.stringify(job.outputAssetIds)]
                );
                await pool.query(
                    `INSERT INTO panel_generation_requests (id, projectId, panelTitle, beatSummary, educationalFocus, visualSummary, settingDescription, personaIds, styleId, languageHandlingMode, promptSafeDescription, generationState, selectedAssetId, variantAssetIds)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
                    [panelRequest.id, panelRequest.projectId, panelRequest.panelTitle, panelRequest.beatSummary, panelRequest.educationalFocus, panelRequest.visualSummary, panelRequest.settingDescription, JSON.stringify(panelRequest.personaIds), panelRequest.styleId, panelRequest.languageHandlingMode, panelRequest.promptSafeDescription, panelRequest.generationState, panelRequest.selectedAssetId, JSON.stringify(panelRequest.variantAssetIds)]
                );
            } catch (e: any) {
                console.warn('[generate-panel/async] DB insert failed; falling back to memoryDb:', e.message);
                memoryDb.image_generation_jobs.push(job);
                memoryDb.panel_generation_requests.push(panelRequest);
            }
        }
        const id = await enqueueGenerationJob({ kind: 'panel', jobId, requestId, assetId, projectId, payload: { panelTitle, beatSummary, styleId, personaIds, languageHandlingMode } });
        return res.json({ success: true, jobId, requestId, assetId, status: 'pending', queueJobId: id });
    });

    app.post('/api/image/generate-cover/async', async (req, res): Promise<any> => {
        const { projectId, title, subtitle, styleId, personaIds } = req.body;
        if (!projectId || !title) {
            return res.status(400).json({ error: 'Missing projectId or title' });
        }
        const jobId = crypto.randomUUID();
        const requestId = crypto.randomUUID();
        const assetId = crypto.randomUUID();
        const job = {
            id: jobId, projectId, workflowType: 'Cover', providerId: 'gemini-imagen-sim', modelId: 'imagen-3',
            status: 'Pending', requestType: 'Cover', promptTemplateId: 'template-cover-standard',
            styleId, personaIds: personaIds || [], coverMode: true, retryCount: 0,
            outputAssetIds: [], createdAt: new Date().toISOString()
        };
        const coverRequest = {
            id: requestId, projectId, title, subtitle, educationalFocus: 'Science Cover Topic',
            personaIds: personaIds || [], styleId, visualSummary: 'Atmospheric front cover layout.',
            promptSafeDescription: `Generated cover artwork for ${title}`, generationState: 'Pending',
            selectedAssetId: null, variantAssetIds: [], createdAt: new Date().toISOString()
        };
        if (!isDatabaseConnected()) {
            memoryDb.image_generation_jobs.push(job);
            memoryDb.cover_generation_requests.push(coverRequest);
        } else {
            try {
                const pool = getDbPool();
                await pool.query(
                    `INSERT INTO image_generation_jobs (id, projectId, workflowType, providerId, modelId, status, requestType, promptTemplateId, styleId, personaIds, coverMode, retryCount, outputAssetIds)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
                    [job.id, job.projectId, job.workflowType, job.providerId, job.modelId, job.status, job.requestType, job.promptTemplateId, job.styleId, JSON.stringify(job.personaIds), job.coverMode, job.retryCount, JSON.stringify(job.outputAssetIds)]
                );
                await pool.query(
                    `INSERT INTO cover_generation_requests (id, projectId, title, subtitle, educationalFocus, personaIds, styleId, visualSummary, promptSafeDescription, generationState, selectedAssetId, variantAssetIds)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                    [coverRequest.id, coverRequest.projectId, coverRequest.title, coverRequest.subtitle, coverRequest.educationalFocus, JSON.stringify(coverRequest.personaIds), coverRequest.styleId, coverRequest.visualSummary, coverRequest.promptSafeDescription, coverRequest.generationState, coverRequest.selectedAssetId, JSON.stringify(coverRequest.variantAssetIds)]
                );
            } catch (e: any) {
                console.warn('[generate-cover/async] DB insert failed; falling back to memoryDb:', e.message);
                memoryDb.image_generation_jobs.push(job);
                memoryDb.cover_generation_requests.push(coverRequest);
            }
        }
        const id = await enqueueGenerationJob({ kind: 'cover', jobId, requestId, assetId, projectId, payload: { title, subtitle, styleId, personaIds } });
        return res.json({ success: true, jobId, requestId, assetId, status: 'pending', queueJobId: id });
    });

    app.post('/api/narration/generate-audio/async', async (req, res): Promise<any> => {
        const { text, voiceId, projectId, parentContentId } = req.body;
        if (!text) {
            return res.status(400).json({ error: 'Missing text' });
        }
        const jobId = crypto.randomUUID();
        const unitId = crypto.randomUUID();
        const assetId = crypto.randomUUID();
        const job = {
            id: jobId, projectId: projectId || 'current-project', providerId: 'elevenlabs-voice-sim',
            modelId: 'eleven_monolingual_v1', workflowId: 'workflow-audio-standard', voiceId: voiceId || 'voice-narrator-1',
            languageCode: 'en-US', narrationMode: 'narrator-only', pacingMode: 'standard',
            status: 'Pending', retryCount: 0, resultBindingIds: [], createdAt: new Date().toISOString()
        };
        if (!isDatabaseConnected()) {
            memoryDb.narration_jobs.push(job);
        } else {
            try {
                const pool = getDbPool();
                await pool.query(
                    `INSERT INTO narration_jobs (id, projectId, providerId, modelId, workflowId, voiceId, languageCode, narrationMode, pacingMode, status, retryCount, resultBindingIds)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                    [job.id, job.projectId, job.providerId, job.modelId, job.workflowId, job.voiceId, job.languageCode, job.narrationMode, job.pacingMode, job.status, job.retryCount, JSON.stringify(job.resultBindingIds)]
                );
            } catch (e: any) {
                console.warn('[generate-audio/async] DB insert failed; falling back to memoryDb:', e.message);
                memoryDb.narration_jobs.push(job);
            }
        }
        const id = await enqueueGenerationJob({ kind: 'audio', jobId, requestId: unitId, assetId, projectId, payload: { text, voiceId, projectId, parentContentId } });
        return res.json({ success: true, jobId, unitId, assetId, status: 'pending', queueJobId: id });
    });

    app.get('/api/image/jobs/:id', async (req, res): Promise<any> => {
        const status = await getGenerationJobStatus(req.params.id);
        if (!status) return res.status(404).json({ error: 'Job not found' });
        return res.json(status);
    });

    app.get('/api/narration/jobs/:id', async (req, res): Promise<any> => {
        const status = await getGenerationJobStatus(req.params.id);
        if (!status) return res.status(404).json({ error: 'Job not found' });
        return res.json(status);
    });

    
    // Admin CRUD endpoints for Styles




    // Admin CRUD endpoints for Prompt Templates








    

    app.get('/api/categories', async (req, res): Promise<any> => {
        if (!isDatabaseConnected()) {
            return res.json((memoryDb.content_categories || DEFAULT_CATEGORIES).filter((c: any) => c.is_active !== false));
        }
        const pool = getDbPool();
        if (pool) {
            try {
                const result = await pool.query(`SELECT * FROM content_categories WHERE is_active = true ORDER BY created_at DESC`);
                if (result.rows && result.rows.length > 0) {
                    return res.json(result.rows);
                }
            } catch(e) { }
        }
        return res.json(DEFAULT_CATEGORIES.filter(c => c.is_active !== false));
    });

    



    // SaaS Analytics stats


    // Setup Vite middleware / client delivery
    if (!isProductionMode) {
        console.info("🛠️ [Setup] Server starting in DEVELOPMENT Mode. Initializing Vite dev server middleware...");
        try {
            const viteModule = await Function('return import("vite")')();
            const { createServer: createViteServer } = viteModule;
            const vite = await createViteServer({
                server: { middlewareMode: true },
                appType: 'spa'
            });
            app.use(vite.middlewares);
        } catch (viteImportErr: any) {
            console.error("🚨 Failed to dynamically load Vite in dev mode:", viteImportErr.message || viteImportErr);
            console.info("🩹 Fallback Action: Attuning to production-grade asset delivery to prevent startup crash.");
            let distPath = path.join(process.cwd(), 'dist');
            if (!fs.existsSync(path.join(distPath, 'index.html')) && fs.existsSync(path.join(_dirname, 'index.html'))) {
                distPath = _dirname;
            }
            if (fs.existsSync(path.join(distPath, 'index.html'))) {
                console.info(`📂 Serving static files from verified directory: "${distPath}"`);
                app.use(express.static(distPath));
                app.use((req, res) => {
                    res.sendFile(path.join(distPath, 'index.html'));
                });
            } else {
                console.error("🚨 Fallback failed: 'dist/index.html' not found under either directory path.");
                throw viteImportErr;
            }
        }
    } else {
        console.info("🌐 [Setup] Server starting in PRODUCTION Mode. Serving compiled static assets...");
        let distPath = path.join(process.cwd(), 'dist');
        
        // Dynamic fallback matching compile location inside 'dist' folder
        if (!fs.existsSync(path.join(distPath, 'index.html'))) {
            if (fs.existsSync(path.join(_dirname, 'index.html'))) {
                distPath = _dirname;
            }
        }

        if (fs.existsSync(path.join(distPath, 'index.html'))) {
            console.info(`📂 Serving static files from verified directory: "${distPath}"`);
            app.use(express.static(distPath));
            app.use((req, res) => {
                res.sendFile(path.join(distPath, 'index.html'));
            });
        } else {
            console.error(`🚨 CRITICAL ERROR: 'dist/index.html' not found under root "${process.cwd()}" or location "${_dirname}". Starting a safe fallback response to ensure health checks pass.`);
            app.use((req, res) => {
                res.status(500).send(`
                    <html>
                        <head>
                            <title>Configuration or Deployment Error</title>
                            <style>body { font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc; line-height: 1.6; max-width: 600px; margin: 0 auto; }</style>
                        </head>
                        <body>
                            <h2>🚨 Build / Deployment Configuration Notice</h2>
                            <p>Express server is active and listening on port ${port}, but compiled frontend files are missing.</p>
                            <p><strong>Diagnosis:</strong> The 'dist' front-end directory or 'dist/index.html' was not found.</p>
                            <p><strong>Solution:</strong> Ensure that <code>npm run build</code> runs as part of your deployment build phase so the Vite client is compiled.</p>
                        </body>
                    </html>
                `);
            });
        }
    }

    
    // --- ADMIN SUPERCHARGE ROUTES ---

    // Token Management API

    // Content Moderation API - Resolve

    // Content Moderation API - Delete Content

    // Webhook & Error Logs API


    // Global Characters API



    // =========================================================================

    // Task 1.5: Global error handler
    app.use(errorTracker.errorHandler.bind(errorTracker));

    // Start generation worker (BullMQ if REDIS_URL is set, otherwise in-memory handlers are already registered)
    try {
        await startGenerationWorker();
    } catch (e: any) {
        console.warn('[Queue] Could not start generation worker:', e.message);
    }

    return app;
}

let configuredAppPromise: Promise<express.Express> | null = null;
export function getApp(): Promise<express.Express> {
    if (!configuredAppPromise) {
        configuredAppPromise = configureApp(app);
    }
    return configuredAppPromise;
}

if (!process.env.VERCEL) {
    getApp().then((configuredApp) => {
        let port = process.env.PORT ? parseInt(process.env.PORT) : 3001;
        if (process.env.PORT) {
            try {
                const cleanedPortStr = process.env.PORT.toString().replace(/['"]/g, '').trim();
                const parsedPort = parseInt(cleanedPortStr, 10);
                if (!isNaN(parsedPort) && parsedPort > 0) {
                    port = parsedPort;
                }
            } catch {}
        }

        try {
            const serverInstance = configuredApp.listen(port, "0.0.0.0", () => {
                console.log(`🌐 Resilient Express Server listening on http://0.0.0.0:${port} (Vite port context: ${process.env.PORT || 'none (default 3001)'})`);
            });

            serverInstance.on('error', (err: any) => {
                console.error("🚨 Resilient Server binding error event:", err);
                if (err.code === 'EADDRINUSE') {
                    console.error(`💡 HINT: Host port ${port} is already in use by another active process. Check system metrics.`);
                }
            });

            process.on('SIGTERM', async () => {
                console.log('[Server] SIGTERM received; closing generation worker/queue...');
                await closeGenerationQueue();
                serverInstance.close(() => process.exit(0));
            });
            process.on('SIGINT', async () => {
                console.log('[Server] SIGINT received; closing generation worker/queue...');
                await closeGenerationQueue();
                serverInstance.close(() => process.exit(0));
            });
        } catch (listenError: any) {
            console.error("🚨 CRITICAL: Synchronous error during app.listen():", listenError.message || listenError);
            process.exit(1);
        }
    }).catch((err) => {
        console.error("🚨 CRITICAL ERROR DURING startServer():", err);
        process.exit(1);
    });
}

export { app };
export default app;
