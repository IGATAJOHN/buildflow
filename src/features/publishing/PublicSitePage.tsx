import { useEffect } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Body1, Button, Spinner, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowClockwiseRegular, GlobeErrorRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { isApiError } from '../../api/errors';
import { SitePreview } from '../../components/SitePreview';
import { useAsync } from '../../lib/useAsync';

const useStyles = makeStyles({
  center: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    padding: tokens.spacingHorizontalXXL,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  message: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tokens.spacingVerticalM, textAlign: 'center', maxWidth: '46ch' },
  icon: { fontSize: '72px', color: tokens.colorNeutralForeground3 },
});

/** Visitor-facing rendering of a published site at its platform slug (reads only the published snapshot). */
export function PublicSitePage() {
  const { slug = '' } = useParams();
  const styles = useStyles();
  const site = useAsync(() => api.getPublicSite(slug), [slug]);

  useEffect(() => {
    if (site.state.status === 'success') document.title = site.state.data.name;
  }, [site.state]);

  if (site.state.status === 'loading') {
    return (
      <div className={styles.center}>
        <Spinner label="Loading site" />
      </div>
    );
  }
  if (site.state.status === 'error') {
    const notFound = isApiError(site.state.error) && site.state.error.code === 'NOT_FOUND';
    return (
      <div className={styles.center}>
        <div className={styles.message}>
          <GlobeErrorRegular className={styles.icon} />
          <Title2 as="h1">{notFound ? 'This site isn’t published' : 'This site is temporarily unavailable'}</Title2>
          <Body1>
            {notFound
              ? 'There is no published website at this address. It may have been unpublished by its owner.'
              : 'Please try again in a moment.'}
          </Body1>
          {notFound ? (
            <RouterLink to="/sites">Build your own site with Sprout Sites</RouterLink>
          ) : (
            <Button icon={<ArrowClockwiseRegular />} onClick={site.reload}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { name, theme, pages } = site.state.data;
  const home = pages.find((p) => p.isHome) ?? pages[0];
  return (
    <SitePreview bare name={name} theme={theme} sections={home?.sections ?? []} pageTitles={pages.map((p) => p.title)} />
  );
}
