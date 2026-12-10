'use client';

import { Edit3, Trash2 } from 'lucide-react';
import { formatDueDateLong } from '@/lib/utils/dates';

const STATUS_LABELS = {
  todo: { label: 'To Do', badge: 'bg-slate-100 text-slate-700' },
  in_progress: { label: 'In Progress', badge: 'bg-indigo-50 text-indigo-700' },
  done: { label: 'Done', badge: 'bg-emerald-50 text-emerald-700' },
};

const PRIORITY_LABELS = {
  urgent: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-blue-50 text-blue-700 border-blue-200',
  low: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function TaskTableView({
  tasks = [],
  onEditTask,
  onDeleteTask,
  onStatusChange,
}) {
  if (tasks.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
        No tasks match the active filters or search query.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 font-semibold border-b border-slate-200">
            <tr>
              <th className="py-3.5 px-4">Task</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Priority</th>
              <th className="py-3.5 px-4">Due Date</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tasks.map((task) => {
              const status = STATUS_LABELS[task.status] || STATUS_LABELS.todo;
              const priorityClass =
                PRIORITY_LABELS[task.priority] || PRIORITY_LABELS.medium;
              const formattedDate = formatDueDateLong(task.due_date);

              return (
                <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-slate-900">{task.title}</p>
                    {task.description && (
                      <p className="text-xs text-slate-500 mt-0.5 max-w-md truncate">
                        {task.description}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      value={task.status}
                      onChange={(e) => onStatusChange(task.id, e.target.value)}
                      aria-label={`Change status for ${task.title}`}
                      className={`text-xs font-semibold py-1 px-2.5 rounded-full border border-transparent focus:outline-none cursor-pointer ${status.badge}`}
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block text-[11px] uppercase tracking-wider font-bold px-2 py-0.5 rounded border ${priorityClass}`}
                    >
                      {task.priority || 'medium'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    {formattedDate}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end space-x-2">
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
                        title="Edit Task"
                        aria-label={`Edit task ${task.title}`}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete Task"
                        aria-label={`Delete task ${task.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
