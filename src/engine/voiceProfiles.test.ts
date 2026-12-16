import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVoiceCacheKey,
  computeAutoFitDuration,
  estimateWavDurationFromBase64,
  getDefaultVoiceStyleForArchetype,
  MAX_TTS_DIALOGUE_CHARS,
  resolveCharacterVoiceProfile,
  validateTtsRequestBody,
} from './voiceProfiles.ts';

test('maps every cartoon character archetype to its distinct default voice style and Gemini voice', () => {
  assert.equal(getDefaultVoiceStyleForArchetype('boy'), 'boy');
  assert.equal(getDefaultVoiceStyleForArchetype('girl'), 'girl');
  assert.equal(getDefaultVoiceStyleForArchetype('sidekick'), 'funny');
  assert.equal(getDefaultVoiceStyleForArchetype('elder'), 'deep');
  assert.equal(getDefaultVoiceStyleForArchetype('grandma'), 'woman');
  assert.equal(getDefaultVoiceStyleForArchetype('woman'), 'woman');
  assert.equal(getDefaultVoiceStyleForArchetype('man'), 'man');
  assert.equal(getDefaultVoiceStyleForArchetype('lion'), 'deep');
  assert.equal(getDefaultVoiceStyleForArchetype('robot'), 'robot');

  const boy = resolveCharacterVoiceProfile('boy', 'boy', 'excited');
  const girl = resolveCharacterVoiceProfile('girl', 'girl', 'happy');
  const funny = resolveCharacterVoiceProfile('funny', 'sidekick', 'laughing');
  const elder = resolveCharacterVoiceProfile('deep', 'elder', 'thinking');
  const grandma = resolveCharacterVoiceProfile('woman', 'grandma', 'happy');
  const woman = resolveCharacterVoiceProfile('woman', 'woman', 'excited');
  const man = resolveCharacterVoiceProfile('man', 'man', 'happy');
  const lion = resolveCharacterVoiceProfile('deep', 'lion', 'excited');
  const robot = resolveCharacterVoiceProfile('robot', 'robot', 'surprised');

  assert.equal(boy?.voiceName, 'Puck');
  assert.equal(girl?.voiceName, 'Kore');
  assert.equal(funny?.voiceName, 'Zephyr');
  assert.equal(elder?.voiceName, 'Charon');
  assert.equal(grandma?.voiceName, 'Kore');
  assert.equal(woman?.voiceName, 'Kore');
  assert.equal(man?.voiceName, 'Charon');
  assert.equal(lion?.voiceName, 'Fenrir');
  assert.equal(robot?.voiceName, 'Fenrir');

  assert.match(boy?.stylePrompt ?? '', /excited/i);
  assert.match(elder?.stylePrompt ?? '', /storyteller/i);
  assert.match(grandma?.stylePrompt ?? '', /Dadi \/ Saas/i);
  assert.match(woman?.stylePrompt ?? '', /Bahu \/ Maa/i);
  assert.match(man?.stylePrompt ?? '', /ad anchor/i);
  assert.match(lion?.stylePrompt ?? '', /lion/i);
  assert.equal(resolveCharacterVoiceProfile('none', 'boy'), null);

  const validWoman = validateTtsRequestBody({
    text: 'Naya herbal tel try karo!',
    voiceStyle: 'woman',
    archetype: 'grandma',
    expression: 'happy',
  });
  assert.equal(validWoman.ok, true);
});

test('buildVoiceCacheKey normalizes whitespace and distinguishes character voices', () => {
  const keyA = buildVoiceCacheKey('  Namaste   dosto! ', 'boy', 'boy', 'happy');
  const keyB = buildVoiceCacheKey('Namaste dosto!', 'boy', 'boy', 'happy');
  const keyC = buildVoiceCacheKey('Namaste dosto!', 'girl', 'girl', 'happy');

  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyC);
});

test('validateTtsRequestBody accepts valid requests and rejects silent, empty, or oversized payloads', () => {
  const ok = validateTtsRequestBody({
    text: 'Namaste dosto! Chalo adventure pe chalte hain!',
    voiceStyle: 'boy',
    archetype: 'boy',
    expression: 'excited',
  });
  assert.equal(ok.ok, true);

  const empty = validateTtsRequestBody({ text: '   ', voiceStyle: 'boy' });
  assert.equal(empty.ok, false);

  const silent = validateTtsRequestBody({ text: 'Hello', voiceStyle: 'none' });
  assert.equal(silent.ok, false);

  const tooLong = validateTtsRequestBody({
    text: 'a'.repeat(MAX_TTS_DIALOGUE_CHARS + 1),
    voiceStyle: 'girl',
  });
  assert.equal(tooLong.ok, false);

  const badArch = validateTtsRequestBody({
    text: 'Hello',
    voiceStyle: 'boy',
    archetype: 'dragon',
  });
  assert.equal(badArch.ok, false);
});

test('estimateWavDurationFromBase64 and computeAutoFitDuration compute accurate lengths', () => {
  // 44-byte header + 48,000 bytes (1.0 second of 24kHz 16-bit mono PCM)
  const buf = Buffer.alloc(44 + 48000);
  const sec = estimateWavDurationFromBase64(buf.toString('base64'));
  assert.equal(sec, 1);

  assert.equal(computeAutoFitDuration(5, 3.2), 5);
  assert.equal(computeAutoFitDuration(5, 6.1), 7);
});
