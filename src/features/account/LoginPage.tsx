import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Button,
  Divider,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { LockClosedRegular, MailRegular, PersonAddRegular, ArrowEnterRegular } from '@fluentui/react-icons';
import { useAuth } from '../../app/AuthProvider';
import { errorMessage } from '../../api/errors';
import { AuthLayout } from './AuthLayout';
import { emailError, passwordError } from './validation';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

export function LoginPage() {
  const styles = useStyles();
  const navigate = useNavigate();
  const location = useLocation();
  const { status, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const from = (location.state as { from?: string } | null)?.from ?? '/sites';
  if (status === 'signed-in') return <Navigate to={from} replace />;

  const emailMsg = submitted ? emailError(email) : undefined;
  const passwordMsg = submitted ? passwordError(password) : undefined;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setError(undefined);
    if (emailError(email) || passwordError(password)) return;
    setBusy(true);
    try {
      await signIn({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back. Pick up where you left off with your business sites.">
      <form className={styles.form} onSubmit={submit} noValidate>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <Field label="Email" required validationState={emailMsg ? 'error' : 'none'} validationMessage={emailMsg}>
          <Input type="email" autoComplete="email" contentBefore={<MailRegular />} value={email} onChange={(_, d) => setEmail(d.value)} />
        </Field>
        <Field label="Password" required validationState={passwordMsg ? 'error' : 'none'} validationMessage={passwordMsg}>
          <Input
            type="password"
            autoComplete="current-password"
            contentBefore={<LockClosedRegular />}
            value={password}
            onChange={(_, d) => setPassword(d.value)}
          />
        </Field>
        <Button type="submit" appearance="primary" size="large" disabled={busy} icon={busy ? <Spinner size="tiny" /> : <ArrowEnterRegular />}>
          Sign in to Sprout Sites
        </Button>
      </form>
      <Divider>New to Sprout Sites?</Divider>
      <Button size="large" icon={<PersonAddRegular />} onClick={() => navigate('/create-account')}>
        Create account
      </Button>
    </AuthLayout>
  );
}
