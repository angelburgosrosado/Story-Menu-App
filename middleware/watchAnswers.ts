/** Reports every answer that says the server failed (500 and up). */
import { waitUntil } from '@vercel/functions';
import { reportProblem, tidyPath } from '../alerts';

export function watchAnswers(req: any, res: any, next: any) {
    const json = res.json.bind(res);
    res.json = (body: any) => {
        if (res.statusCode >= 500) res.locals.problem ||= body?.error;
        return json(body);
    };
    // Vercel may stop the server once an answer is sent, unless it was asked beforehand to wait
    waitUntil(new Promise<void>(done => {
        res.on('finish', async () => {
            const status = res.statusCode;
            if (status >= 500) {
                const said = typeof res.locals.problem === 'string' ? res.locals.problem : `It answered with error ${status}`;
                // Another company being slow for a moment is not worth an email
                await reportProblem({ what: said, where: `${req.method} ${tidyPath(req.originalUrl)}`, emailAfter: status === 504 ? 3 : 1 });
            }
            done();
        });
        res.on('close', () => { if (!res.writableFinished) done(); });
    }));
    next();
}
