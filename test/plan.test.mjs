import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoothTransferError, createDesk } from '../engine/plan.mjs';

const seededShow = readFileSync(new URL('../engine/show.cypher', import.meta.url), 'utf8');

test('the desk traces only the affected entrances and calls the clear cover', () => {
  const plan = createDesk()();
  assert.deepEqual(plan.cues.map(cue => cue.id), ['Q12', 'Q18', 'Q24']);
  assert.equal(plan.recommended.id, 'tess');
  assert.deepEqual(plan.candidates.map(c => [c.id, c.clearCount]), [['jules', 2], ['tess', 3]]);
  assert.equal(plan.candidates[0].conflicts[0].cueId, 'Q12');
  assert.match(plan.handoff, /Call Tess Rowan/);
});

test('the booth transfer changes a real edge and leaves the original plan available', () => {
  const plan = createDesk();
  const relief = plan('ivo');
  const transfer = relief.queries.find(q => q.name === 'Transfer the booth duty');
  assert.deepEqual(transfer.rows, [{ from: 'Jules Park', to: 'Ivo Reed', duty: 'Thunder Sheet' }]);
  assert.equal(relief.recommended.id, 'jules');
  assert.equal(relief.candidates[0].conflicts.length, 0);
  assert.equal(relief.transferTarget.id, 'jules');
  assert.match(relief.handoff, /Booth: Ivo Reed/);
  assert.equal(plan().recommended.id, 'tess');
});

test('moving the thunder sheet to the exact end of Q12 releases first cover', () => {
  const laterDuty = seededShow.replace("start: '20:13', end: '20:15'", "start: '20:14', end: '20:16'");
  const plan = createDesk(laterDuty)();
  assert.equal(plan.boothOperator, 'Jules Park');
  assert.equal(plan.recommended.id, 'jules');
});

test('an overlapping stage appearance also takes a cover out of the running', () => {
  const newTiming = seededShow.replace("start: '20:08', end: '20:10'", "start: '20:41', end: '20:43'");
  const plan = createDesk(newTiming + ', (second)-[:CAST_AS]->(keeper)')();
  assert.equal(plan.recommended, null);
  assert.equal(plan.candidates[1].conflicts[0].duty, 'Bells at Dusk');
  assert.match(plan.handoff, /Hold the Lamplighter call/);
});

test('a cover who calls out stays off the call sheet', () => {
  const plan = createDesk(seededShow + ', (show)-[:CALLED_OUT]->(second)')();
  assert.equal(plan.recommended, null);
  assert.equal(plan.candidates[1].eligible, false);
});

test('booth relief requires training and a free operator', () => {
  const baseline = createDesk();
  assert.throws(() => baseline('tess'), BoothTransferError);
  const alternateShows = [
    seededShow + ', (show)-[:CALLED_OUT]->(foley)',
    seededShow + ", (foley)-[:ASSIGNED_TO]->(:Duty {name: 'Wind machine', start: '20:14', end: '20:17'})",
    seededShow.replace("start: '20:08', end: '20:10'", "start: '20:13', end: '20:14'") + ', (foley)-[:CAST_AS]->(keeper)'
  ];
  for (const show of alternateShows) {
    const plan = createDesk(show);
    assert.equal(plan().transferTarget, null);
    assert.throws(() => plan('ivo'), BoothTransferError);
    assert.equal(plan().booth, 'jules');
  }
});

test('moving the duty in the desk shifts its window in Relate and recalculates the call', () => {
  const plan = createDesk();
  const adjusted = plan('jules', '20:14');
  assert.deepEqual(adjusted.duty, { name: 'Thunder Sheet', start: '20:14', end: '20:16', defaultStart: '20:13', defaultEnd: '20:15' });
  assert.equal(adjusted.recommended.id, 'jules');
  assert.equal(adjusted.candidates[0].conflicts.length, 0);
  assert.match(adjusted.handoff, /Jules Park on Thunder Sheet, 20:14–20:16/);
  const changed = adjusted.queries.find(q => q.name === 'Move the booth cue').rows;
  assert.deepEqual(changed, [{ duty: 'Thunder Sheet', previousStart: '20:13', previousEnd: '20:15', start: '20:14', end: '20:16' }]);
  assert.equal(plan('jules', '20:27').candidates[0].conflicts[0].cueId, 'Q18');
  assert.equal(plan('ivo', '20:27').recommended.id, 'jules');
  assert.equal(plan('jules', '23:57').duty.end, '23:59');
  for (const value of ['20:75', '4:09', '', '23:58', '24:00']) assert.throws(() => plan('jules', value), RangeError);
  assert.equal(plan().duty.start, '20:13');
});
