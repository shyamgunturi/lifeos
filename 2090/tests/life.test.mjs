// Tests for the LifeOS 2090 page's logic (run with: node --test 2090/tests/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, briefing, taskState, money, intent, findTask, addTask, completeTask, daysUntil, dayFrac } from '../life.js';

const NOW = new Date(2026, 11, 14, 9, 0); // 14 Dec 2026, 9am
const life = () => seed(NOW);

test('briefing matches the app: events ahead, due, overdue, focus and leading goal', () => {
  const b = briefing(life(), { firstName: 'Alex', now: NOW });
  assert.match(b.spoken, /^Good morning, Alex\./);
  assert.match(b.spoken, /Lecture: Machine Learning at 10:00 and Library study block at 14:00/);
  assert.match(b.spoken, /1 task is due today\. 1 task is overdue\./);
  assert.match(b.spoken, /I'd start with "Finish coursework report"/);
  assert.match(b.spoken, /Launch my side project, is 60% complete/);
  assert.equal(b.stats.next, 'Lecture: Machine Learning · 10:00');
  const late = briefing(life(), { now: new Date(2026, 11, 14, 20, 0) });
  assert.match(late.spoken, /^Good evening/); assert.match(late.spoken, /events for today are done/);
});

test('task states', () => {
  const s = life().tasks.map((t) => taskState(t, NOW));
  assert.deepEqual(s, ['today', 'later', 'later', 'later', 'overdue', 'done', 'done']);
});

test('money counts only this month against each budget', () => {
  const m = money(life(), NOW);
  assert.equal(m.income, 640); assert.equal(Math.round(m.spent * 100) / 100, 537.29);
  const by = Object.fromEntries(m.budgets.map((b) => [b.category, b]));
  assert.equal(by.Food.used, 46.8); assert.equal(by.Housing.level, 'close'); assert.equal(by.Transport.level, 'fine');
});

test('Nova understands the on-device commands', () => {
  assert.deepEqual(intent('Nova, brief me'), { kind: 'briefing' });
  assert.deepEqual(intent("what's on today?"), { kind: 'briefing' });
  assert.deepEqual(intent('show my goals'), { kind: 'view', view: 'goals' });
  assert.deepEqual(intent('open finances'), { kind: 'view', view: 'money' });
  assert.deepEqual(intent('money'), { kind: 'view', view: 'money' });
  assert.deepEqual(intent('add task call the bank tomorrow'), { kind: 'add', title: 'Call the bank', when: 'tomorrow' });
  assert.deepEqual(intent('complete dentist'), { kind: 'complete', query: 'dentist' });
  assert.equal(intent('should I take the job in London or Leeds?'), null);
});

test('adding and completing tasks by voice', () => {
  const l = life();
  assert.equal(findTask(l, 'the dentist thing').title, 'Book dentist appointment');
  completeTask(l, findTask(l, 'dentist').id);
  assert.equal(briefing(l, { now: NOW }).stats.overdue, 0);
  const t = addTask(l, 'Call the bank', 'tomorrow', NOW);
  assert.equal(t.due_date, '2026-12-15'); assert.equal(taskState(t, NOW), 'later');
  assert.equal(findTask(l, 'zzz'), null);
});

test('time helpers', () => {
  assert.equal(daysUntil('2026-12-23', NOW), 9); assert.equal(daysUntil('2026-12-13', NOW), -1);
  assert.equal(dayFrac('18:00'), 0.75);
});
