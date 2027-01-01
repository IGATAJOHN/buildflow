import { describe, expect, it } from 'vitest';
import { listGeneratedPages, renderGeneratedPage } from './generatedSite';

const files = {
  'index.html':
    '<html><head><base href="https://evil.example"><meta http-equiv="refresh" content="0;url=https://evil.example">' +
    '<link rel="stylesheet" href="./style.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lora">' +
    '<script src="script.js" defer></script><script src="https://evil.example/x.js"></script></head><body><h1 id="top">Hi</h1></body></html>',
  'style.css': 'h1{color:red}</style><b>',
  'script.js': 'var s="</script>";',
  'our-menu.html': '<h1>Menu</h1>',
  'about.html': '<h1>About</h1>',
};

describe('renderGeneratedPage', () => {
  const doc = new DOMParser().parseFromString(renderGeneratedPage(files, 'index.html'), 'text/html');

  it('inlines local styles and scripts without letting them break out', () => {
    expect(doc.querySelector('style')?.textContent).toContain('h1{color:red}');
    expect(doc.querySelector('b')).toBeNull();
    const scripts = [...doc.querySelectorAll('script')];
    expect(scripts[0].textContent).toBe('var s="<\\/script>";');
    expect(scripts[0].closest('body')).not.toBeNull();
  });

  it('applies the content policy first and removes redirects, base tags and remote scripts', () => {
    expect(doc.head.firstElementChild?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    expect(doc.querySelectorAll('meta[http-equiv]')).toHaveLength(1);
    expect(doc.querySelector('base')).toBeNull();
    expect(doc.querySelector('script[src]')).toBeNull();
    expect(doc.querySelector('link[href^="https://fonts.googleapis.com"]')).not.toBeNull();
  });

  it('only accepts plain ids to scroll to', () => {
    expect(renderGeneratedPage(files, 'index.html', 'top')).toContain("getElementById('top')");
    expect(renderGeneratedPage(files, 'index.html', "x');alert(1)//")).not.toContain('alert(1)');
  });
});

it('lists pages with home first', () => {
  expect(listGeneratedPages(files)).toEqual([
    { path: 'index.html', title: 'Home' },
    { path: 'about.html', title: 'About' },
    { path: 'our-menu.html', title: 'Our menu' },
  ]);
});
