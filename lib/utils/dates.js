/**
 * Timezone-safe due-date helpers for TaskMatrix.
 *
 * Calendar due dates selected from `<input type="date">` represent local calendar
 * days (`YYYY-MM-DD`). Storing them as UTC midnight (`YYYY-MM-DDT00:00:00.000Z`)
 * while interpreting date-only and midnight-UTC ISO strings by their `YYYY-MM-DD`
 * calendar components prevents off-by-one day shifts across negative and positive
 * UTC offsets.
 */

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIDNIGHT_UTC_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.0+)?(?:Z|\+00(?::?00)?)?$/i;

function pad2(num) {
  return String(num).padStart(2, '0');
}

/**
 * Formats a Date object's local calendar date as `YYYY-MM-DD`.
 * @param {Date} date
 * @returns {string}
 */
export function formatLocalDateISO(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Converts a date input (`YYYY-MM-DD`) or ISO string into canonical midnight-UTC
 * ISO string for PostgreSQL `TIMESTAMPTZ` storage without local timezone shifts.
 * @param {string|Date|null|undefined} value
 * @returns {string|null}
 */
export function toCanonicalDueDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${formatLocalDateISO(value)}T00:00:00.000Z`;
  }

  const trimmed = String(value).trim();
  if (!trimmed) return null;

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}T00:00:00.000Z`;
  }

  const midnightMatch = MIDNIGHT_UTC_REGEX.exec(trimmed);
  if (midnightMatch) {
    return `${midnightMatch[1]}-${midnightMatch[2]}-${midnightMatch[3]}T00:00:00.000Z`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${formatLocalDateISO(parsed)}T00:00:00.000Z`;
}

/**
 * Parses a stored `due_date` into a local midnight `Date` representing the intended
 * calendar day without UTC-offset day shifting.
 * @param {string|Date|null|undefined} dueDateStr
 * @returns {Date|null}
 */
export function parseDueDateLocal(dueDateStr) {
  if (!dueDateStr) return null;

  if (dueDateStr instanceof Date) {
    if (Number.isNaN(dueDateStr.getTime())) return null;
    return new Date(dueDateStr.getFullYear(), dueDateStr.getMonth(), dueDateStr.getDate());
  }

  const trimmed = String(dueDateStr).trim();
  if (!trimmed) return null;

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    return new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3])
    );
  }

  const midnightMatch = MIDNIGHT_UTC_REGEX.exec(trimmed);
  if (midnightMatch) {
    return new Date(
      Number(midnightMatch[1]),
      Number(midnightMatch[2]) - 1,
      Number(midnightMatch[3])
    );
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Converts a stored `due_date` into a `YYYY-MM-DD` string for `<input type="date">`.
 * @param {string|Date|null|undefined} dueDateStr
 * @returns {string}
 */
export function toDateInputValue(dueDateStr) {
  const localDate = parseDueDateLocal(dueDateStr);
  return localDate ? formatLocalDateISO(localDate) : '';
}

/**
 * Classifies a `due_date` relative to today (local calendar day).
 * @param {string|Date|null|undefined} dueDateStr
 * @param {Date} [referenceDate]
 * @returns {{ text: string, isOverdue?: boolean, isToday?: boolean, isUpcoming?: boolean, diffDays: number } | null}
 */
export function classifyDueDate(dueDateStr, referenceDate = new Date()) {
  const due = parseDueDateLocal(dueDateStr);
  if (!due) return null;

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const formattedDate = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  if (diffDays < 0) {
    return { text: `Overdue (${formattedDate})`, isOverdue: true, diffDays };
  }
  if (diffDays === 0) {
    return { text: 'Due Today', isToday: true, diffDays };
  }
  return { text: formattedDate, isUpcoming: true, diffDays };
}

/**
 * Formats a `due_date` for table display (e.g., "Nov 26, 2026").
 * @param {string|Date|null|undefined} dueDateStr
 * @returns {string}
 */
export function formatDueDateLong(dueDateStr) {
  const due = parseDueDateLocal(dueDateStr);
  if (!due) return 'No deadline';

  return due.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
