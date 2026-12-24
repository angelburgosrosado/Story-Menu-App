import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthPage, FormProblem } from './AuthPage';
import { requestPasswordReset, resetLinkFailure, resetPassword } from './signIn';

/** Asks for the address and has a reset link sent to it */
export const ForgotPasswordPage: React.FC<{ email: string; onBack: () => void }> = ({ email: typed, onBack }) => {
  const { t } = useTranslation();
  const [email, setEmail] = useState(typed);
  const [sentTo, setSentTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(resetLinkFailure());

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSentTo('');
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSentTo(email.trim());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPage title={t('reset.forgotTitle', 'Forgot your password?')} intro={t('reset.forgotIntro', 'Enter your email and we will send you a link to choose a new one.')}>
      <form onSubmit={send}>
        <label className="field">{t('reset.email', 'Email address')}
          <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        {error && <FormProblem>{error}</FormProblem>}
        {sentTo && (
          <div role="status" className="notice">
            {t('reset.sent', 'If {{email}} has an account, a reset link is on its way. It works for one hour. Check your spam folder if you do not see it.', { email: sentTo, interpolation: { escapeValue: false } })}
          </div>
        )}
        <button type="submit" disabled={loading} className="btn main big">
          {sentTo ? t('reset.sendAgain', 'Send it again') : t('reset.send', 'Send reset link')}
        </button>
      </form>
      <button type="button" onClick={onBack} className="link">
        {t('reset.back', 'Back to sign in')}
      </button>
    </AuthPage>
  );
};

/** Opened by the link in the email: chooses the new password */
export const ResetPasswordPage: React.FC<{ onDone: () => void; onAskAgain: () => void }> = ({ onDone, onAskAgain }) => {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repeated) return setError(t('reset.mismatch', 'The two passwords do not match.'));
    setError('');
    setLoading(true);
    try {
      await resetPassword(password);
      onDone();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthPage title={t('reset.newTitle', 'Choose a new password')} intro={t('reset.newIntro', 'Use at least 8 characters.')}>
      <form onSubmit={save}>
        <label className="field">{t('reset.new', 'New password')}
          <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <label className="field">{t('reset.repeat', 'Repeat new password')}
          <input type="password" autoComplete="new-password" required minLength={8} value={repeated} onChange={e => setRepeated(e.target.value)} />
        </label>
        {error && <FormProblem>{error}</FormProblem>}
        <button type="submit" disabled={loading} className="btn main big">{t('reset.save', 'Save new password')}</button>
      </form>
      <button type="button" onClick={onAskAgain} className="link">{t('reset.askAgain', 'Get a new link')}</button>
    </AuthPage>
  );
};
