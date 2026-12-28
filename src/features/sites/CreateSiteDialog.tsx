import { useState, type FormEvent } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { AddRegular, GlobeRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { errorMessage, isApiError } from '../../api/errors';
import { slugError, slugify } from '../../lib/slug';
import type { SiteSummary } from '../../types/domain';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
});

export function CreateSiteDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (site: SiteSummary) => void;
}) {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const [slugConflict, setSlugConflict] = useState<string>();

  const effectiveSlug = slugTouched ? slug : slugify(name);
  const nameError = submitted && !name.trim() ? 'Give your site a name.' : undefined;
  const addressError = slugConflict ?? (submitted || slugTouched ? slugError(effectiveSlug) : undefined);

  const reset = () => {
    setName('');
    setSlug('');
    setSlugTouched(false);
    setSubmitted(false);
    setServerError(undefined);
    setSlugConflict(undefined);
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setServerError(undefined);
    if (!name.trim() || slugError(effectiveSlug)) return;
    setBusy(true);
    try {
      const site = await api.createSite({ name: name.trim(), slug: effectiveSlug });
      reset();
      onCreated(site);
    } catch (error) {
      if (isApiError(error) && error.code === 'CONFLICT') setSlugConflict(error.message);
      else setServerError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(_, data) => !data.open && close()}>
      <DialogSurface aria-describedby={undefined}>
        <form onSubmit={submit} noValidate>
          <DialogBody>
            <DialogTitle>Create a site</DialogTitle>
            <DialogContent className={styles.form}>
              {serverError && (
                <MessageBar intent="error">
                  <MessageBarBody>{serverError}</MessageBarBody>
                </MessageBar>
              )}
              <Field
                label="Business name"
                required
                validationState={nameError ? 'error' : 'none'}
                validationMessage={nameError}
              >
                <Input value={name} onChange={(_, d) => setName(d.value)} placeholder="Juniper & Grain Bakery" autoFocus />
              </Field>
              <Field
                label="Public address"
                required
                validationState={addressError ? 'error' : 'none'}
                validationMessage={addressError}
                hint={addressError ? undefined : 'Visitors find your published site at this address. You can’t change it later.'}
              >
                <Input
                  contentBefore={<GlobeRegular />}
                  value={effectiveSlug}
                  onChange={(_, d) => {
                    setSlugTouched(true);
                    setSlugConflict(undefined);
                    setSlug(d.value.toLowerCase());
                  }}
                  placeholder="juniper-grain"
                />
              </Field>
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={close} disabled={busy}>
                Cancel
              </Button>
              <Button
                appearance="primary"
                type="submit"
                disabled={busy}
                icon={busy ? <Spinner size="tiny" /> : <AddRegular />}
              >
                Create site
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  );
}
