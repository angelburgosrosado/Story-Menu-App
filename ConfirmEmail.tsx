/** Emails a code and takes it back, to show that an address belongs to whoever is signed in. */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmEmail, refreshAccount, sendEmailCode } from './signIn';

/** Sends the first code when it appears */
export const ConfirmEmail: React.FC<{ email: string; onDone: () => void }> = ({ email, onDone }) => {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);

  const run = async (work: () => Promise<unknown>) => {
    setError('');
    setBusy(true);
    try {
      await work();
    } catch (err: any) {
      setError(err.message);
      // Confirmed in another tab: the page catches up
      if (err.code === 'ALREADY_CONFIRMED') void refreshAccount();
    }
    setBusy(false);
  };
  const send = () => run(async () => { setSent(false); await sendEmailCode(); setSent(true); });
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void send();
  }, []);

  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); void run(async () => { await confirmEmail(code); onDone(); }); }}>
      <p role="status">{sent
        ? t('confirm.sent', 'We sent a code to {{email}}. It works for a few minutes. Look in your spam folder if you do not see it.', { email, interpolation: { escapeValue: false } })
        : busy && t('confirm.sending', 'Sending a code to {{email}}', { email, interpolation: { escapeValue: false } })}</p>
      <label className="field">{t('confirm.code', 'Code from the email')}
        <input type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} value={code} onChange={e => setCode(e.target.value)} />
      </label>
      {error && <div role="alert" className="notice">{error}</div>}
      <div className="buttons">
        <button type="submit" className="btn main" disabled={busy || !code.trim()}>{t('confirm.submit', 'Confirm email')}</button>
        <button type="button" className="link" disabled={busy} onClick={() => void send()}>{t('confirm.again', 'Send a new code')}</button>
      </div>
    </form>
  );
};
