import { formatLocalDateISO, parseDueDateLocal } from './dates.js';

/**
 * Data Aggregation & Analytics Utilities
 * Sprint 15: Phase 3 — Data Analytics & Visualization
 * 
 * Uses standard JavaScript Array.prototype.reduce() and Array.prototype.map()
 * to aggregate raw BaaS task data into dynamic analytical metrics.
 */

/**
 * Aggregates task distribution by status using .reduce()
 * @param {Array} tasks - Array of task objects
 * @returns {Array<{ status: string, name: string, count: number, fill: string }>}
 */
export function computeStatusDistribution(tasks = []) {
  const counts = (tasks || []).reduce(
    (acc, task) => {
      const status = task?.status || 'todo';
      if (acc[status] !== undefined) {
        acc[status] += 1;
      } else {
        acc.todo += 1;
      }
      return acc;
    },
    { todo: 0, in_progress: 0, done: 0 }
  );

  return [
    { status: 'todo', name: 'To Do', count: counts.todo, fill: '#64748b' },
    { status: 'in_progress', name: 'In Progress', count: counts.in_progress, fill: '#6366f1' },
    { status: 'done', name: 'Done', count: counts.done, fill: '#10b981' },
  ];
}

/**
 * Aggregates task distribution by priority using .reduce()
 * @param {Array} tasks - Array of task objects
 * @returns {Array<{ priority: string, name: string, count: number, fill: string }>}
 */
export function computePriorityDistribution(tasks = []) {
  const counts = (tasks || []).reduce(
    (acc, task) => {
      const priority = task?.priority || 'medium';
      if (acc[priority] !== undefined) {
        acc[priority] += 1;
      } else {
        acc.medium += 1;
      }
      return acc;
    },
    { low: 0, medium: 0, high: 0, urgent: 0 }
  );

  return [
    { priority: 'low', name: 'Low', count: counts.low, fill: '#94a3b8' },
    { priority: 'medium', name: 'Medium', count: counts.medium, fill: '#3b82f6' },
    { priority: 'high', name: 'High', count: counts.high, fill: '#f59e0b' },
    { priority: 'urgent', name: 'Urgent', count: counts.urgent, fill: '#ef4444' },
  ];
}

/**
 * Computes overall completion summary metrics
 * @param {Array} tasks - Array of task objects
 * @returns {{ total: number, completed: number, inProgress: number, todo: number, completionRate: number }}
 */
export function computeCompletionMetrics(tasks = []) {
  const list = tasks || [];
  const total = list.length;

  const statusCounts = list.reduce(
    (acc, task) => {
      const s = task?.status;
      if (s === 'done') acc.completed += 1;
      else if (s === 'in_progress') acc.inProgress += 1;
      else acc.todo += 1;
      return acc;
    },
    { completed: 0, inProgress: 0, todo: 0 }
  );

  const completionRate = total > 0 ? Math.round((statusCounts.completed / total) * 100) : 0;

  return {
    total,
    completed: statusCounts.completed,
    inProgress: statusCounts.inProgress,
    todo: statusCounts.todo,
    completionRate,
  };
}

/**
 * Computes task health & due date status using .reduce()
 * @param {Array} tasks - Array of task objects
 * @returns {Array<{ category: string, name: string, count: number, fill: string }>}
 */
export function computeDeadlineHealth(tasks = []) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const healthCounts = (tasks || []).reduce(
    (acc, task) => {
      if (task?.status === 'done') {
        acc.completed += 1;
        return acc;
      }

      if (!task?.due_date) {
        acc.no_deadline += 1;
        return acc;
      }

      const due = parseDueDateLocal(task.due_date);
      if (!due) {
        acc.no_deadline += 1;
        return acc;
      }

      const diffTime = due.getTime() - now.getTime();
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        acc.overdue += 1;
      } else if (diffDays === 0) {
        acc.due_today += 1;
      } else {
        acc.on_track += 1;
      }

      return acc;
    },
    { overdue: 0, due_today: 0, on_track: 0, completed: 0, no_deadline: 0 }
  );

  return [
    { category: 'overdue', name: 'Overdue', count: healthCounts.overdue, fill: '#ef4444' },
    { category: 'due_today', name: 'Due Today', count: healthCounts.due_today, fill: '#f59e0b' },
    { category: 'on_track', name: 'Upcoming', count: healthCounts.on_track, fill: '#3b82f6' },
    { category: 'completed', name: 'Completed', count: healthCounts.completed, fill: '#10b981' },
  ];
}

function toLocalDayKey(timestamp) {
  if (!timestamp) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(timestamp).trim())) {
    return String(timestamp).trim();
  }
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatLocalDateISO(parsed);
}

/**
 * Computes task creation velocity over the last 7 days using .reduce() and .map()
 * @param {Array} tasks - Array of task objects
 * @returns {Array<{ date: string, label: string, created: number, completed: number }>}
 */
export function computeWeeklyVelocity(tasks = []) {
  const days = [];
  const now = new Date();

  // Generate the last 7 local calendar days
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const dateStr = formatLocalDateISO(d);
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
    days.push({ date: dateStr, label: dayLabel, created: 0, completed: 0 });
  }

  const dayMap = (tasks || []).reduce((acc, task) => {
    const createdDate = toLocalDayKey(task?.created_at);
    if (createdDate) {
      if (!acc[createdDate]) acc[createdDate] = { created: 0, completed: 0 };
      acc[createdDate].created += 1;
    }
    if (task?.status === 'done') {
      const completedDate = toLocalDayKey(task?.updated_at);
      if (completedDate) {
        if (!acc[completedDate]) acc[completedDate] = { created: 0, completed: 0 };
        acc[completedDate].completed += 1;
      }
    }
    return acc;
  }, {});

  return days.map((day) => ({
    date: day.date,
    label: day.label,
    created: dayMap[day.date]?.created || 0,
    completed: dayMap[day.date]?.completed || 0,
  }));
}
