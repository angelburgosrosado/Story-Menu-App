/** The plans and token packs, opened over the earlier Studio. The page itself is the new Studio's. */
import './studio/studio.css';
import React, { useEffect, useRef } from 'react';
import { useAccount } from './studio/account';
import { Plans } from './studio/Plans';

export const CheckoutModal: React.FC<{ onClose: () => void; signIn: () => void }> = ({ onClose, signIn }) => {
    const account = useAccount();
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => { dialog.current?.showModal(); }, []);
    return (
        <dialog ref={dialog} className="studio plans-dialog" aria-label="Plans and tokens" onClose={onClose}>
            <button type="button" className="btn" onClick={onClose}>Close</button>
            {account !== undefined && <Plans account={account} signIn={signIn} />}
        </dialog>
    );
};
