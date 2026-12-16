import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterProject } from '../data/presets';
import { loadSavedProjects } from './storage';

test('createStarterProject defaults to Ghibli style, AI voices ON, and background music OFF', () => {
  const starter = createStarterProject();
  assert.equal(starter.renderStyle, 'ghibli');
  assert.equal(starter.bgmEnabled, false);
  assert.equal(starter.voiceSynthEnabled, true);
  assert.ok(starter.scenes.length >= 4);
});

test('loadSavedProjects migrates legacy projects without renderStyle once to Ghibli and music OFF', () => {
  const store = new Map<string, string>();
  const legacyProject = {
    ...createStarterProject(),
    id: 'legacy_1',
    bgmEnabled: true,
    voiceSynthEnabled: false,
  };
  delete (legacyProject as { renderStyle?: string }).renderStyle;
  store.set('tooncraft_studio_projects_v1', JSON.stringify([legacyProject]));

  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };

  const migrated = loadSavedProjects();
  assert.equal(migrated[0].renderStyle, 'ghibli');
  assert.equal(migrated[0].bgmEnabled, false);
  assert.equal(migrated[0].voiceSynthEnabled, true);

  // Subsequent user choice (e.g. switching to 3D and turning BGM on) is preserved
  const updated = [{ ...migrated[0], renderStyle: '3d', bgmEnabled: true }];
  store.set('tooncraft_studio_projects_v1', JSON.stringify(updated));
  const reloaded = loadSavedProjects();
  assert.equal(reloaded[0].renderStyle, '3d');
  assert.equal(reloaded[0].bgmEnabled, true);
});
