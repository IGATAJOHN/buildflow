import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, MessageBar, MessageBarActions, MessageBarBody, Spinner } from '@fluentui/react-components';
import { api } from '../../api';
import { errorMessage } from '../../api/errors';
import { PageHeader } from '../../components/PageHeader';
import { redirectTo } from '../../lib/redirect';

/** Where GitHub sends people back to, after signing in or after choosing repositories. */
export function GithubReturnPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState<string>();
  const started = useRef(false);

  useEffect(() => {
    // The code works only once, so this must not run twice.
    if (started.current) return;
    started.current = true;
    const code = params.get('code');
    const state = params.get('state');
    void (async () => {
      try {
        if (params.has('error')) {
          setError('You didn’t connect GitHub. Nothing was changed.');
        } else if (code && state) {
          const { siteId, url, problem } = await api.finishGithub(code, state);
          if (url) redirectTo(url);
          else navigate(siteId ? `/sites/${siteId}/build?github=open` : '/sites', { replace: true, state: { githubProblem: problem } });
        } else {
          // Back from choosing repositories: sign in again, which is instant, to fetch the new list
          // and to create the repository they asked for, if any.
          redirectTo(await api.connectGithub());
        }
      } catch (err) {
        setError(errorMessage(err));
      }
    })();
  }, [navigate, params]);

  return (
    <>
      <PageHeader title="GitHub" />
      {error ? (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>{error}</MessageBarBody>
          <MessageBarActions>
            <Button onClick={() => navigate('/sites')}>Back to your sites</Button>
          </MessageBarActions>
        </MessageBar>
      ) : (
        <Spinner label="Connecting to GitHub" />
      )}
    </>
  );
}
