import { test, expect } from 'bun:test';
const css = await Bun.file(new URL('../src/style.css', import.meta.url)).text();
const renderer = await Bun.file(new URL('../src/renderer.ts', import.meta.url)).text();
function luminance(hex: string) { const rgb = hex.match(/\w\w/g)!.map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; }
const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
test('reference palette gives readable text on opaque base and controls', () => {
  for (const value of ['#17191f', '#22252e', '#252a35', '#f2f3f5', '#a8adbb', '#b7c5ff']) expect(css).toContain(value);
  for (const background of ['17191f', '22252e', '252a35']) for (const text of ['f2f3f5', 'a8adbb', 'b7c5ff']) expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast('ffb8c6', '5b2a34')).toBeGreaterThanOrEqual(4.5);
  expect(contrast('17191f', 'b7c5ff')).toBeGreaterThanOrEqual(4.5);
});
test('focus and motion states remain accessible', () => {
  expect(css).toContain(':focus-visible'); expect(css).toContain('prefers-reduced-motion:reduce'); expect(css).toContain('background:var(--canvas)');
  expect(renderer).toContain('aria-modal="true"'); expect(renderer).toContain("e.key === 'Tab'");
});
test('setup body scrolls independently of its action bar', () => {
  const setup = renderer.slice(renderer.indexOf('function setup('), renderer.indexOf('function renameDialog('));
  expect(setup).toContain('dialog-body'); expect(css).toContain('.dialog-body{min-height:0;overflow:auto;'); expect(css).toContain('.dialog-actions{flex-shrink:0;');
});
test('idle view excludes rejected copy and repeated workflow text', () => {
  for (const rejected of ['On this Mac', 'Separate files, not a security sandbox', 'Two local profiles', 'ONE APP. TWO WORLDS.', 'Switched to Work.']) expect(renderer).not.toContain(rejected);
  const detail = renderer.slice(renderer.indexOf('function detail('), renderer.indexOf('function setup('));
  expect(detail).not.toContain('action-note'); expect(detail).not.toContain('compatibility-line');
  expect(detail).toContain('<details'); expect(detail).not.toContain('<details open'); expect(detail).toContain('Keychain credentials');
});
