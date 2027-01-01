import { Suspense, useMemo } from 'react';
import { Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom';
import {
  Avatar,
  Button,
  Caption1,
  Divider,
  FluentProvider,
  Menu,
  MenuDivider,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Subtitle1,
  Tab,
  TabList,
  Toolbar,
  Tooltip,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import {
  GlobeRegular,
  GridRegular,
  PersonRegular,
  ReceiptRegular,
  SignOutRegular,
  SparkleRegular,
  WeatherMoonRegular,
  WeatherSunnyRegular,
} from '@fluentui/react-icons';
import { useAuth } from '../app/AuthProvider';
import { useThemeMode } from '../app/ThemeModeProvider';
import { railTheme } from '../app/theme';
import { initials } from '../lib/format';
import { lastSiteId } from './activeSite';
import { PageLoading } from './PageLoading';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: tokens.colorNeutralBackground2 },
  header: {
    position: 'sticky',
    top: 0,
    zIndex: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    boxShadow: tokens.shadow2,
  },
  brand: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, cursor: 'pointer' },
  logo: {
    display: 'grid',
    placeItems: 'center',
    width: '30px',
    height: '30px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorBrandBackground,
    color: tokens.colorNeutralForegroundOnBrand,
    fontWeight: tokens.fontWeightBold,
  },
  headerActions: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  shell: { display: 'flex', flex: 1, minHeight: 0 },
  rail: {
    width: '232px',
    flexShrink: 0,
    padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalS}`,
    backgroundColor: '#182B2A',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    '@media (max-width: 880px)': { width: '64px' },
  },
  railSection: {
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalM} ${tokens.spacingVerticalXS}`,
    color: '#8FA6A2',
    fontSize: '11px',
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    '@media (max-width: 880px)': { display: 'none' },
  },
  tabs: { gap: '2px' },
  tabLabel: { '@media (max-width: 880px)': { display: 'none' } },
  railDivider: { margin: `${tokens.spacingVerticalS} 0` },
  main: {
    flex: 1,
    minWidth: 0,
    padding: `${tokens.spacingVerticalXXL} ${tokens.spacingHorizontalXXXL}`,
    '@media (max-width: 880px)': { padding: tokens.spacingHorizontalL },
  },
  mainInner: { maxWidth: '1240px', margin: '0 auto' },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
    color: tokens.colorNeutralForeground3,
    backgroundColor: tokens.colorNeutralBackground1,
  },
});

type NavValue = 'sites' | 'build' | 'publish' | 'credits' | 'account';

export function AppShell() {
  const styles = useStyles();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { resolved, toggle } = useThemeMode();
  const buildMatch = useMatch('/sites/:siteId/build');
  const publishMatch = useMatch('/sites/:siteId/publish');
  const routeSiteId = buildMatch?.params.siteId ?? publishMatch?.params.siteId;

  const selected: NavValue = useMemo(() => {
    if (buildMatch) return 'build';
    if (publishMatch) return 'publish';
    if (location.pathname.startsWith('/credits')) return 'credits';
    if (location.pathname.startsWith('/account')) return 'account';
    return 'sites';
  }, [buildMatch, publishMatch, location.pathname]);

  const go = (value: NavValue) => {
    const siteId = routeSiteId ?? lastSiteId();
    if (value === 'sites') navigate('/sites');
    else if (value === 'account' || value === 'credits') navigate(`/${value}`);
    else navigate(siteId ? `/sites/${siteId}/${value}` : '/sites');
  };

  const footerNote = user ? `Workspace · ${user.name}` : 'Workspace';

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div className={styles.brand} onClick={() => navigate('/sites')} role="link" aria-label="PageZuri home" tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && navigate('/sites')}>
          <span className={styles.logo} aria-hidden="true">P</span>
          <Subtitle1>PageZuri</Subtitle1>
        </div>
        <Toolbar className={styles.headerActions} aria-label="Account and display">
          <Tooltip content={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} relationship="label">
            <Button
              appearance="subtle"
              icon={resolved === 'dark' ? <WeatherSunnyRegular /> : <WeatherMoonRegular />}
              onClick={toggle}
            />
          </Tooltip>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button appearance="subtle" aria-label="Open account menu" shape="circular">
                <Avatar name={user?.name} initials={user ? initials(user.name) : undefined} color="brand" size={32} />
              </Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItem icon={<PersonRegular />} onClick={() => navigate('/account')}>
                  Account settings
                </MenuItem>
                <MenuDivider />
                <MenuItem
                  icon={<SignOutRegular />}
                  onClick={() => {
                    void signOut().then(() => navigate('/login'));
                  }}
                >
                  Sign out
                </MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
        </Toolbar>
      </header>

      <div className={styles.shell}>
        <FluentProvider theme={railTheme} className={styles.rail} role="navigation" aria-label="Main navigation">
          <div className={styles.railSection}>Workspace</div>
          <TabList
            vertical
            size="large"
            className={styles.tabs}
            selectedValue={selected}
            onTabSelect={(_, data) => go(data.value as NavValue)}
          >
            <Tab value="sites" icon={<GridRegular />} aria-label="Sites Dashboard">
              <span className={styles.tabLabel}>Sites Dashboard</span>
            </Tab>
            <Tab value="build" icon={<SparkleRegular />} aria-label="Site Builder">
              <span className={styles.tabLabel}>Site Builder</span>
            </Tab>
            <Tab value="publish" icon={<GlobeRegular />} aria-label="Publish & Preview">
              <span className={styles.tabLabel}>Publish &amp; Preview</span>
            </Tab>
          </TabList>
          <Divider className={styles.railDivider} />
          <div className={styles.railSection}>Personal</div>
          <TabList
            vertical
            size="large"
            className={styles.tabs}
            selectedValue={selected}
            onTabSelect={(_, data) => go(data.value as NavValue)}
          >
            <Tab value="credits" icon={<ReceiptRegular />} aria-label="Credits">
              <span className={styles.tabLabel}>Credits</span>
            </Tab>
            <Tab value="account" icon={<PersonRegular />} aria-label="Account">
              <span className={styles.tabLabel}>Account</span>
            </Tab>
          </TabList>
        </FluentProvider>

        <main className={styles.main}>
          <div className={styles.mainInner}>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <Divider />
      <footer className={styles.footer}>
        <Caption1>© PageZuri</Caption1>
        <Caption1>{footerNote}</Caption1>
      </footer>
    </div>
  );
}
