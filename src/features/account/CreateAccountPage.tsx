import { useState, type FormEvent } from 'react';
import { Link as RouterLink, Navigate, useNavigate } from 'react-router-dom';
import {
  Button,
  Field,
  Input,
  Link,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { LockClosedRegular, MailRegular, PersonAddRegular, PersonRegular } from '@fluentui/react-icons';
import { useAuth } from '../../app/AuthProvider';
import { errorMessage, isApiError } from '../../api/errors';
import { AuthLayout } from './AuthLayout';
import { PASSWORD_MIN, emailError, nameError, passwordError } from './validation';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  footer: { textAlign: 'center', color: tokens.colorNeutralForeground3, '& a': { color: tokens.colorBrandForegroundLink } },
});

export function CreateAccountPage() {
  const styles = useStyles();
  const navigate = useNavigate();
  const { status, createAccount } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [duplicate, setDuplicate] = useState<string>();

  if (status === 'signed-in' && !busy) return <Navigate to="/sites" replace />;

  const nameMsg = submitted ? nameError(name) : undefined;
  const emailMsg = duplicate ?? (submitted ? emailError(email) : undefined);
  const passwordMsg = submitted ? passwordError(password, { creating: true }) : undefined;
  const passwordWarning = !passwordMsg && password.length > 0 && password.length < 12;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setError(undefined);
    setNotice(undefined);
    if (nameError(name) || emailError(email) || passwordError(password, { creating: true })) return;
    setBusy(true);
    try {
      const signedIn = await createAccount({ name: name.trim(), email: email.trim(), password });
      if (signedIn) navigate('/sites', { replace: true });
      else setNotice('Your account is ready. Check your inbox to verify your email, then sign in.');
    } catch (err) {
      if (isApiError(err) && err.code === 'CONFLICT') setDuplicate(err.message);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Build, preview, and publish a website for your business.">
      <form className={styles.form} onSubmit={submit} noValidate>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {notice && (
          <MessageBar intent="success">
            <MessageBarBody>{notice}</MessageBarBody>
          </MessageBar>
        )}
        <Field label="Your name" required validationState={nameMsg ? 'error' : 'none'} validationMessage={nameMsg}>
          <Input autoComplete="name" contentBefore={<PersonRegular />} value={name} onChange={(_, d) => setName(d.value)} />
        </Field>
        <Field label="Email" required validationState={emailMsg ? 'error' : 'none'} validationMessage={emailMsg}>
          <Input
            type="email"
            autoComplete="email"
            contentBefore={<MailRegular />}
            value={email}
            onChange={(_, d) => {
              setEmail(d.value);
              setDuplicate(undefined);
            }}
          />
        </Field>
        <Field
          label="Password"
          required
          validationState={passwordMsg ? 'error' : passwordWarning ? 'warning' : 'none'}
          validationMessage={passwordMsg ?? (passwordWarning ? 'Longer passwords (12+ characters) are harder to guess.' : undefined)}
          hint={!passwordMsg && !passwordWarning ? `At least ${PASSWORD_MIN} characters.` : undefined}
        >
          <Input
            type="password"
            autoComplete="new-password"
            contentBefore={<LockClosedRegular />}
            value={password}
            onChange={(_, d) => setPassword(d.value)}
          />
        </Field>
        <Button type="submit" appearance="primary" size="large" disabled={busy} icon={busy ? <Spinner size="tiny" /> : <PersonAddRegular />}>
          Create my account
        </Button>
      </form>
      <div className={styles.footer}>
        By creating an account, you agree to our <RouterLink to="/terms">Terms</RouterLink> and confirm you’ve read our{' '}
        <RouterLink to="/privacy">Privacy policy</RouterLink>.
      </div>
      <div className={styles.footer}>
        Already have an account?{' '}
        <Link onClick={() => navigate('/login')}>Sign in</Link>
      </div>
    </AuthLayout>
  );
}
