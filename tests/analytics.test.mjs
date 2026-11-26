import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeStatusDistribution,
  computePriorityDistribution,
  computeCompletionMetrics,
  computeDeadlineHealth,
  computeWeeklyVelocity,
} from '../lib/utils/analytics.js';

test('Analytics: computeStatusDistribution accurately aggregates status counts using .reduce()', () => {
  const mockTasks = [
    { id: '1', status: 'todo' },
    { id: '2', status: 'todo' },
    { id: '3', status: 'in_progress' },
    { id: '4', status: 'done' },
    { id: '5', status: 'done' },
    { id: '6', status: 'done' },
  ];

  const distribution = computeStatusDistribution(mockTasks);

  const todo = distribution.find((d) => d.status === 'todo');
  const inProgress = distribution.find((d) => d.status === 'in_progress');
  const done = distribution.find((d) => d.status === 'done');

  assert.equal(todo.count, 2);
  assert.equal(inProgress.count, 1);
  assert.equal(done.count, 3);
});

test('Analytics: computeStatusDistribution handles empty array without crashing', () => {
  const distribution = computeStatusDistribution([]);
  assert.equal(distribution.length, 3);
  distribution.forEach((item) => assert.equal(item.count, 0));
});

test('Analytics: computePriorityDistribution accurately tallies priorities', () => {
  const mockTasks = [
    { id: '1', priority: 'urgent' },
    { id: '2', priority: 'urgent' },
    { id: '3', priority: 'high' },
    { id: '4', priority: 'medium' },
    { id: '5', priority: 'low' },
  ];

  const distribution = computePriorityDistribution(mockTasks);

  const urgent = distribution.find((d) => d.priority === 'urgent');
  const high = distribution.find((d) => d.priority === 'high');
  const medium = distribution.find((d) => d.priority === 'medium');
  const low = distribution.find((d) => d.priority === 'low');

  assert.equal(urgent.count, 2);
  assert.equal(high.count, 1);
  assert.equal(medium.count, 1);
  assert.equal(low.count, 1);
});

test('Analytics: computeCompletionMetrics computes completion rate percentage correctly', () => {
  const mockTasks = [
    { id: '1', status: 'todo' },
    { id: '2', status: 'in_progress' },
    { id: '3', status: 'done' },
    { id: '4', status: 'done' },
  ];

  const metrics = computeCompletionMetrics(mockTasks);

  assert.equal(metrics.total, 4);
  assert.equal(metrics.completed, 2);
  assert.equal(metrics.inProgress, 1);
  assert.equal(metrics.todo, 1);
  assert.equal(metrics.completionRate, 50); // 2 out of 4 is 50%
});

test('Analytics: computeCompletionMetrics handles 0 total tasks without dividing by zero', () => {
  const metrics = computeCompletionMetrics([]);
  assert.equal(metrics.total, 0);
  assert.equal(metrics.completed, 0);
  assert.equal(metrics.completionRate, 0);
});

test('Analytics: computeDeadlineHealth flags overdue tasks and completed tasks', () => {
  const yesterday = new Date(Date.now() - 86400000 * 2).toISOString();
  const nextWeek = new Date(Date.now() + 86400000 * 5).toISOString();

  const mockTasks = [
    { id: '1', status: 'todo', due_date: yesterday }, // Overdue
    { id: '2', status: 'in_progress', due_date: nextWeek }, // Upcoming
    { id: '3', status: 'done', due_date: yesterday }, // Completed (not overdue)
  ];

  const health = computeDeadlineHealth(mockTasks);

  const overdue = health.find((h) => h.category === 'overdue');
  const upcoming = health.find((h) => h.category === 'on_track');
  const completed = health.find((h) => h.category === 'completed');

  assert.equal(overdue.count, 1);
  assert.equal(upcoming.count, 1);
  assert.equal(completed.count, 1);
});

test('Analytics: computeWeeklyVelocity generates 7 consecutive day entries', () => {
  const velocity = computeWeeklyVelocity([]);
  assert.equal(velocity.length, 7);
  velocity.forEach((day) => {
    assert.ok(day.date);
    assert.ok(day.label);
    assert.equal(typeof day.created, 'number');
    assert.equal(typeof day.completed, 'number');
  });
});
