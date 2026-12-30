import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { Body1, Button, Spinner, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowClockwiseRegular, GlobeErrorRegular } from '@fluentui/react-icons';
import { api } from '../../api';
import { isApiError } from '../../api/errors';
import { GeneratedSiteFrame } from '../../components/GeneratedSiteFrame';
import { SitePreview } from '../../components/SitePreview';
import { listGeneratedPages } from '../../lib/generatedSite';
import { useAsync } from '../../lib/useAsync';

const useStyles = makeStyles({
  frame: { display: 'block', width: '100%', height: '100dvh', border: 'none', backgroundColor: '#fff' },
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
  const { slug = '', pagePath } = useParams();
  const styles = useStyles();
  const navigate = useNavigate();
  const [hash, setHash] = useState('');
  const site = useAsync(() => api.getPublicSite(slug), [slug]);

  const pages = site.state.status === 'success' ? site.state.data.pages : [];
  const files = site.state.data?.files;
  const generatedPath = `${pagePath ?? 'index'}.html`;
  const generatedPage = files && listGeneratedPages(files).find((p) => p.path === generatedPath);
  const page = pagePath ? pages.find((p) => p.path === pagePath) : pages.find((p) => p.isHome) ?? pages[0];
  const siteName = site.state.data?.name;
  const pageTitle = generatedPage && pagePath ? generatedPage.title : page && !page.isHome ? page.title : undefined;

  useEffect(() => {
    if (siteName) document.title = pageTitle ? `${pageTitle} · ${siteName}` : siteName;
  }, [siteName, pageTitle]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pagePath]);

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
            <RouterLink to="/sites">Build your own site with BuildFlow</RouterLink>
          ) : (
            <Button icon={<ArrowClockwiseRegular />} onClick={site.reload}>
              Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { name, theme } = site.state.data;
  if (files && generatedPage) {
    return (
      <GeneratedSiteFrame
        className={styles.frame}
        title={name}
        files={files}
        location={{ path: generatedPath, hash }}
        onNavigate={(next) => {
          setHash(next.hash ?? '');
          const target = next.path.replace(/\.html$/, '');
          navigate(target === 'index' ? `/s/${slug}` : `/s/${slug}/${target}`);
        }}
      />
    );
  }
  if (!page) {
    return (
      <div className={styles.center}>
        <div className={styles.message}>
          <GlobeErrorRegular className={styles.icon} />
          <Title2 as="h1">This page doesn’t exist</Title2>
          <Body1>{name} has no page at this address. It may have been renamed or removed.</Body1>
          <RouterLink to={`/s/${slug}`}>Go to the {name} home page</RouterLink>
        </div>
      </div>
    );
  }
  return (
    <SitePreview
      bare
      name={name}
      theme={theme}
      sections={page.sections}
      nav={{ pages, currentPath: page.path, href: (p) => (p.isHome ? `/s/${slug}` : `/s/${slug}/${p.path}`) }}
    />
  );
}
