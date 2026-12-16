import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankScene,
  deleteSceneAt,
  duplicateSceneAt,
  extractScriptSpeakers,
  formatTimecode,
  getSceneStartTimes,
  getTotalDuration,
  matchPresetByName,
  parseScriptToScenes,
  reorderScene,
  resolveTimeToScene,
  sanitizeSceneDuration,
} from './timeline';
import { createStarterProject } from '../data/presets';

test('getTotalDuration supports unlimited long multi-scene videos (over 1 hour)', () => {
  const base = createBlankScene(1);
  // 120 scenes x 45 seconds = 5400 seconds (1 hour 30 minutes)
  const longScenes = Array.from({ length: 120 }, (_, i) => ({
    ...base,
    id: `scene-${i}`,
    duration: 45,
  }));
  assert.equal(getTotalDuration(longScenes), 5400);
  assert.equal(formatTimecode(5400), '01:30:00');
  assert.equal(formatTimecode(125.4), '02:05.4');
});

test('sanitizeSceneDuration enforces minimum without any upper time limit', () => {
  assert.equal(sanitizeSceneDuration(0), 0.5);
  assert.equal(sanitizeSceneDuration(-10), 0.5);
  assert.equal(sanitizeSceneDuration(600), 600);
  assert.equal(sanitizeSceneDuration(7200), 7200);
});

test('resolveTimeToScene maps global timestamps and transition windows accurately', () => {
  const project = createStarterProject();
  const starts = getSceneStartTimes(project.scenes);
  assert.deepEqual(starts, [0, 7, 15, 23]);

  const atStart = resolveTimeToScene(project.scenes, 3.5);
  assert.ok(atStart);
  assert.equal(atStart.sceneIndex, 0);
  assert.equal(atStart.localTime, 3.5);
  assert.equal(atStart.progress, 0.5);

  const inTransition = resolveTimeToScene(project.scenes, 7.2);
  assert.ok(inTransition);
  assert.equal(inTransition.sceneIndex, 1);
  assert.ok(inTransition.transitionProgress > 0 && inTransition.transitionProgress < 1);
  assert.equal(inTransition.previousScene?.id, project.scenes[0].id);

  const atEnd = resolveTimeToScene(project.scenes, 999);
  assert.ok(atEnd);
  assert.equal(atEnd.sceneIndex, 3);
  assert.equal(atEnd.progress, 1);
});

test('scene CRUD: duplicate, reorder, and delete preserve integrity', () => {
  const project = createStarterProject();
  const { scenes: afterDup, insertedIndex } = duplicateSceneAt(project.scenes, 1);
  assert.equal(afterDup.length, 5);
  assert.equal(insertedIndex, 2);
  assert.notEqual(afterDup[1].id, afterDup[2].id);

  const reordered = reorderScene(afterDup, 0, 3);
  assert.equal(reordered[3].id, afterDup[0].id);

  const { scenes: afterDel, nextActiveIndex } = deleteSceneAt(reordered, 4);
  assert.equal(afterDel.length, 4);
  assert.equal(nextActiveIndex, 3);

  // Never delete the final remaining scene
  const single = [project.scenes[0]];
  const keepOne = deleteSceneAt(single, 0);
  assert.equal(keepOne.scenes.length, 1);
});

test('parseScriptToScenes converts long multi-character scripts with backdrop markers into timed scenes', () => {
  const script = `
[village]
Raju: Namaste dosto! Aaj hum naya safar shuru kar rahe hain.
Chinki: Wah! Kya hum jungle ke paar bhi jayenge?
[forest]
Sheru: Haan bilkul! Main raasta dikhaunga haha!
`;
  const scenes = parseScriptToScenes(script);
  assert.equal(scenes.length, 3);
  assert.equal(scenes[0].backdrop, 'village');
  assert.equal(scenes[1].backdrop, 'village');
  assert.equal(scenes[2].backdrop, 'forest');
  assert.equal(scenes[2].transition, 'slide');
  assert.equal(scenes[0].characters.length, 2); // speaker + companion listener
  assert.equal(scenes[0].characters[0].name, 'Raju');
  assert.equal(scenes[2].characters[0].expression, 'laughing');
  assert.ok(getTotalDuration(scenes) >= 10.5);
});

test('matchPresetByName and parseScriptToScenes support Indian family ad roles and custom overrides', () => {
  assert.equal(matchPresetByName('Saas Maa').archetype, 'grandma');
  assert.equal(matchPresetByName('Sasur Ji').archetype, 'elder');
  assert.equal(matchPresetByName('Dada Ji').archetype, 'elder');
  assert.equal(matchPresetByName('Dadi Maa').archetype, 'grandma');
  assert.equal(matchPresetByName('Bahu').archetype, 'woman');
  assert.equal(matchPresetByName('Papa').archetype, 'man');
  assert.equal(matchPresetByName('Bachhe').archetype, 'boy');

  const adScript = `
[home]
Saas Maa: Bahu, aaj chai itni jaldi kaise ban gayi?
Bahu: Maa ji, naye masala powder ka jaadu hai!
Sasur Ji: Wah, khushboo toh lajawab hai!
Dada Ji: Aur bachhe bhi school ke liye ready hain!
Dadi Maa: Bilkul! Har ghar ki pasand!
Bachhe: Yay! Ab hum sab khush hain!
`;
  const detected = extractScriptSpeakers(adScript);
  assert.equal(detected.length, 6);

  const overrides = { 'saas maa': 'bolt', bachhe: 'chinki' };
  const scenes = parseScriptToScenes(adScript, { characterOverrides: overrides });
  assert.equal(scenes.length, 6);
  assert.equal(scenes[0].characters[0].name, 'Saas Maa');
  assert.equal(scenes[0].characters[0].archetype, 'robot');
  assert.equal(scenes[5].characters[0].archetype, 'girl');
  assert.equal(scenes[1].voiceStyle, 'woman');
  assert.equal(scenes[2].voiceStyle, 'man');
});
