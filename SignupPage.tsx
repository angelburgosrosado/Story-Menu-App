import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ageInThisTab, BirthDate, birthDateOf, CHECK_DATE, NOT_BORN, rememberAge, TOO_YOUNG } from './AgeCheck';
import { isAdult } from './ageRule';
import { AuthPage, FormProblem, WithGoogle } from './AuthPage';
import { FREE_TOKENS } from './checkoutPrices';
import { ConfirmEmail } from './ConfirmEmail';
import { signInWithGoogle, signUpWithEmail } from './signIn';

interface SignupPageProps {
  onSuccess: () => void;
  onSwitchToLogin: () => void;
}

export const SignupPage: React.FC<SignupPageProps> = ({ onSuccess, onSwitchToLogin }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [made, setMade] = useState('');
  const [born, setBorn] = useState(NOT_BORN);
  const [tooYoung, setTooYoung] = useState(ageInThisTab() === false);

  /** Goes on with the date of birth of an adult. Nothing is sent for anyone else. */
  const asAdult = (signUp: (birthDate: string) => Promise<unknown>) => {
    const birthDate = birthDateOf(born), adult = isAdult(birthDate);
    if (adult === null) return setError(CHECK_DATE);
    rememberAge(adult);
    if (!adult) return setTooYoung(true);
    void attempt(() => signUp(birthDate));
  };

  const attempt = async (signUp: () => Promise<unknown>) => {
    setError('');
    setLoading(true);
    try {
      await signUp();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  if (made) return (
    <AuthPage title={t('confirm.title', 'Check your email')} intro={t('confirm.intro', 'Your account is ready. Confirm your email address to get your {{count}} free tokens.', { count: FREE_TOKENS })}>
      <ConfirmEmail email={made} onDone={onSuccess} />
      <button type="button" className="link" onClick={onSuccess}>{t('confirm.later', 'Do this later')}</button>
    </AuthPage>
  );

  if (tooYoung) return <AuthPage title="You can’t sign up yet" intro={TOO_YOUNG}>{null}</AuthPage>;

  return (
    <AuthPage title={t('signup.auto3', 'Create your account')} intro={t('signup.auto4', 'Confirm your email and you get 100 free tokens, enough for your first story, with its pictures.')}>
      <form onSubmit={e => { e.preventDefault(); asAdult(async birthDate => { const account = await signUpWithEmail(name, email, password, birthDate); if (account.freeTokensWaiting) setMade(account.email); else onSuccess(); }); }}>
        <BirthDate value={born} onChange={setBorn} />
        <label className="field">{t('signup.auto5', 'Name')}
          <input type="text" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} />
        </label>
        <label className="field">{t('signup.auto6', 'Email address')}
          <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <div className="password">
          <label className="field">{t('signup.auto7', 'Password')}
            <input type="password" autoComplete="new-password" required minLength={8} aria-describedby="password-hint" value={password} onChange={e => setPassword(e.target.value)} />
          </label>
          <span id="password-hint" className="hint">{t('reset.newIntro', 'Use at least 8 characters.')}</span>
        </div>
        {error && <FormProblem>{error}</FormProblem>}
        <button type="submit" className="btn main big" disabled={loading}>{t('signup.submitBtn', 'Create account')}</button>
        <WithGoogle onClick={() => asAdult(birthDate => signInWithGoogle('studio', birthDate))} disabled={loading} />
        <p className="hint">By creating an account, also with Google, you agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a> and say you have read the <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</p>
      </form>
      <p>{t('signup.haveAccount', 'Already have an account?')} <button type="button" className="link" onClick={onSwitchToLogin}>{t('signup.logIn', 'Sign in')}</button></p>
    </AuthPage>
  );
};
