import test from 'node:test';
import assert from 'node:assert/strict';

import {
  toCanonicalDueDate,
  parseDueDateLocal,
  toDateInputValue,
  classifyDueDate,
  formatDueDateLong,
} from '../lib/utils/dates.js';

test('Dates: toCanonicalDueDate preserves YYYY-MM-DD calendar date as UTC midnight', () => {
  assert.equal(toCanonicalDueDate('2026-11-26'), '2026-11-26T00:00:00.000Z');
  assert.equal(toCanonicalDueDate('2026-01-05T00:00:00+00:00'), '2026-01-05T00:00:00.000Z');
  assert.equal(toCanonicalDueDate(''), null);
  assert.equal(toCanonicalDueDate(null), null);
});

test('Dates: parseDueDateLocal and toDateInputValue avoid timezone off-by-one shifts for midnight UTC', () => {
  const parsedZ = parseDueDateLocal('2026-11-26T00:00:00.000Z');
  assert.equal(parsedZ.getFullYear(), 2026);
  assert.equal(parsedZ.getMonth(), 10); // November (0-indexed)
  assert.equal(parsedZ.getDate(), 26);

  const parsedOffset = parseDueDateLocal('2026-03-01T00:00:00+00:00');
  assert.equal(parsedOffset.getFullYear(), 2026);
  assert.equal(parsedOffset.getMonth(), 2); // March
  assert.equal(parsedOffset.getDate(), 1);

  assert.equal(toDateInputValue('2026-11-26T00:00:00+00:00'), '2026-11-26');
  assert.equal(toDateInputValue('2026-11-26'), '2026-11-26');
  assert.equal(toDateInputValue('invalid-date'), '');
});

test('Dates: classifyDueDate accurately marks overdue, today, and upcoming relative to local day', () => {
  const reference = new Date(2026, 10, 26, 22, 45, 0); // Nov 26, 2026 at 22:45 local

  const todayStatus = classifyDueDate('2026-11-26T00:00:00.000Z', reference);
  assert.equal(todayStatus.isToday, true);
  assert.equal(todayStatus.text, 'Due Today');
  assert.equal(todayStatus.diffDays, 0);

  const overdueStatus = classifyDueDate('2026-11-25T00:00:00.000Z', reference);
  assert.equal(overdueStatus.isOverdue, true);
  assert.equal(overdueStatus.diffDays, -1);

  const upcomingStatus = classifyDueDate('2026-11-27T00:00:00.000Z', reference);
  assert.equal(upcomingStatus.isUpcoming, true);
  assert.equal(upcomingStatus.diffDays, 1);
});

test('Dates: formatDueDateLong formats calendar date consistently without day shift', () => {
  assert.equal(formatDueDateLong('2026-11-26T00:00:00+00:00'), 'Nov 26, 2026');
  assert.equal(formatDueDateLong(null), 'No deadline');
});
