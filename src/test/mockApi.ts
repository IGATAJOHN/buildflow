import { ApiError } from '../api/errors';
import type { ApiClient } from '../api/types';
import { allChecksPassed, runPublishChecks } from '../lib/publishChecks';
import { isValidSlug } from '../lib/slug';
import type { ActivityEvent, ActivityKind, Billing, GithubState, NewGithubRepository, OwnerProfile, Page, ChatMessage, PublicSite, Section, SiteFiles, SiteSummary, SiteVersion } from '../types/domain';

type TestDataState = 'data' | 'empty' | 'error';
const northlineId = '1a6b9c3e-5d21-4f8a-b7e0-2c4d6e8f0a11';
const juniperId = '2b7c0d4f-6e32-4a9b-88f1-3d5e7f901b22';
const owner: OwnerProfile = {
  id: '6f1c2a8e-3b7d-4e2a-9c51-0d8e4b7a1f20',
  name: 'Morgan Lee',
  email: 'morgan@northlinecycle.example',
  emailVerified: true,
  emailUpdates: true,
};
const sites: SiteSummary[] = [
  {
    id: northlineId,
    name: 'Northline Cycle Repair',
    slug: 'northline-cycle',
    description: 'Neighborhood bike repair and seasonal tune-ups.',
    status: 'published',
    theme: { preset: 'evergreen', accent: 'citrus' },
    updatedAt: '2026-12-16T15:42:00Z',
    publishedAt: '2026-12-16T16:05:00Z',
    currentVersionId: null,
  },
  {
    id: juniperId,
    name: 'Juniper & Grain Bakery',
    slug: 'juniper-grain',
    description: 'Small-batch breads and pastries, baked each morning.',
    status: 'draft',
    theme: { preset: 'sunrise', accent: 'coral' },
    updatedAt: '2026-12-15T09:18:00Z',
    publishedAt: null,
    currentVersionId: null,
  },
  {
    id: '3c8d1e50-7f43-4bac-99a2-4e6f80a12c33',
    name: 'Harborlight Yoga Studio',
    slug: 'harborlight-yoga',
    description: 'Small-group movement classes beside the waterfront.',
    status: 'published',
    theme: { preset: 'harbor', accent: 'sky' },
    updatedAt: '2026-12-12T18:30:00Z',
    publishedAt: '2026-12-12T18:44:00Z',
    currentVersionId: null,
  },
  {
    id: '4d9e2f61-8054-4cbd-a0b3-5f7091b23d44',
    name: 'Alder Street Dental',
    slug: 'alder-street-dental',
    description: 'Friendly neighborhood dental care for every age.',
    status: 'draft',
    theme: { preset: 'slate', accent: 'sage' },
    updatedAt: '2026-12-10T11:05:00Z',
    publishedAt: null,
    currentVersionId: null,
  },
];

const pages: Page[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    siteId: northlineId,
    title: 'Home',
    path: 'home',
    position: 0,
    isHome: true,
    sections: [
      {
        id: 'b1000000-0000-4000-8000-000000000001',
        pageId: 'a1000000-0000-4000-8000-000000000001',
        kind: 'hero',
        heading: 'Ride farther, repair local',
        body: 'Neighborhood bike repair and seasonal tune-ups, with friendly service for every ride.',
        position: 0,
        visible: true,
        data: {},
      },
      {
        id: 'b1000000-0000-4000-8000-000000000002',
        pageId: 'a1000000-0000-4000-8000-000000000001',
        kind: 'services',
        heading: 'Ready for every mile',
        body: 'Drop off in the morning, ride home by evening.',
        position: 1,
        visible: true,
        data: { items: ['Flat repair', 'Tune-up', 'Commuter safety check'] },
      },
      {
        id: 'b1000000-0000-4000-8000-000000000003',
        pageId: 'a1000000-0000-4000-8000-000000000001',
        kind: 'contact',
        heading: 'Stop by the workshop',
        body: 'Open Tuesday through Saturday, 9am-6pm.',
        position: 2,
        visible: true,
        data: { address: '18 Northline Ave, Portland, OR', phone: '(503) 555-0148' },
      },
    ],
  },
  {
    id: 'a2000000-0000-4000-8000-000000000001',
    siteId: juniperId,
    title: 'Home',
    path: 'home',
    position: 0,
    isHome: true,
    sections: [
      {
        id: 'b2000000-0000-4000-8000-000000000001',
        pageId: 'a2000000-0000-4000-8000-000000000001',
        kind: 'hero',
        heading: 'Warm bread, early mornings',
        body: 'Small-batch breads and pastries, baked each morning on Juniper Street.',
        position: 0,
        visible: true,
        data: {},
      },
    ],
  },
];

const clone = <T>(value: T): T => structuredClone(value);
let state: TestDataState = 'data';
let client: ApiClient;

function unavailable(): never {
  throw new ApiError('NETWORK_ERROR', 'The test service is unavailable.');
}

function snapshot(site: SiteSummary, sitePages: Page[], publishedAt: string): PublicSite {
  return {
    name: site.name,
    theme: clone(site.theme),
    publishedAt,
    pages: sitePages.filter((page) => page.siteId === site.id).map((page) => ({
      title: page.title,
      path: page.path,
      isHome: page.isHome,
      sections: page.sections.filter((section) => section.visible).map(({ kind, heading, body, data }) => ({ kind, heading, body, data: clone(data) })),
    })),
  };
}

function createTestClient(): ApiClient {
  const testSites = clone(sites);
  const testPages = clone(pages);
  const accounts = new Map([[owner.email, { profile: clone(owner), password: 'northline-demo-1' }]]);
  const snapshots = new Map<string, PublicSite>();
  const versions: (SiteVersion & { siteId: string; files: SiteFiles })[] = [];
  const messages: (ChatMessage & { siteId: string })[] = [];
  const billing: Billing = {
    balance: 5,
    free: { left: 5, perDay: 5, daysPerMonth: 5, resetsAt: '2026-12-18T00:00:00Z' },
    bought: 0,
    packs: [
      { id: 'medium', name: 'Starter', credits: 32, priceKobo: 1_000_000 },
      { id: 'large', name: 'Plus', credits: 70, priceKobo: 2_000_000 },
    ],
    purchases: [],
  };
  const github: { connection: GithubState['connection']; links: Map<string, NonNullable<GithubState['link']>>; siteId: string | null; create?: NewGithubRepository } = {
    connection: null, links: new Map(), siteId: null,
  };
  const filesOf = (site: SiteSummary) => versions.find((v) => v.id === site.currentVersionId)?.files ?? null;
  const say = (siteId: string, role: ChatMessage['role'], content: string, versionId: string | null = null) =>
    messages.push({ id: crypto.randomUUID(), siteId, role, content, versionId, createdAt: new Date().toISOString() });
  const addVersion = (site: SiteSummary, files: SiteFiles, summary: string) => {
    const number = versions.filter((v) => v.siteId === site.id).length + 1;
    const version = { id: crypto.randomUUID(), siteId: site.id, number, summary, createdAt: '2026-12-17T10:00:00Z', files };
    versions.push(version);
    site.currentVersionId = version.id;
    return version;
  };
  const initialPublished = testSites.find((site) => site.id === northlineId);
  if (initialPublished?.publishedAt) snapshots.set(initialPublished.slug, snapshot(initialPublished, testPages, initialPublished.publishedAt));
  let currentOwner: OwnerProfile | null = clone(owner);
  let signedIn = true;
  let eventId = 0;
  const activity: ActivityEvent[] = [
    { id: 'e1', siteId: northlineId, siteName: 'Northline Cycle Repair', kind: 'published', at: '2026-12-16T16:05:00Z' },
    { id: 'e2', siteId: northlineId, siteName: 'Northline Cycle Repair', kind: 'edited', at: '2026-12-16T15:42:00Z' },
  ];
  const requireUser = () => {
    if (!signedIn || !currentOwner) throw new ApiError('UNAUTHORIZED', 'Sign in to continue.');
    return currentOwner;
  };
  const record = (site: SiteSummary, kind: ActivityKind) => {
    eventId += 1;
    activity.unshift({ id: `test-${eventId}`, siteId: site.id, siteName: site.name, kind, at: '2026-12-17T10:00:00Z' });
  };

  return {
    async getCurrentUser() {
      return signedIn ? clone(currentOwner) : null;
    },
    async signIn({ email, password }) {
      const account = accounts.get(email.trim().toLowerCase());
      if (!account || account.password !== password) throw new ApiError('UNAUTHORIZED', 'That email and password combination is not recognized.');
      currentOwner = clone(account.profile);
      signedIn = true;
      return { user: clone(account.profile) };
    },
    async createAccount({ name, email, password }) {
      const key = email.trim().toLowerCase();
      if (accounts.has(key)) throw new ApiError('CONFLICT', 'An account with this email already exists. Sign in instead.');
      if (password.length < 8) throw new ApiError('VALIDATION_FAILED', 'Use at least 8 characters for your password.');
      const profile = { id: crypto.randomUUID(), name: name.trim(), email: key, emailVerified: false, emailUpdates: true };
      accounts.set(key, { profile, password });
      currentOwner = profile;
      signedIn = true;
      return { user: clone(profile), requiresEmailVerification: false };
    },
    async signOut() {
      signedIn = false;
      currentOwner = null;
    },
    async updateProfile(input) {
      const profile = requireUser();
      if (input.name !== undefined) profile.name = input.name.trim();
      if (input.email !== undefined && input.email.trim().toLowerCase() !== profile.email) {
        profile.email = input.email.trim().toLowerCase();
        profile.emailVerified = false;
      }
      if (input.emailUpdates !== undefined) profile.emailUpdates = input.emailUpdates;
      return clone(profile);
    },
    async listSites() {
      if (state === 'error') unavailable();
      requireUser();
      return state === 'empty' ? [] : clone([...testSites].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    },
    async createSite({ name, slug }) {
      requireUser();
      if (!name.trim()) throw new ApiError('VALIDATION_FAILED', 'Give your site a name.');
      if (!isValidSlug(slug)) throw new ApiError('VALIDATION_FAILED', 'Use lowercase letters, numbers, and single hyphens for the address.');
      if (testSites.some((site) => site.slug === slug)) throw new ApiError('CONFLICT', `The address "${slug}" is already taken. Try another.`);
      const site: SiteSummary = {
        id: crypto.randomUUID(), name: name.trim(), slug, description: '', status: 'draft',
        theme: { preset: 'evergreen', accent: 'citrus' }, updatedAt: '2026-12-17T10:00:00Z', publishedAt: null, currentVersionId: null,
      };
      const pageId = crypto.randomUUID();
      testSites.push(site);
      testPages.push({
        id: pageId, siteId: site.id, title: 'Home', path: 'home', position: 0, isHome: true,
        sections: [{ id: crypto.randomUUID(), pageId, kind: 'hero', heading: `Welcome to ${site.name}`, body: 'Tell visitors what makes your business special.', position: 0, visible: true, data: {} }],
      });
      record(site, 'created');
      return clone(site);
    },
    async updateSite(siteId, input) {
      requireUser();
      const site = testSites.find((item) => item.id === siteId);
      if (!site) throw new ApiError('NOT_FOUND', 'This site does not exist or you do not have access to it.');
      if (input.name !== undefined) site.name = input.name.trim();
      if (input.description !== undefined) site.description = input.description;
      if (input.theme !== undefined) site.theme = clone(input.theme);
      site.updatedAt = '2026-12-17T10:00:00Z';
      record(site, 'edited');
      return clone(site);
    },
    async getSiteContent(siteId) {
      if (state === 'error') unavailable();
      requireUser();
      const site = testSites.find((item) => item.id === siteId);
      if (!site) throw new ApiError('NOT_FOUND', 'This site does not exist or you do not have access to it.');
      return { site: clone(site), pages: clone(testPages.filter((page) => page.siteId === siteId).sort((a, b) => a.position - b.position)), files: clone(filesOf(site)) };
    },
    async listActivity(siteId) {
      if (state === 'error') unavailable();
      return clone(activity.filter((event) => siteId === undefined || event.siteId === siteId).slice(0, 8));
    },
    async updateSection(sectionId, input) {
      if (state === 'error') unavailable();
      requireUser();
      const page = testPages.find((item) => item.sections.some((section) => section.id === sectionId));
      const section = page?.sections.find((item) => item.id === sectionId);
      if (!page || !section) throw new ApiError('NOT_FOUND', 'This section no longer exists.');
      if (input.heading !== undefined) section.heading = input.heading;
      if (input.body !== undefined) section.body = input.body;
      if (input.visible !== undefined) section.visible = input.visible;
      if (input.data !== undefined) section.data = clone(input.data);
      const site = testSites.find((item) => item.id === page.siteId);
      if (site) {
        site.updatedAt = '2026-12-17T10:00:00Z';
        record(site, 'edited');
      }
      return clone(section);
    },
    async createSection(pageId, kind) {
      if (state === 'error') unavailable();
      requireUser();
      const page = testPages.find((item) => item.id === pageId);
      if (!page) throw new ApiError('NOT_FOUND', 'This page no longer exists.');
      if (kind === 'hero' && page.sections.some((item) => item.kind === 'hero')) {
        throw new ApiError('CONFLICT', 'This page already has a hero section.');
      }
      const positions = page.sections.map((item) => item.position);
      const section: Section = {
        id: crypto.randomUUID(), pageId, kind, body: '', visible: true,
        heading: { hero: 'Welcome', services: 'Our services', contact: 'Get in touch', text: 'New section' }[kind],
        position: positions.length === 0 ? 0 : kind === 'hero' ? Math.min(...positions) - 1 : Math.max(...positions) + 1,
        data: kind === 'services' ? { items: [] } : kind === 'contact' ? { address: '', phone: '' } : {},
      };
      page.sections.push(section);
      page.sections.sort((a, b) => a.position - b.position);
      return clone(section);
    },
    async deleteSection(sectionId) {
      if (state === 'error') unavailable();
      requireUser();
      for (const page of testPages) page.sections = page.sections.filter((item) => item.id !== sectionId);
    },
    async reorderSections(pageId, sectionIds) {
      if (state === 'error') unavailable();
      requireUser();
      const page = testPages.find((item) => item.id === pageId);
      if (!page || page.sections.length !== sectionIds.length || !page.sections.every((item) => sectionIds.includes(item.id))) {
        throw new ApiError('INTERNAL_ERROR', 'The sections on this page have changed. Reload the page and try again.');
      }
      for (const section of page.sections) section.position = sectionIds.indexOf(section.id);
      page.sections.sort((a, b) => a.position - b.position);
    },
    async createPage(siteId, { title }) {
      requireUser();
      const sitePages = testPages.filter((page) => page.siteId === siteId);
      if (!testSites.some((site) => site.id === siteId)) throw new ApiError('NOT_FOUND', 'This site does not exist or you do not have access to it.');
      const trimmed = title.trim();
      if (!trimmed) throw new ApiError('VALIDATION_FAILED', 'Give the page a title.');
      const path = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
      if (sitePages.some((page) => page.path === path)) throw new ApiError('CONFLICT', `A page at "/${path}" already exists.`);
      const pageId = crypto.randomUUID();
      const page: Page = {
        id: pageId, siteId, title: trimmed, path, position: sitePages.length, isHome: false,
        sections: [{ id: crypto.randomUUID(), pageId, kind: 'text', heading: trimmed, body: 'Add details for this page.', position: 0, visible: true, data: {} }],
      };
      testPages.push(page);
      return clone(page);
    },
    async getBuilder(siteId) {
      if (state === 'error') unavailable();
      requireUser();
      const site = testSites.find((item) => item.id === siteId);
      if (!site) throw new ApiError('NOT_FOUND', 'This site does not exist or you do not have access to it.');
      return {
        site: clone(site),
        messages: clone(messages.filter((m) => m.siteId === siteId)),
        versions: clone(versions.filter((v) => v.siteId === siteId).reverse()),
        credits: billing.balance,
        creditsResetAt: billing.free.resetsAt,
        files: clone(filesOf(site)),
      };
    },
    async getVersionFiles(versionId) {
      return clone(versions.find((v) => v.id === versionId)?.files ?? {});
    },
    // The fake "AI" puts the message in the page heading and links to a second page.
    async sendPrompt(siteId, message, onProgress) {
      if (state === 'error') throw new ApiError('RATE_LIMITED', 'You’ve reached today’s message limit. Try again tomorrow.');
      const site = testSites.find((item) => item.id === siteId);
      if (!site) throw new ApiError('NOT_FOUND', 'Site not found.');
      if (billing.balance < 1) throw new ApiError('NO_CREDITS', 'You’ve used all your credits. Upgrade to keep building.');
      if (billing.free.left > 0) billing.free.left -= 1;
      else billing.bought -= 1;
      billing.balance -= 1;
      onProgress('Writing the home page');
      say(siteId, 'user', message);
      const version = addVersion(site, {
        'index.html': `<h1>${message}</h1><a href="about.html">About</a>`,
        'about.html': '<h1>About us</h1>',
      }, message);
      say(siteId, 'assistant', `Built: ${message}`, version.id);
    },
    async restoreVersion(versionId) {
      const source = versions.find((v) => v.id === versionId);
      const site = testSites.find((item) => item.id === source?.siteId);
      if (!source || !site) throw new ApiError('NOT_FOUND', 'This version no longer exists.');
      const version = addVersion(site, clone(source.files), `Restored version ${source.number}`);
      say(site.id, 'assistant', `Restored version ${source.number}.`, version.id);
    },
    async getBilling() {
      if (state === 'error') unavailable();
      return clone(billing);
    },
    async startCheckout(packId) {
      return `https://checkout.paystack.com/${packId}`;
    },
    // References look like "paid-medium"; anything else is a payment that didn't go through.
    async confirmPayment(reference) {
      const pack = billing.packs.find((item) => reference === `paid-${item.id}`);
      if (!pack) return { paid: false, credits: 0 };
      if (!billing.purchases.some((item) => item.id === reference)) {
        billing.balance += pack.credits;
        billing.bought += pack.credits;
        billing.purchases.unshift({ id: reference, packName: pack.name, credits: pack.credits, priceKobo: pack.priceKobo, paidAt: '2026-12-17T10:00:00Z', refunded: false, isTest: true });
      }
      return { paid: true, credits: pack.credits };
    },
    async getGithub(siteId) {
      return clone({ connection: github.connection, link: github.links.get(siteId) ?? null });
    },
    async connectGithub(siteId, options) {
      if (siteId) Object.assign(github, { siteId, create: options?.create });
      return options?.install ? 'https://github.com/apps/test/installations/new' : 'https://github.com/login/oauth/authorize?state=s';
    },
    async finishGithub(code) {
      if (code !== 'good') throw new ApiError('VALIDATION_FAILED', 'This GitHub sign-in has expired. Please try again.');
      github.connection = { login: 'morgan', repositories: [{ id: 7, name: 'morgan/bakery', private: true }] };
      const { siteId, create } = github;
      github.create = undefined;
      if (create?.name === 'taken') return { siteId, url: null, problem: 'You already have a repository called taken. Choose another name.' };
      if (create?.name === 'not-installed') return { siteId, url: 'https://github.com/apps/test/installations/new', problem: null };
      if (siteId && create) {
        await this.linkGithub(siteId, 8);
        github.links.get(siteId)!.repoName = `morgan/${create.name}`;
      }
      return { siteId, url: null, problem: null };
    },
    async linkGithub(siteId) {
      const site = testSites.find((item) => item.id === siteId);
      github.links.set(siteId, {
        repoName: 'morgan/bakery', status: 'idle', message: '', syncing: false,
        lastVersionId: site?.currentVersionId ?? null, syncedAt: '2026-12-17T10:00:00Z',
      });
    },
    // Syncing with a preference stands for a push that arrived from GitHub.
    async syncGithub(siteId, prefer) {
      const site = testSites.find((item) => item.id === siteId);
      const link = github.links.get(siteId);
      if (!site || !link) return;
      if (prefer === 'github') {
        const version = addVersion(site, { 'index.html': '<h1>From GitHub</h1>' }, 'From GitHub (abc1234)');
        say(siteId, 'assistant', 'I brought in your changes from GitHub.', version.id);
      }
      Object.assign(link, { status: 'idle', message: '', lastVersionId: site.currentVersionId });
    },
    async unlinkGithub(siteId) {
      github.links.delete(siteId);
    },
    async publishSite(siteId, publish) {
      requireUser();
      const site = testSites.find((item) => item.id === siteId);
      if (!site) throw new ApiError('NOT_FOUND', 'This site does not exist or you do not have access to it.');
      if (publish) {
        const checks = runPublishChecks(site, testPages.filter((page) => page.siteId === siteId), filesOf(site));
        if (!allChecksPassed(checks)) throw new ApiError('VALIDATION_FAILED', 'Finish the publishing checks before going live.', { checks });
        site.status = 'published';
        site.publishedAt = '2026-12-17T10:00:00Z';
        const files = filesOf(site);
        snapshots.set(site.slug, files ? { ...snapshot(site, [], site.publishedAt), files: clone(files) } : snapshot(site, testPages, site.publishedAt));
        record(site, 'published');
      } else {
        site.status = 'draft';
        site.publishedAt = null;
        snapshots.delete(site.slug);
        record(site, 'unpublished');
      }
      return { siteId: site.id, slug: site.slug, status: site.status, publishedAt: site.publishedAt };
    },
    async getPublicSite(slug) {
      if (state === 'error') unavailable();
      const result = snapshots.get(slug);
      if (!result) throw new ApiError('NOT_FOUND', 'There is no published site at this address.');
      return clone(result);
    },
  };
}

function reset() {
  state = 'data';
  client = createTestClient();
}

reset();

export const testApi = {
  get client() { return client; },
  get state() { return state; },
  set state(value: TestDataState) { state = value; },
  reset,
};

/** Module factory for vi.mock('<path>/api'): forwards every call to the current test client. */
export function mockApiModule() {
  const api = new Proxy({} as ApiClient, {
    get: (_target, prop: keyof ApiClient) => client[prop],
  });
  return { api };
}
