import { test, expect } from 'bun:test';
import { matchingApp } from '../src/foreground';
test('foreground matching never switches a different copy with the same bundle ID', () => {
  const app = { bundleId: 'test.editor', appPath: '/Applications/Editor.app', id: 'saved' };
  expect(matchingApp([app], app)?.id).toBe('saved');
  expect(matchingApp([app], { ...app, appPath: '/Applications/Other Editor.app' })).toBeUndefined();
  expect(matchingApp([app], { ...app, bundleId: 'other.editor' })).toBeUndefined();
  expect(matchingApp([app], null)).toBeUndefined();
  expect(matchingApp([], app)).toBeUndefined();
});
