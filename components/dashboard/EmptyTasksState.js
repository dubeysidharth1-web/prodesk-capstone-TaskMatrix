'use client';

import { ClipboardList, Plus, RotateCcw, Sparkles } from 'lucide-react';

/**
 * Branded empty state instructing the user on their next action when either:
 * - No tasks exist yet in the workspace (`mode="empty"`), or
 * - Active search/status/priority filters matched zero tasks (`mode="filtered"`).
 */
export default function EmptyTasksState({
  mode = 'empty',
  onCreateTask,
  onResetFilters,
}) {
  const isFiltered = mode === 'filtered';

  return (
    <div className="bg-white rounded-xl border border-dashed border-slate-300 px-6 py-12 sm:py-16 text-center shadow-sm">
      <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4">
        {isFiltered ? (
          <RotateCcw className="h-7 w-7" />
        ) : (
          <ClipboardList className="h-7 w-7" />
        )}
      </div>

      <h3 className="text-lg font-bold text-slate-900">
        {isFiltered
          ? 'No tasks match your current filters'
          : 'Your TaskMatrix workspace is ready'}
      </h3>

      <p className="text-sm text-slate-500 max-w-md mx-auto mt-2 leading-relaxed">
        {isFiltered
          ? 'Try clearing your search query or adjusting the status and priority filters to view all tasks.'
          : 'Create your first Agile task to organize work across To Do, In Progress, and Done—or let AI break it down into actionable sub-steps.'}
      </p>

      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
        {isFiltered ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors w-full sm:w-auto justify-center"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset Filters</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center space-x-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors w-full sm:w-auto justify-center"
          >
            <Plus className="h-4 w-4" />
            <span>Create Your First Task</span>
          </button>
        )}

        {!isFiltered && (
          <span className="inline-flex items-center space-x-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-full border border-indigo-100">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Includes Gemini AI Sub-steps</span>
          </span>
        )}
      </div>
    </div>
  );
}
