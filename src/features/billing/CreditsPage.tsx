import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
  MessageBar,
  MessageBarActions,
  MessageBarBody,
  MessageBarTitle,
  Spinner,
  Subtitle2,
  Text,
  Title2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ReceiptRegular, SparkleRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { PageHeader } from '../../components/PageHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ErrorState, LoadingCards } from '../../components/states';
import { countCredits, formatDateTime, formatNaira } from '../../lib/format';
import { redirectTo } from '../../lib/redirect';
import { useAsync } from '../../lib/useAsync';

const useStyles = makeStyles({
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  card: { padding: tokens.spacingHorizontalL, gap: tokens.spacingVerticalS },
  packs: { display: 'grid', gap: tokens.spacingHorizontalL, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' },
  muted: { color: tokens.colorNeutralForeground3 },
  buy: { marginTop: tokens.spacingVerticalS },
  row: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM },
});

type Outcome = { status: 'checking' } | { status: 'paid'; credits: number } | { status: 'unpaid' } | { status: 'error'; message: string };

export function CreditsPage() {
  const styles = useStyles();
  const billing = useAsync(() => api.getBilling(), []);
  const { reload } = billing;
  // Paystack adds ?reference=… when it sends people back here.
  const [params, setParams] = useSearchParams();
  const reference = params.get('reference');
  const [outcome, setOutcome] = useState<Outcome>();
  const [attempt, setAttempt] = useState(0);
  const [buying, setBuying] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!reference) return;
    let active = true;
    setOutcome({ status: 'checking' });
    api
      .confirmPayment(reference)
      .then(({ paid, credits }) => {
        if (!active) return;
        setOutcome(paid ? { status: 'paid', credits } : { status: 'unpaid' });
        if (!paid) return;
        setParams({}, { replace: true });
        reload();
      })
      .catch((err: unknown) => {
        if (active) setOutcome({ status: 'error', message: errorMessage(err) });
      });
    return () => {
      active = false;
    };
  }, [reference, attempt, setParams, reload]);

  const buy = async (packId: string) => {
    setBuying(packId);
    setError(undefined);
    try {
      redirectTo(await api.startCheckout(packId));
    } catch (err) {
      setError(errorMessage(err));
      setBuying(undefined);
    }
  };

  const data = billing.state.data;
  return (
    <>
      <PageHeader eyebrow="Your plan" title="Credits" subtitle="Each message that PageZuri completes uses 1 credit. Publishing and restoring versions are free." />
      <div className={styles.column}>
        {outcome?.status === 'checking' && <Spinner size="tiny" labelPosition="after" label="Checking your payment…" style={{ alignSelf: 'flex-start' }} />}
        {outcome?.status === 'paid' && (
          <MessageBar intent="success">
            <MessageBarBody>
              <MessageBarTitle>Payment received</MessageBarTitle>
              {countCredits(outcome.credits)} added to your account.
            </MessageBarBody>
          </MessageBar>
        )}
        {(outcome?.status === 'unpaid' || outcome?.status === 'error') && (
          <MessageBar intent="warning" layout="multiline">
            <MessageBarBody>
              <MessageBarTitle>We couldn’t confirm your payment yet</MessageBarTitle>
              {outcome.status === 'error'
                ? outcome.message
                : 'If you cancelled, nothing was charged. If you paid, your credits will appear once Paystack confirms it.'}
            </MessageBarBody>
            <MessageBarActions>
              <Button onClick={() => setAttempt((n) => n + 1)}>Check again</Button>
            </MessageBarActions>
          </MessageBar>
        )}
        {error && (
          <MessageBar intent="error" layout="multiline">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {billing.state.status === 'loading' && <LoadingCards count={3} label="Loading your credits" />}
        {billing.state.status === 'error' && <ErrorState title="We couldn’t load your credits" error={billing.state.error} onRetry={reload} />}
        {data && (
          <>
            <Card className={styles.card}>
              <Title2>{countCredits(data.balance)} left</Title2>
              <Body1>
                {data.free.left} free and {data.bought} bought. Free ones are used first.
              </Body1>
              <Body1 className={styles.muted}>
                You get {data.free.perDay} free credits a day, on up to {data.free.daysPerMonth} days each month.
                {data.free.left === 0 && ` Your next free credits arrive ${formatDateTime(data.free.resetsAt)}.`} Bought credits don’t expire.
              </Body1>
            </Card>
            <SectionTitle icon={<SparkleRegular />} title="Get more credits" />
            <div className={styles.packs}>
              {data.packs.map((pack) => (
                <Card key={pack.id} className={styles.card} role="group" aria-label={`${pack.name} pack`}>
                  <Subtitle2>{pack.name}</Subtitle2>
                  <Title2>{formatNaira(pack.priceKobo)}</Title2>
                  <Body1>{countCredits(pack.credits)}</Body1>
                  <Caption1 className={styles.muted}>{formatNaira(pack.priceKobo / pack.credits)} per credit</Caption1>
                  <Button
                    className={styles.buy}
                    appearance="primary"
                    aria-label={`Buy ${pack.name}`}
                    icon={buying === pack.id ? <Spinner size="tiny" /> : undefined}
                    disabled={buying !== undefined}
                    onClick={() => void buy(pack.id)}
                  >
                    Buy
                  </Button>
                </Card>
              ))}
            </div>
            <Caption1 className={styles.muted}>One-time payment, handled securely by Paystack. PageZuri never sees your card details.</Caption1>
            {data.purchases.length > 0 && (
              <>
                <SectionTitle icon={<ReceiptRegular />} title="Purchases" />
                <Card className={styles.card}>
                  {data.purchases.map((purchase) => (
                    <div key={purchase.id} className={styles.row}>
                      <Text>
                        {purchase.packName} · {countCredits(purchase.credits)} · {formatNaira(purchase.priceKobo)}
                      </Text>
                      <div className={styles.row}>
                        {purchase.isTest && <Badge appearance="tint" color="warning">Test payment</Badge>}
                        {purchase.refunded && <Badge appearance="tint" color="informative">Refunded</Badge>}
                        <Caption1 className={styles.muted}>{formatDateTime(purchase.paidAt)}</Caption1>
                      </div>
                    </div>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
