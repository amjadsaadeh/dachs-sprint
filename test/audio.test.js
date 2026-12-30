import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME, CHORDS, STEPS, midi, stepLength } from '../src/audio.js';
import { TUNE } from '../src/sim.js';

test('every bar of the theme has eight steps and a known chord', () => {
  for (const [chord, line] of THEME) {
    assert.equal(line.trim().split(/\s+/).length, 8, line);
    assert.ok(CHORDS[chord], chord);
  }
  assert.equal(STEPS.length, THEME.length * 8);
});

test('note names become the right pitches', () => {
  assert.equal(midi('A4'), 69);
  assert.equal(midi('C4'), 60);
  assert.equal(midi('G#4'), 68);
});

test('the theme gets quicker with the run but never too quick', () => {
  assert.ok(stepLength(TUNE.startSpeed) > stepLength(TUNE.topSpeed));
  assert.ok(stepLength(TUNE.topSpeed) >= 0.13);
});
