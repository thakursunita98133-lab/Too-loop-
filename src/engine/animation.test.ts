import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlinkAmount,
  computeCameraTransform,
  computeCharacterX,
  computeMouthShape,
} from './animation';
import { createStarterProject } from '../data/presets';

test('computeMouthShape closes when silent and opens dynamically during dialogue', () => {
  assert.equal(computeMouthShape('Hello world', 1.0, 5, false), 'closed');
  assert.equal(computeMouthShape('', 1.0, 5, true), 'closed');
  // Past 90% active span mouth rests closed
  assert.equal(computeMouthShape('Hello world', 4.8, 5, true), 'closed');

  const shapes = new Set<string>();
  for (let t = 0; t < 4.0; t += 0.08) {
    shapes.add(computeMouthShape('Aao dosto jungle adventure shuru karein!', t, 5, true));
  }
  assert.ok(shapes.has('wide') || shapes.has('oh') || shapes.has('open'));
});

test('computeCharacterX smoothly interpolates walk path when targetX is set', () => {
  const project = createStarterProject();
  const walkingRaju = project.scenes[1].characters[0];
  assert.equal(computeCharacterX(walkingRaju, 0), 24);
  assert.equal(computeCharacterX(walkingRaju, 1), 40);
  const mid = computeCharacterX(walkingRaju, 0.5);
  assert.ok(mid > 31 && mid < 33);
});

test('computeCameraTransform returns smooth zoom and focus-speaker offsets', () => {
  const project = createStarterProject();
  const scene = project.scenes[0];

  const zoomStart = computeCameraTransform('zoom-in', 0, scene);
  const zoomEnd = computeCameraTransform('zoom-in', 1, scene);
  assert.equal(zoomStart.zoom, 1);
  assert.ok(zoomEnd.zoom > 1.1);

  const focusEnd = computeCameraTransform('focus-speaker', 1, scene);
  assert.ok(focusEnd.zoom > 1.1);
  // Speaker is Raju on the left (x=30), so offsetX shifts negative
  assert.ok(focusEnd.offsetX < 0);
});

test('computeBlinkAmount stays within [0, 1]', () => {
  for (let t = 0; t < 10; t += 0.05) {
    const b = computeBlinkAmount(t, 0.7);
    assert.ok(b >= 0 && b <= 1);
  }
});
