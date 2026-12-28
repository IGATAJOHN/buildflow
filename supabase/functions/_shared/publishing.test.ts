import { assert, assertEquals, assertFalse } from '@std/assert';
import { allChecksPassed, buildSnapshot, findHomePage, runPublishChecks } from './publishing.ts';
import { makePage, makePublishablePages, makeSection, makeSite } from './test_utils.ts';

const passedById = (checks: ReturnType<typeof runPublishChecks>) =>
  Object.fromEntries(checks.map((c) => [c.id, c.passed]));

Deno.test('runPublishChecks: all pass for a ready site', () => {
  const checks = runPublishChecks(makeSite(), makePublishablePages());
  assertEquals(checks.map((c) => c.id), ['site-name', 'home-page', 'home-content', 'slug-format']);
  assert(allChecksPassed(checks));
});

Deno.test('runPublishChecks: blank name fails', () => {
  const checks = runPublishChecks(makeSite({ name: '   ' }), makePublishablePages());
  assertEquals(passedById(checks)['site-name'], false);
  assertFalse(allChecksPassed(checks));
});

Deno.test('runPublishChecks: missing home page fails home-page and home-content', () => {
  const pages = makePublishablePages().filter((p) => !p.is_home);
  const result = passedById(runPublishChecks(makeSite(), pages));
  assertEquals(result['home-page'], false);
  assertEquals(result['home-content'], false);
});

Deno.test('runPublishChecks: home page needs a visible section with a heading', async (t) => {
  const cases = {
    'no sections': [],
    'only hidden sections': [makeSection({ visible: false })],
    'only blank headings': [makeSection({ heading: '  ' })],
  };
  for (const [name, sections] of Object.entries(cases)) {
    await t.step(name, () => {
      const result = passedById(runPublishChecks(makeSite(), [makePage({ sections })]));
      assertEquals(result['home-page'], true);
      assertEquals(result['home-content'], false);
    });
  }
});

Deno.test('runPublishChecks: slug format', async (t) => {
  for (
    const slug of ['ab', 'Upper', 'has_underscore', '-lead', 'trail-', 'dou--ble', 'a'.repeat(64)]
  ) {
    await t.step(`rejects ${slug}`, () => {
      assertEquals(
        passedById(runPublishChecks(makeSite({ slug }), makePublishablePages()))['slug-format'],
        false,
      );
    });
  }
  for (const slug of ['abc', 'shop-42', 'a'.repeat(63)]) {
    await t.step(`accepts ${slug}`, () => {
      assertEquals(
        passedById(runPublishChecks(makeSite({ slug }), makePublishablePages()))['slug-format'],
        true,
      );
    });
  }
});

Deno.test('runPublishChecks: every check has a label and message', () => {
  for (const check of runPublishChecks(makeSite({ name: '' }), [])) {
    assert(check.label.length > 0);
    assert(check.message.length > 0);
  }
});

Deno.test('findHomePage: picks the lowest-position home page', () => {
  const pages = [
    makePage({ id: 'b', position: 5, is_home: true }),
    makePage({ id: 'a', position: 1, is_home: true }),
  ];
  assertEquals(findHomePage(pages)?.id, 'a');
  assertEquals(findHomePage([makePage({ is_home: false })]), undefined);
});

Deno.test('buildSnapshot: orders pages and sections by position and drops hidden sections', () => {
  const snapshot = buildSnapshot(makeSite(), makePublishablePages());
  assertEquals(snapshot, {
    name: 'Northline Cycle Repair',
    theme: { preset: 'evergreen', accent: 'citrus' },
    pages: [
      {
        title: 'Home',
        path: 'home',
        isHome: true,
        sections: [
          { kind: 'hero', heading: 'Fast, friendly repairs', body: 'Body', data: {} },
          {
            kind: 'contact',
            heading: 'Visit us',
            body: 'Body',
            data: { address: '1 Main St', phone: '555-0100' },
          },
        ],
      },
      {
        title: 'Services',
        path: 'services',
        isHome: false,
        sections: [
          {
            kind: 'services',
            heading: 'What we fix',
            body: 'Body',
            data: { items: ['Flats', 'Brakes'] },
          },
        ],
      },
    ],
  });
});

Deno.test('buildSnapshot: contains no ids or owner data and does not mutate input', () => {
  const pages = makePublishablePages();
  const before = structuredClone(pages);
  const snapshot = buildSnapshot(makeSite(), pages);
  const text = JSON.stringify(snapshot);
  for (const key of ['"id"', 'owner_id', 'page_id', 'site_id', 'position', 'visible']) {
    assertFalse(text.includes(key), `snapshot leaked ${key}`);
  }
  assertEquals(pages, before);
  // Snapshot data is a copy, not a reference to the draft.
  (pages[0].sections[0].data as { items: string[] }).items.push('mutated');
  assertFalse(JSON.stringify(snapshot).includes('mutated'));
});
