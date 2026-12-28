import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Caption1,
  Card,
  CardHeader,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  SkeletonItem,
  Spinner,
  Switch,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import {
  CheckmarkRegular,
  DarkThemeRegular,
  MailRegular,
  PersonRegular,
  SettingsRegular,
  ShieldCheckmarkRegular,
  SignOutRegular,
  WebAssetRegular,
} from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { useAuth } from '../../app/AuthProvider';
import { useThemeMode, type ThemeMode } from '../../app/ThemeModeProvider';
import { PageHeader } from '../../components/PageHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { useAsync } from '../../lib/useAsync';
import { emailError, nameError } from './validation';

const useStyles = makeStyles({
  twoColumn: {
    display: 'grid',
    gap: tokens.spacingHorizontalXL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
    alignItems: 'start',
  },
  card: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalL },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: tokens.spacingHorizontalS },
  prefs: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  pref: { padding: tokens.spacingHorizontalM },
  icon: { color: tokens.colorBrandForeground1, fontSize: '22px' },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function AccountPage() {
  const styles = useStyles();
  const navigate = useNavigate();
  const { user, updateProfile, signOut } = useAuth();
  const { mode, setMode } = useThemeMode();
  const sites = useAsync(() => api.listSites(), []);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ intent: 'success' | 'error'; text: string }>();
  const [emailBusy, setEmailBusy] = useState(false);

  useEffect(() => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
  }, [user?.name, user?.email]);

  if (!user) return null;

  const nameMsg = submitted ? nameError(name) : undefined;
  const emailMsg = submitted ? emailError(email) : undefined;
  const emailChanged = email.trim().toLowerCase() !== user.email;
  const dirty = name.trim() !== user.name || emailChanged;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setMessage(undefined);
    if (nameError(name) || emailError(email)) return;
    setBusy(true);
    try {
      await updateProfile({ name: name.trim(), email: email.trim() });
      setSubmitted(false);
      setMessage({ intent: 'success', text: emailChanged ? 'Profile saved. Check your inbox to verify the new email.' : 'Profile saved.' });
    } catch (err) {
      setMessage({ intent: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const toggleEmailUpdates = async (enabled: boolean) => {
    setEmailBusy(true);
    try {
      await updateProfile({ emailUpdates: enabled });
    } catch (err) {
      setMessage({ intent: 'error', text: errorMessage(err) });
    } finally {
      setEmailBusy(false);
    }
  };

  const siteCount =
    sites.state.status === 'success'
      ? `${sites.state.data.length} ${sites.state.data.length === 1 ? 'website' : 'websites'} owned by ${user.name}`
      : undefined;

  return (
    <>
      <PageHeader
        title="Your account"
        subtitle="Manage the details and preferences for your builder workspace."
        actions={
          <Button
            icon={<SignOutRegular />}
            onClick={() => {
              void signOut().then(() => navigate('/login'));
            }}
          >
            Sign out
          </Button>
        }
      />

      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}

      <div className={styles.twoColumn}>
        <Card className={styles.card}>
          <SectionTitle
            icon={<PersonRegular />}
            title="Owner profile"
            hint={
              <Badge appearance="tint" color={user.emailVerified ? 'success' : 'warning'}>
                {user.emailVerified ? 'Verified' : 'Verification pending'}
              </Badge>
            }
          />
          <form className={styles.form} onSubmit={save} noValidate>
            <Field label="Owner name" required validationState={nameMsg ? 'error' : 'none'} validationMessage={nameMsg}>
              <Input value={name} onChange={(_, d) => setName(d.value)} autoComplete="name" />
            </Field>
            <Field
              label="Sign-in email"
              required
              validationState={emailMsg ? 'error' : emailChanged ? 'warning' : 'none'}
              validationMessage={emailMsg ?? (emailChanged ? 'You’ll need to verify the new address before it can be used to sign in.' : undefined)}
              hint={!emailMsg && !emailChanged ? 'Used for account access and publishing notices.' : undefined}
            >
              <Input type="email" contentBefore={<MailRegular />} value={email} onChange={(_, d) => setEmail(d.value)} autoComplete="email" />
            </Field>
            <div className={styles.actions}>
              <Button
                disabled={!dirty || busy}
                onClick={() => {
                  setName(user.name);
                  setEmail(user.email);
                  setSubmitted(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" appearance="primary" disabled={!dirty || busy} icon={busy ? <Spinner size="tiny" /> : <CheckmarkRegular />}>
                Save profile
              </Button>
            </div>
          </form>
        </Card>

        <Card className={styles.card}>
          <SectionTitle icon={<SettingsRegular />} title="Preferences" />
          <div className={styles.prefs}>
            <Card className={styles.pref} size="small" appearance="filled-alternative">
              <CardHeader
                image={<MailRegular className={styles.icon} />}
                header={<Text weight="semibold">Email updates</Text>}
                description={<Caption1 className={styles.muted}>Product and publishing notices</Caption1>}
                action={
                  <Switch
                    aria-label="Email updates"
                    checked={user.emailUpdates}
                    disabled={emailBusy}
                    onChange={(_, d) => void toggleEmailUpdates(d.checked)}
                  />
                }
              />
            </Card>
            <Card className={styles.pref} size="small" appearance="filled-alternative">
              <CardHeader
                image={<ShieldCheckmarkRegular className={styles.icon} />}
                header={<Text weight="semibold">Sign-in security</Text>}
                description={<Caption1 className={styles.muted}>Password sign-in with {user.emailVerified ? 'verified' : 'unverified'} email</Caption1>}
                action={
                  <Badge appearance="tint" color={user.emailVerified ? 'success' : 'warning'}>
                    {user.emailVerified ? 'Protected' : 'Verify email'}
                  </Badge>
                }
              />
            </Card>
            <Card className={styles.pref} size="small" appearance="filled-alternative">
              <CardHeader
                image={<WebAssetRegular className={styles.icon} />}
                header={<Text weight="semibold">Workspace sites</Text>}
                description={
                  sites.state.status === 'loading' ? (
                    <SkeletonItem size={12} style={{ width: 180 }} aria-label="Loading site count" />
                  ) : sites.state.status === 'error' ? (
                    <Caption1 className={styles.muted}>
                      Couldn’t load your sites. <Button size="small" appearance="transparent" onClick={sites.reload}>Retry</Button>
                    </Caption1>
                  ) : sites.state.data.length === 0 ? (
                    <Caption1 className={styles.muted}>No websites yet</Caption1>
                  ) : (
                    <Caption1 className={styles.muted}>{siteCount}</Caption1>
                  )
                }
                action={<Badge appearance="outline">Private drafts</Badge>}
              />
            </Card>
            <Card className={styles.pref} size="small" appearance="filled-alternative">
              <CardHeader
                image={<DarkThemeRegular className={styles.icon} />}
                header={<Text weight="semibold">Appearance</Text>}
                description={<Caption1 className={styles.muted}>Builder color mode on this device</Caption1>}
              />
              <RadioGroup layout="horizontal" value={mode} onChange={(_, d) => setMode(d.value as ThemeMode)} aria-label="Color mode">
                <Radio value="light" label="Light" />
                <Radio value="dark" label="Dark" />
                <Radio value="system" label="Match system" />
              </RadioGroup>
            </Card>
          </div>
        </Card>
      </div>
    </>
  );
}
