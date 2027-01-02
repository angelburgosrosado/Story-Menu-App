/** The admin sandbox: what today's Studio asks the AI services, tried out with one service or several. Nothing is saved. */
import { RequestHandler, Router } from 'express';
import { AiProvider, CallContext, Capability, Choice, chooseProvider, drawPicture, listProviders, toDataUrl, Usage, writeJson } from '../ai';
import { checkPeopleRules, sceneCheck } from '../ai/realPeople';
import { drawingTest, writingTest } from '../ai/sandbox';
import { bad } from '../ai/story';
import { costOf } from '../pricingIntelligence';

interface Tools {
    requireAdmin: RequestHandler;
    limiter: RequestHandler;
    aiHandler: (name: string, run: (req: any, res: any) => Promise<any>) => RequestHandler;
    chargeFor: (req: any, capability: Capability, choice: Choice, ctx: CallContext, size: number) => Promise<AiProvider>;
    logged: <T extends { model: string; usage: Usage }>(req: any, result: T) => T;
    aiContext: (req: any) => CallContext;
}

/** A test says which service it is for. Falling back to another one would compare it with itself. */
const serviceOf = (body: any): string => {
    if (typeof body.provider !== 'string' || !body.provider) throw bad('Choose a service.');
    return body.provider;
};

export const createSandboxRouter = ({ requireAdmin, limiter, aiHandler, chargeFor, logged, aiContext }: Tools): Router => {
    const router = Router();

    router.get('/sandbox-services', requireAdmin, (req, res) => {
        const ctx = aiContext(req), all = listProviders(ctx);
        const withModels = (capability: 'text' | 'image') => all[capability].filter(p => p.configured).map(({ id, name, default: first, minorsPhotos }) => {
            const model = chooseProvider(capability, { provider: id }, ctx).model(capability, ctx);
            return { id, name, model, default: first, childPhotos: !!minorsPhotos?.allowed, ...(capability === 'image' && { cost: costOf(model, { tokensIn: 0, tokensOut: 0 }) }) };
        });
        res.json({ text: withModels('text'), image: withModels('image') });
    });

    // Only puts the words together. No service is asked, so it costs nothing.
    router.post('/sandbox-words', requireAdmin, aiHandler('Showing the instructions', async (req, res) => {
        if (req.body.job === 'write') {
            const { instructions, added, request } = writingTest(req.body);
            return res.json({ instructions, added, form: request.schema, pictures: [] });
        }
        const { instructions, added, request } = drawingTest(req.body);
        return res.json({ instructions, added, pictures: (request.references || []).map(r => r.label) });
    }));

    router.post('/sandbox-write', requireAdmin, limiter, aiHandler('Writing the test', async (req, res) => {
        const { request, people, tidy } = writingTest(req.body);
        const [choice, ctx, start] = [{ provider: serviceOf(req.body) }, aiContext(req), Date.now()];
        await chargeFor(req, 'text', choice, ctx, req.body.format === 'comic' ? 5000 : 10000);
        const { value, provider, model, usage } = logged(req, await writeJson<any>(request, choice, ctx));
        checkPeopleRules(value, people);
        return res.json({ result: tidy(value), provider, model, seconds: (Date.now() - start) / 1000, cost: costOf(model, usage), tokens: req.charged?.tokens ?? 0 });
    }));

    router.post('/sandbox-draw', requireAdmin, limiter, aiHandler('Drawing the test', async (req, res) => {
        const { request, people, containsMinors, described } = drawingTest(req.body);
        const [choice, ctx] = [{ provider: serviceOf(req.body), containsMinors }, aiContext(req)];
        await chargeFor(req, 'image', choice, ctx, 1);
        let cost = 0;
        if (people.length) {
            const check = logged(req, await writeJson(sceneCheck(described, people), {}, ctx));
            cost += costOf(check.model, check.usage);
            checkPeopleRules(check.value, people);
        }
        const start = Date.now();
        const { picture, provider, model, usage } = logged(req, await drawPicture(request, choice, ctx));
        return res.json({ imageUrl: toDataUrl(picture), provider, model, seconds: (Date.now() - start) / 1000, cost: cost + costOf(model, usage), tokens: req.charged?.tokens ?? 0 });
    }));

    return router;
};
