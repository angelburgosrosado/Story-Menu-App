import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { requestPasswordReset, resetLinkFailure, resetPassword } from './signIn';

const INPUT = 'w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all';
const SUBMIT = 'w-full py-4 rounded-xl font-bold text-lg bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 hover:from-indigo-500 hover:via-purple-500 hover:to-pink-400 text-white transition-all disabled:opacity-50';
const LABEL = 'block text-sm font-medium text-gray-300 ml-1 mb-1';
const LINK = 'text-purple-400 font-semibold hover:text-purple-300 transition-colors';

const Card = ({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) => (
  <div className="min-h-screen w-full bg-slate-950 flex items-center justify-center p-8 font-sans text-white">
    <div className="w-full max-w-md space-y-8">
      <div>
        <h2 className="text-3xl font-bold mb-2">{title}</h2>
        <p className="text-gray-400">{intro}</p>
      </div>
      {children}
    </div>
  </div>
);

const Problem = ({ children }: { children: React.ReactNode }) => (
  <div role="alert" className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg">{children}</div>
);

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
    <Card title={t('reset.forgotTitle', 'Forgot your password?')} intro={t('reset.forgotIntro', 'Enter your email and we will send you a link to choose a new one.')}>
      <form onSubmit={send} className="space-y-5">
        <div>
          <label htmlFor="reset-email" className={LABEL}>{t('reset.email', 'Email address')}</label>
          <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={INPUT} placeholder="alex@example.com" />
        </div>
        {error && <Problem>{error}</Problem>}
        {sentTo && (
          <div role="status" className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-sm rounded-lg">
            {t('reset.sent', 'If {{email}} has an account, a reset link is on its way. It works for one hour. Check your spam folder if you do not see it.', { email: sentTo, interpolation: { escapeValue: false } })}
          </div>
        )}
        <button type="submit" disabled={loading} className={SUBMIT}>
          {sentTo ? t('reset.sendAgain', 'Send it again') : t('reset.send', 'Send reset link')}
        </button>
      </form>
      <button type="button" onClick={onBack} className={`flex items-center gap-2 text-sm ${LINK}`}>
        <ArrowLeft size={16} /> {t('reset.back', 'Back to sign in')}
      </button>
    </Card>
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
    <Card title={t('reset.newTitle', 'Choose a new password')} intro={t('reset.newIntro', 'Use at least 8 characters.')}>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label htmlFor="new-password" className={LABEL}>{t('reset.new', 'New password')}</label>
          <input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="repeat-password" className={LABEL}>{t('reset.repeat', 'Repeat new password')}</label>
          <input id="repeat-password" type="password" autoComplete="new-password" required minLength={8} value={repeated} onChange={e => setRepeated(e.target.value)} className={INPUT} />
        </div>
        {error && <Problem>{error}</Problem>}
        <button type="submit" disabled={loading} className={SUBMIT}>{t('reset.save', 'Save new password')}</button>
      </form>
      <button type="button" onClick={onAskAgain} className={`text-sm ${LINK}`}>{t('reset.askAgain', 'Get a new link')}</button>
    </Card>
  );
};
