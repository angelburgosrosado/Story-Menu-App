import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthPage, FormProblem, WithGoogle } from './AuthPage';
import { signInFailure, signInWithEmail, signInWithGoogle } from './signIn';

interface LoginPageProps {
  onSuccess: () => void;
  onSwitchToSignup: () => void;
  onForgotPassword: (email: string) => void;
  /** Good news to show above the form, such as a changed password */
  notice?: string;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onSwitchToSignup, onForgotPassword, notice }) => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(signInFailure());

  const attempt = async (signIn: () => Promise<unknown>, done?: () => void) => {
    setError('');
    setLoading(true);
    try {
      await signIn();
      done?.();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthPage title={t('login.auto3', 'Welcome back')}>
      {notice && <div role="status" className="notice">{notice}</div>}
      <form onSubmit={e => { e.preventDefault(); void attempt(() => signInWithEmail(email, password), onSuccess); }}>
        <label className="field">{t('signup.auto6', 'Email address')}
          <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <div className="password">
          <label className="field">{t('signup.auto7', 'Password')}
            <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          <button type="button" className="link" onClick={() => onForgotPassword(email)}>{t('login.forgot', 'Forgot password?')}</button>
        </div>
        {error && <FormProblem>{error}</FormProblem>}
        <button type="submit" className="btn main big" disabled={loading}>{t('login.submitBtn', 'Sign in')}</button>
        <WithGoogle onClick={() => void attempt(() => signInWithGoogle('studio'))} disabled={loading} />
      </form>
      <p>{t('login.noAccount', 'New here?')} <button type="button" className="link" onClick={onSwitchToSignup}>{t('login.signUp', 'Create a free account')}</button></p>
    </AuthPage>
  );
};
