/** Who is signed in, for the new Studio. Keeps the record the homepage and menu read in step. */
import { useEffect, useState } from 'react';
import { deleteAccount as deleteAtServer, SignedInAccount, onAccountChange } from '../signIn';
import { closeAll, eraseHere, setUser, syncAll } from './session';

const RECORD = 'infinite_heroes_creator';
export interface Account { id: string; name: string; email: string; tokens: number; plan: string; hasPassword: boolean; /** A new account that gets its free tokens once its address is confirmed */ confirm: boolean; /** 'needed' until they have said when they were born, and the Studio stays closed for 'under18' */ age: 'ok' | 'needed' | 'under18' }

const remember = (account: SignedInAccount) => localStorage.setItem(RECORD, JSON.stringify(account));

/** undefined while it is not known yet, null when nobody is signed in */
export const useAccount = (): Account | null | undefined => {
    const [account, setAccount] = useState<Account | null | undefined>(undefined);
    useEffect(() => {
        let last: string | null = null;
        return onAccountChange(user => {
            if (last && last !== user?.id) closeAll();
            last = user?.id ?? null;
            if (user) remember(user); else localStorage.removeItem(RECORD);
            setUser(last);
            const now = user ? { id: user.id, name: user.displayName || user.email || 'Your account', email: user.email, hasPassword: user.hasPassword !== false, confirm: !!user.freeTokensWaiting, age: user.ageCheck || 'needed' as const, tokens: user.tokenBalance, plan: user.tier } : null;
            // The balance is asked for often. The same answer is not a change, so nothing that waits for one runs again.
            setAccount(before => JSON.stringify(before) === JSON.stringify(now) ? before : now);
        });
    }, []);
    return account;
};

/** Deletes the account, and what this browser keeps of it. Nothing may be saved to it on the way out. */
export async function deleteAccount(account: Account, typed: string): Promise<void> {
    setUser(null);
    try {
        await syncAll(); // waits for what is being sent right now
        await deleteAtServer(typed, () => eraseHere(account.id).catch(() => undefined));
    } catch (error) { setUser(account.id); throw error; }
}

export { refreshAccount, signOut } from '../signIn';
