/** Who is signed in, for the new Studio. Keeps the record the homepage and menu read in step. */
import { useEffect, useState } from 'react';
import { SignedInAccount, onAccountChange } from '../signIn';
import { closeAll, setUser } from './session';

const RECORD = 'infinite_heroes_creator';
export interface Account { id: string; name: string; tokens: number; plan: string }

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
            setAccount(user ? { id: user.id, name: user.displayName || user.email || 'Your account', tokens: user.tokenBalance, plan: user.tier } : null);
        });
    }, []);
    return account;
};

export { refreshAccount, signOut } from '../signIn';
