import { toCanonicalDueDate } from '../utils/dates.js';

/**
 * Supabase Tasks BaaS CRUD Service
 * Sprint 15: Phases 1 & 2 — Create, Read, Update, Delete
 * 
 * Enforces user ownership by injecting and filtering by user_id.
 * Includes graceful schema detection and fallback support.
 */

const LOCAL_STORAGE_KEY_PREFIX = 'taskmatrix_local_tasks_';

function isConnectionOrMissingTableError(error) {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('relation "tasks" does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('fetch failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('enotfound')
  );
}

/**
 * Fetch all tasks owned by the specified user
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} userId
 * @returns {Promise<{ data: Array, error: any, isOfflineOrMissingSchema: boolean }>}
 */
export async function fetchUserTasks(supabase, userId) {
  if (!userId) {
    return { data: [], error: new Error('User ID is required to fetch tasks'), isOfflineOrMissingSchema: false };
  }

  try {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      if (isConnectionOrMissingTableError(error)) {
        const cached = getLocalFallbackTasks(userId);
        return { data: cached, error, isOfflineOrMissingSchema: true };
      }
      return { data: [], error, isOfflineOrMissingSchema: false };
    }

    // Cache successfully fetched tasks locally for offline continuity
    saveLocalFallbackTasks(userId, data || []);
    return { data: data || [], error: null, isOfflineOrMissingSchema: false };
  } catch (err) {
    if (isConnectionOrMissingTableError(err)) {
      const cached = getLocalFallbackTasks(userId);
      return { data: cached, error: err, isOfflineOrMissingSchema: true };
    }
    return { data: [], error: err, isOfflineOrMissingSchema: false };
  }
}

/**
 * Create and persist a new task for the authenticated user
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {Object} payload
 * @param {string} userId
 * @returns {Promise<{ data: Object|null, error: any, isFallback?: boolean }>}
 */
export async function createNewTask(supabase, payload, userId) {
  if (!userId) {
    return { data: null, error: new Error('Authenticated user ID is required to create a task') };
  }

  const trimmedTitle = (payload?.title || '').trim();
  if (!trimmedTitle) {
    return { data: null, error: new Error('Task title is required') };
  }

  const taskPayload = {
    user_id: userId,
    title: trimmedTitle,
    description: (payload?.description || '').trim(),
    status: payload?.status || 'todo',
    priority: payload?.priority || 'medium',
    due_date: toCanonicalDueDate(payload?.due_date),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('tasks')
      .insert([taskPayload])
      .select()
      .single();

    if (error) {
      if (isConnectionOrMissingTableError(error)) {
        return createInLocalFallback(userId, taskPayload);
      }
      return { data: null, error };
    }

    const current = getLocalFallbackTasks(userId);
    saveLocalFallbackTasks(userId, [data, ...current]);
    return { data, error: null };
  } catch (err) {
    if (isConnectionOrMissingTableError(err)) {
      return createInLocalFallback(userId, taskPayload);
    }
    return { data: null, error: err };
  }
}

/**
 * Mutate an existing task owned by the authenticated user
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} taskId
 * @param {Object} updates
 * @param {string} userId
 * @returns {Promise<{ data: Object|null, error: any, isFallback?: boolean }>}
 */
export async function updateExistingTask(supabase, taskId, updates, userId) {
  if (!userId || !taskId) {
    return { data: null, error: new Error('Task ID and User ID are required for update') };
  }

  const updatePayload = {
    ...(updates || {}),
    updated_at: new Date().toISOString(),
  };

  if ('title' in updatePayload) {
    const trimmedTitle = (updatePayload.title || '').trim();
    if (!trimmedTitle) {
      return { data: null, error: new Error('Task title is required') };
    }
    updatePayload.title = trimmedTitle;
  }

  if ('description' in updatePayload && typeof updatePayload.description === 'string') {
    updatePayload.description = updatePayload.description.trim();
  }

  if ('due_date' in updatePayload) {
    updatePayload.due_date = toCanonicalDueDate(updatePayload.due_date);
  }

  // Prevent modifying immutable fields
  delete updatePayload.id;
  delete updatePayload.user_id;
  delete updatePayload.created_at;

  try {
    const { data, error } = await supabase
      .from('tasks')
      .update(updatePayload)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      if (isConnectionOrMissingTableError(error)) {
        return updateInLocalFallback(userId, taskId, updatePayload);
      }
      return { data: null, error };
    }

    if (!data) {
      return {
        data: null,
        error: new Error('Task not found or you do not have permission to update it.'),
      };
    }

    const current = getLocalFallbackTasks(userId);
    saveLocalFallbackTasks(
      userId,
      current.map((t) => (t.id === taskId ? data : t))
    );
    return { data, error: null };
  } catch (err) {
    if (isConnectionOrMissingTableError(err)) {
      return updateInLocalFallback(userId, taskId, updatePayload);
    }
    return { data: null, error: err };
  }
}

/**
 * Permanently delete a task owned by the authenticated user
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} taskId
 * @param {string} userId
 * @returns {Promise<{ success: boolean, error: any, isFallback?: boolean }>}
 */
export async function deleteExistingTask(supabase, taskId, userId) {
  if (!userId || !taskId) {
    return { success: false, error: new Error('Task ID and User ID are required for deletion') };
  }

  try {
    const { data, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('id');

    if (error) {
      if (isConnectionOrMissingTableError(error)) {
        return deleteFromLocalFallback(userId, taskId);
      }
      return { success: false, error };
    }

    // PostgREST returns { data: [], error: null } when 0 rows match (e.g. missing row or RLS block)
    if (!Array.isArray(data) || data.length === 0) {
      return {
        success: false,
        error: new Error('Task not found or you do not have permission to delete it.'),
      };
    }

    const current = getLocalFallbackTasks(userId);
    saveLocalFallbackTasks(
      userId,
      current.filter((t) => t.id !== taskId)
    );
    return { success: true, error: null };
  } catch (err) {
    if (isConnectionOrMissingTableError(err)) {
      return deleteFromLocalFallback(userId, taskId);
    }
    return { success: false, error: err };
  }
}

// ---------------------------------------------------------
// Local Storage Persistence Helpers (Offline / Schema Fallback)
// ---------------------------------------------------------

function createInLocalFallback(userId, taskPayload) {
  const fallbackTask = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'local_' + Date.now(),
    ...taskPayload,
  };
  const current = getLocalFallbackTasks(userId);
  saveLocalFallbackTasks(userId, [fallbackTask, ...current]);
  return { data: fallbackTask, error: null, isFallback: true };
}

function updateInLocalFallback(userId, taskId, updatePayload) {
  const current = getLocalFallbackTasks(userId);
  const existing = current.find((t) => t.id === taskId);
  if (!existing) {
    return {
      data: null,
      error: new Error('Task not found or you do not have permission to update it.'),
      isFallback: true,
    };
  }
  const updatedItem = { ...existing, ...updatePayload };
  saveLocalFallbackTasks(
    userId,
    current.map((t) => (t.id === taskId ? updatedItem : t))
  );
  return { data: updatedItem, error: null, isFallback: true };
}

function deleteFromLocalFallback(userId, taskId) {
  const current = getLocalFallbackTasks(userId);
  if (!current.some((t) => t.id === taskId)) {
    return {
      success: false,
      error: new Error('Task not found or you do not have permission to delete it.'),
      isFallback: true,
    };
  }
  saveLocalFallbackTasks(
    userId,
    current.filter((t) => t.id !== taskId)
  );
  return { success: true, error: null, isFallback: true };
}

export function getLocalFallbackTasks(userId) {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + userId);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to read from localStorage:', e);
  }
  return getDefaultSeedTasks(userId);
}

export function saveLocalFallbackTasks(userId, tasks) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + userId, JSON.stringify(tasks));
  } catch (e) {
    console.error('Failed to write to localStorage:', e);
  }
}

export function getDefaultSeedTasks(userId) {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 2);

  return [
    {
      id: 'seed-task-1',
      user_id: userId,
      title: 'Scaffold Next.js 14 App Architecture',
      description: 'Setup App Router, Tailwind CSS, Zustand, and Supabase SSR authentication client.',
      status: 'done',
      priority: 'high',
      due_date: toCanonicalDueDate(yesterday),
      created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'seed-task-2',
      user_id: userId,
      title: 'Implement BaaS CRUD Data Hydration',
      description: 'Query Supabase tasks table filtered by authenticated user UID and hydrate state.',
      status: 'in_progress',
      priority: 'urgent',
      due_date: toCanonicalDueDate(today),
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    },
    {
      id: 'seed-task-3',
      user_id: userId,
      title: 'Build Recharts Analytical Visualizations',
      description: 'Aggregate task metrics using .reduce() and .map() into dynamic bar and donut charts.',
      status: 'in_progress',
      priority: 'high',
      due_date: toCanonicalDueDate(tomorrow),
      created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'seed-task-4',
      user_id: userId,
      title: 'Configure Row-Level Security (RLS) on Supabase',
      description: 'Enforce strict auth.uid() = user_id policies for SELECT, INSERT, UPDATE, DELETE.',
      status: 'todo',
      priority: 'urgent',
      due_date: toCanonicalDueDate(nextWeek),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'seed-task-5',
      user_id: userId,
      title: 'Record 3-Minute QA CRUD Lifecycle Demo',
      description: 'Demonstrate Create, Read, Update, Delete with safety modal and analytical charts.',
      status: 'todo',
      priority: 'medium',
      due_date: toCanonicalDueDate(nextWeek),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
}
