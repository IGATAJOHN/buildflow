import { describe, expect, it } from 'vitest';
import { allChecksPassed, runPublishChecks } from './publishChecks';
import type { Page, Section } from '../types/domain';

const section = (over: Partial<Section> = {}): Section => ({
  id: 's1',
  pageId: 'p1',
  kind: 'hero',
  heading: 'Ride farther, repair local',
  body: '',
  position: 0,
  visible: true,
  data: {},
  ...over,
});

const home = (sections: Section[]): Page => ({ id: 'p1', siteId: 'x', title: 'Home', path: 'home', position: 0, isHome: true, sections });

describe('runPublishChecks', () => {
  it('passes for a complete site and uses the backend check ids', () => {
    const checks = runPublishChecks({ name: 'Northline Cycle Repair', slug: 'northline-cycle' }, [
      home([section(), section({ id: 's2', kind: 'services', position: 1 }), section({ id: 's3', kind: 'contact', position: 2 })]),
    ]);
    expect(checks.map((c) => c.id)).toEqual(['site-name', 'home-page', 'home-content', 'slug-format']);
    expect(allChecksPassed(checks)).toBe(true);
    expect(checks.find((c) => c.id === 'home-content')?.value).toBe('Hero, Services, and contact');
  });

  it('fails when the name is blank', () => {
    const checks = runPublishChecks({ name: '  ', slug: 'ok-slug' }, [home([section()])]);
    expect(checks.find((c) => c.id === 'site-name')?.passed).toBe(false);
  });

  it('fails without a home page', () => {
    const checks = runPublishChecks({ name: 'A', slug: 'ok-slug' }, []);
    expect(checks.find((c) => c.id === 'home-page')?.passed).toBe(false);
    expect(checks.find((c) => c.id === 'home-content')?.passed).toBe(false);
  });

  it('ignores hidden sections and sections without a heading', () => {
    const checks = runPublishChecks({ name: 'A', slug: 'ok-slug' }, [
      home([section({ visible: false }), section({ id: 's2', heading: '   ' })]),
    ]);
    expect(checks.find((c) => c.id === 'home-content')?.passed).toBe(false);
  });

  it('fails an invalid slug', () => {
    const checks = runPublishChecks({ name: 'A', slug: 'Bad Slug' }, [home([section()])]);
    expect(checks.find((c) => c.id === 'slug-format')?.passed).toBe(false);
  });
});
