import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createNewTask,
  updateExistingTask,
  deleteExistingTask,
  fetchUserTasks,
  getDefaultSeedTasks,
} from '../lib/supabase/tasks.js';

// In-memory mock database to verify Supabase contracts & data ownership rules
class MockSupabaseDB {
  constructor(initialData = []) {
    this.tableData = [...initialData];
  }

  from(tableName) {
    if (tableName !== 'tasks') {
      throw new Error(`Table ${tableName} not recognized`);
    }

    const self = this;

    return {
      select: (fields = '*') => {
        let currentFilter = null;
        return {
          eq: (column, value) => {
            currentFilter = { column, value };
            return {
              order: (orderCol, { ascending } = {}) => {
                const results = self.tableData.filter((row) => row[column] === value);
                return Promise.resolve({ data: results, error: null });
              },
            };
          },
        };
      },
      insert: (rows) => {
        const inserted = rows.map((r, i) => ({
          id: r.id || `task-uuid-${Date.now()}-${i}`,
          ...r,
        }));
        self.tableData.push(...inserted);

        return {
          select: () => ({
            single: () => Promise.resolve({ data: inserted[0], error: null }),
          }),
        };
      },
      update: (updates) => ({
        eq: (col1, val1) => ({
          eq: (col2, val2) => ({
            select: () => ({
              single: () => {
                const index = self.tableData.findIndex(
                  (r) => r[col1] === val1 && r[col2] === val2
                );
                if (index === -1) {
                  return Promise.resolve({
                    data: null,
                    error: { message: 'Row not found or user unauthorized' },
                  });
                }
                self.tableData[index] = { ...self.tableData[index], ...updates };
                return Promise.resolve({ data: self.tableData[index], error: null });
              },
            }),
          }),
        }),
      }),
      delete: () => ({
        eq: (col1, val1) => ({
          eq: (col2, val2) => ({
            select: () => {
              const index = self.tableData.findIndex(
                (r) => r[col1] === val1 && r[col2] === val2
              );
              if (index === -1) {
                return Promise.resolve({
                  data: [],
                  error: null,
                });
              }
              const [deleted] = self.tableData.splice(index, 1);
              return Promise.resolve({ data: [deleted], error: null });
            },
          }),
        }),
      }),
    };
  }
}

test('CRUD Scenario 1: Data Hydration (Read) fetches tasks strictly owned by current user UID', async () => {
  const userA = 'user-uuid-111';
  const userB = 'user-uuid-222';

  const mockDB = new MockSupabaseDB([
    { id: 't1', user_id: userA, title: 'User A Task 1', status: 'todo' },
    { id: 't2', user_id: userA, title: 'User A Task 2', status: 'in_progress' },
    { id: 't3', user_id: userB, title: 'User B Secret Task', status: 'done' },
  ]);

  const { data, error } = await fetchUserTasks(mockDB, userA);

  assert.equal(error, null);
  assert.equal(data.length, 2);
  assert.equal(data[0].user_id, userA);
  assert.equal(data[1].user_id, userA);
  // Verify user B task was not leaked
  assert.equal(data.find((t) => t.id === 't3'), undefined);
});

test('CRUD Scenario 2: Data Ownership rejection when user attempts to access unowned tasks', async () => {
  const unauthorizedUserId = 'unauthorized-user-999';
  const mockDB = new MockSupabaseDB([
    { id: 't1', user_id: 'legit-user', title: 'Private Spec', status: 'todo' },
  ]);

  const { data } = await fetchUserTasks(mockDB, unauthorizedUserId);
  assert.equal(data.length, 0);
});

test('CRUD Scenario 3: Payload Injection (Create) validates title, assigns user_id and persists to DB', async () => {
  const userId = 'creator-uuid-456';
  const mockDB = new MockSupabaseDB([]);

  const payload = {
    title: 'New Agile Task',
    description: 'Detailed acceptance criteria',
    status: 'todo',
    priority: 'urgent',
    due_date: '2026-11-20T00:00:00.000Z',
  };

  const { data, error } = await createNewTask(mockDB, payload, userId);

  assert.equal(error, null);
  assert.ok(data);
  assert.equal(data.title, 'New Agile Task');
  assert.equal(data.user_id, userId);
  assert.equal(data.status, 'todo');
  assert.equal(data.priority, 'urgent');
  assert.ok(data.created_at);
  assert.ok(data.updated_at);

  // Verify record was inserted into database table
  assert.equal(mockDB.tableData.length, 1);
  assert.equal(mockDB.tableData[0].title, 'New Agile Task');
});

test('CRUD Scenario 4: State Mutation (Update) alters task fields and updates database record', async () => {
  const userId = 'user-uuid-123';
  const taskId = 'task-to-edit';
  const mockDB = new MockSupabaseDB([
    {
      id: taskId,
      user_id: userId,
      title: 'Original Title',
      description: 'Original Description',
      status: 'todo',
      priority: 'low',
    },
  ]);

  const updates = {
    title: 'Updated Title via Modal',
    status: 'in_progress',
    priority: 'high',
  };

  const { data, error } = await updateExistingTask(mockDB, taskId, updates, userId);

  assert.equal(error, null);
  assert.equal(data.title, 'Updated Title via Modal');
  assert.equal(data.status, 'in_progress');
  assert.equal(data.priority, 'high');

  // Verify persistence in DB
  const dbRecord = mockDB.tableData.find((t) => t.id === taskId);
  assert.equal(dbRecord.title, 'Updated Title via Modal');
  assert.equal(dbRecord.status, 'in_progress');
});

test('CRUD Scenario 5: Update fails if target task is owned by another user', async () => {
  const legitOwner = 'owner-uuid';
  const attacker = 'attacker-uuid';
  const taskId = 'protected-task';

  const mockDB = new MockSupabaseDB([
    { id: taskId, user_id: legitOwner, title: 'Owner Spec', status: 'todo' },
  ]);

  const { error } = await updateExistingTask(
    mockDB,
    taskId,
    { title: 'Hacked Title' },
    attacker
  );

  // Update should be rejected
  assert.ok(error);
  // Database record remains unchanged
  assert.equal(mockDB.tableData[0].title, 'Owner Spec');
});

test('CRUD Scenario 6: Destruction (Delete) removes record from database', async () => {
  const userId = 'user-uuid-del';
  const taskId = 'task-to-delete';

  const mockDB = new MockSupabaseDB([
    { id: taskId, user_id: userId, title: 'Task to be purged', status: 'todo' },
    { id: 'task-keep', user_id: userId, title: 'Keep this task', status: 'done' },
  ]);

  const { success, error } = await deleteExistingTask(mockDB, taskId, userId);

  assert.equal(error, null);
  assert.equal(success, true);
  assert.equal(mockDB.tableData.length, 1);
  assert.equal(mockDB.tableData[0].id, 'task-keep');
});

test('CRUD Scenario 7: Delete fails when user does not own the target task', async () => {
  const owner = 'user-owner';
  const intruder = 'user-intruder';
  const taskId = 'user-owner-task';

  const mockDB = new MockSupabaseDB([
    { id: taskId, user_id: owner, title: 'Crucial Mission Task', status: 'todo' },
  ]);

  const { success, error } = await deleteExistingTask(mockDB, taskId, intruder);

  assert.ok(error);
  assert.equal(success, false);
  // Task is preserved in database
  assert.equal(mockDB.tableData.length, 1);
});

test('CRUD Scenario 8: Local fallback seed generation provides 5 high-fidelity starter tasks', () => {
  const testUserId = 'test-uid';
  const seed = getDefaultSeedTasks(testUserId);

  assert.equal(seed.length, 5);
  seed.forEach((task) => {
    assert.equal(task.user_id, testUserId);
    assert.ok(task.title);
    assert.ok(task.status);
    assert.ok(task.priority);
  });
});

test('CRUD Scenario 9: Zero-row delete is detected and reported as failure when Supabase returns empty data with null error', async () => {
  const userId = 'user-uuid-zero';
  const mockDB = new MockSupabaseDB([
    { id: 'existing-task', user_id: userId, title: 'Owned task', status: 'todo' },
  ]);

  // Simulate deleting a nonexistent task ID where PostgREST returns { data: [], error: null }
  const { success, error } = await deleteExistingTask(mockDB, 'nonexistent-task-id', userId);

  assert.equal(success, false);
  assert.ok(error instanceof Error);
  assert.match(error.message, /not found|permission/i);
  assert.equal(mockDB.tableData.length, 1);
});

test('CRUD Scenario 10: fetchUserTasks surfaces non-schema database errors without falling back', async () => {
  const mockErrorClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () =>
            Promise.resolve({
              data: null,
              error: { code: '42501', message: 'new row violates row-level security policy' },
            }),
        }),
      }),
    }),
  };

  const { data, error, isOfflineOrMissingSchema } = await fetchUserTasks(
    mockErrorClient,
    'user-rls-1'
  );

  assert.deepEqual(data, []);
  assert.equal(isOfflineOrMissingSchema, false);
  assert.ok(error);
  assert.equal(error.code, '42501');
});

test('CRUD Scenario 11: fetchUserTasks surfaces unexpected thrown errors instead of masking them as missing schema', async () => {
  const mockThrowingClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => Promise.reject(new Error('Unexpected JWT decode failure')),
        }),
      }),
    }),
  };

  const { data, error, isOfflineOrMissingSchema } = await fetchUserTasks(
    mockThrowingClient,
    'user-throw-1'
  );

  assert.deepEqual(data, []);
  assert.equal(isOfflineOrMissingSchema, false);
  assert.ok(error);
  assert.match(error.message, /JWT decode failure/);
});

test('CRUD Scenario 12: updateExistingTask returns full updated row including updated_at and protects immutable fields', async () => {
  const userId = 'user-sync-1';
  const taskId = 'task-sync-1';
  const mockDB = new MockSupabaseDB([
    {
      id: taskId,
      user_id: userId,
      title: 'Sync Task',
      status: 'todo',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ]);

  const { data, error } = await updateExistingTask(
    mockDB,
    taskId,
    { id: 'hijacked-id', user_id: 'attacker', status: 'in_progress', due_date: '2026-11-26' },
    userId
  );

  assert.equal(error, null);
  assert.equal(data.id, taskId);
  assert.equal(data.user_id, userId);
  assert.equal(data.status, 'in_progress');
  assert.equal(data.due_date, '2026-11-26T00:00:00.000Z');
  assert.notEqual(data.updated_at, '2026-01-01T00:00:00.000Z');
});

test('CRUD Scenario 13: Input validation rejects missing IDs or blank titles', async () => {
  const mockDB = new MockSupabaseDB([]);

  const missingUserCreate = await createNewTask(mockDB, { title: 'Test' }, '');
  assert.ok(missingUserCreate.error);

  const blankTitleCreate = await createNewTask(mockDB, { title: '   ' }, 'user-1');
  assert.ok(blankTitleCreate.error);

  const blankTitleUpdate = await updateExistingTask(mockDB, 'task-1', { title: '  ' }, 'user-1');
  assert.ok(blankTitleUpdate.error);

  const missingIdDelete = await deleteExistingTask(mockDB, '', 'user-1');
  assert.equal(missingIdDelete.success, false);
  assert.ok(missingIdDelete.error);
});
