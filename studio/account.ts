/** Who is signed in, for the new Studio. Keeps the record the homepage and menu read in step. */
import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signOutUser } from '../firebase';
import { closeAll, setUser } from './session';

const RECORD = 'infinite_heroes_creator';
export interface Account { id: string; name: string }

const remember = (user: { uid: string; email: string | null; displayName: string | null }) => {
    let known: any = {};
    try { known = JSON.parse(localStorage.getItem(RECORD) || '{}') || {}; } catch { /* unreadable, so it is written again */ }
    if (known.id !== user.uid) known = { tier: 'Free', role: 'Creator' };
    localStorage.setItem(RECORD, JSON.stringify({ ...known, id: user.uid, email: user.email || '', displayName: user.displayName || '' }));
};

/** undefined while it is not known yet, null when nobody is signed in */
export const useAccount = (): Account | null | undefined => {
    const [account, setAccount] = useState<Account | null | undefined>(undefined);
    useEffect(() => {
        let last: string | null = null;
        return onAuthStateChanged(auth, user => {
            if (last && last !== user?.uid) closeAll();
            last = user?.uid ?? null;
            if (user) remember(user); else localStorage.removeItem(RECORD);
            setUser(last);
            setAccount(user ? { id: user.uid, name: user.displayName || user.email || 'Your account' } : null);
        });
    }, []);
    return account;
};

export const signOut = () => signOutUser();
