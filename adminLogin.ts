/**
 * Module Name: Admin Login
 * Purpose: Checks the admin password kept in the hosting settings, and refuses the retired built-in password
 * Version: 1.0
 * Date: 2026-12-23
 * Phase: Phase 6 - Production Launch Stability
 * What changed in this revision: Created to replace the admin password that was written in the public code.
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

const MIN_PASSWORD_LENGTH = 12;

// SHA-256 of the password once published in this repository. Accounts created with it may still exist in a database.
const RETIRED_PASSWORD_SHA256 = 'd1963dc7f323921112832712c66df9de811c3939b288796feef9aaee7d78b37d';

const sha256 = (text: string): Buffer => crypto.createHash('sha256').update(text).digest();

export const isRetiredPassword = (password: string): boolean => sha256(password).toString('hex') === RETIRED_PASSWORD_SHA256;

/** True when the caller is listed in ADMIN_EMAIL and gave the password set as ADMIN_LOGIN_PASSWORD. A missing setting never matches. */
export const matchesConfiguredAdmin = (username: string, password: string, env: NodeJS.ProcessEnv = process.env): boolean => {
    const configured = env.ADMIN_LOGIN_PASSWORD || '';
    if (configured.length < MIN_PASSWORD_LENGTH || isRetiredPassword(configured)) return false;
    const admins = (env.ADMIN_EMAIL || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
    return admins.includes(username.trim().toLowerCase()) && crypto.timingSafeEqual(sha256(password), sha256(configured));
};
