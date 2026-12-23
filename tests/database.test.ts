/** Which database address the app uses */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { Pool } = vi.hoisted(() => ({ Pool: vi.fn(function (this: any, options: any) { this.options = options; }) }));
vi.mock('pg', () => ({ default: { Pool }, Pool }));
import { databaseUrl, getDbPool, isDatabaseConnected, resetConnectionState } from '../db';

const names = ['DATABASE_URL', 'DATABASE_URL_UNPOOLED'] as const;
const saved = names.map(name => process.env[name]);
beforeEach(async () => { await resetConnectionState().catch(() => undefined); Pool.mockClear(); names.forEach(name => delete process.env[name]); });
afterEach(() => names.forEach((name, i) => { if (saved[i] === undefined) delete process.env[name]; else process.env[name] = saved[i]; }));

describe('the database address', () => {
    it('is DATABASE_URL, opened once', () => {
        process.env.DATABASE_URL = 'postgres://me@app/db';
        process.env.DATABASE_URL_UNPOOLED = 'postgres://me@direct/db';
        expect(getDbPool()).toBe(getDbPool());
        expect(Pool).toHaveBeenCalledTimes(1);
        expect(Pool.mock.calls[0][0].connectionString).toBe('postgres://me@app/db');
    });
    it.each(['None', '', 'postgresql://<username>:<password>@host/db'])('is the direct one when DATABASE_URL is %j', (value) => {
        process.env.DATABASE_URL = value;
        process.env.DATABASE_URL_UNPOOLED = '"postgresql://me@direct/db"';
        expect(databaseUrl()).toBe('postgresql://me@direct/db');
    });
    it('is missing when neither is set', () => {
        expect([getDbPool(), isDatabaseConnected()]).toEqual([null, false]);
    });
});
