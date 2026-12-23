/** Which database the new Studio's comics go to */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { Pool } = vi.hoisted(() => ({ Pool: vi.fn(function (this: any, options: any) { this.options = options; }) }));
vi.mock('pg', () => ({ default: { Pool }, Pool }));
vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({}), FieldValue: {} }));

const names = ['DATABASE_URL', 'DATABASE_URL_UNPOOLED'] as const;
const saved = names.map(name => process.env[name]);

describe('the comics database', () => {
    beforeEach(() => { vi.resetModules(); Pool.mockClear(); names.forEach(name => delete process.env[name]); });
    afterEach(() => names.forEach((name, i) => { if (saved[i] === undefined) delete process.env[name]; else process.env[name] = saved[i]; }));

    it('is Neon on a site that keeps its accounts in Firestore, which stay there', async () => {
        process.env.DATABASE_URL_UNPOOLED = 'postgres://neon-direct';
        const { getComicsPool, getDbPool } = await import('../db');
        expect(getComicsPool().options.connectionString).toBe('postgres://neon-direct');
        expect(getComicsPool()).toBe(getComicsPool());
        expect(getDbPool().options).toBeUndefined();
        expect(Pool).toHaveBeenCalledTimes(1);
    });

    it('is the app database when DATABASE_URL is set', async () => {
        process.env.DATABASE_URL = 'postgres://app';
        process.env.DATABASE_URL_UNPOOLED = 'postgres://neon-direct';
        const { getComicsPool, getDbPool } = await import('../db');
        expect(getComicsPool()).toBe(getDbPool());
        expect(getComicsPool().options.connectionString).toBe('postgres://app');
    });

    it('is missing, not Firestore, when neither is set', async () => {
        const { getComicsPool } = await import('../db');
        expect(getComicsPool()).toBeNull();
    });
});
