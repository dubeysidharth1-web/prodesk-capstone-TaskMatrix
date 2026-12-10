'use client';

import { Edit3, Trash2, Calendar, AlertCircle, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { classifyDueDate } from '@/lib/utils/dates';

const COLUMNS = [
  {
    id: 'todo',
    title: 'To Do',
    headerColor: 'border-t-slate-400',
    badgeColor: 'bg-slate-100 text-slate-700',
    dotColor: 'bg-slate-400',
  },
  {
    id: 'in_progress',
    title: 'In Progress',
    headerColor: 'border-t-indigo-500',
    badgeColor: 'bg-indigo-50 text-indigo-700',
    dotColor: 'bg-indigo-500',
  },
  {
    id: 'done',
    title: 'Done',
    headerColor: 'border-t-emerald-500',
    badgeColor: 'bg-emerald-50 text-emerald-700',
    dotColor: 'bg-emerald-500',
  },
];

const PRIORITY_BADGES = {
  urgent: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-blue-50 text-blue-700 border-blue-200',
  low: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function KanbanBoard({
  tasks = [],
  onEditTask,
  onDeleteTask,
  onStatusChange,
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {COLUMNS.map((column) => {
        const columnTasks = tasks.filter((t) => t.status === column.id);

        return (
          <div
            key={column.id}
            className={`bg-slate-100/70 rounded-xl border border-slate-200 border-t-4 ${column.headerColor} flex flex-col min-h-[450px] shadow-sm`}
          >
            {/* Column Header */}
            <div className="p-4 border-b border-slate-200/60 flex items-center justify-between bg-white rounded-t-lg">
              <div className="flex items-center space-x-2">
                <span className={`h-2.5 w-2.5 rounded-full ${column.dotColor}`} />
                <h3 className="font-semibold text-slate-800 text-sm">{column.title}</h3>
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${column.badgeColor}`}>
                {columnTasks.length}
              </span>
            </div>

            {/* Task Card List */}
            <div className="p-3 flex-1 space-y-3 overflow-y-auto">
              {columnTasks.length === 0 ? (
                <div className="h-36 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-lg text-slate-500 text-xs text-center px-4">
                  <span>No tasks in {column.title}</span>
                </div>
              ) : (
                columnTasks.map((task) => {
                  const dueInfo = classifyDueDate(task.due_date);
                  const priorityClass =
                    PRIORITY_BADGES[task.priority] || PRIORITY_BADGES.medium;

                  return (
                    <div
                      key={task.id}
                      className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm hover:shadow-md transition-shadow group relative"
                    >
                      {/* Priority & Due Date Badges */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded border ${priorityClass}`}
                        >
                          {task.priority || 'medium'}
                        </span>

                        {dueInfo && (
                          <span
                            className={`inline-flex items-center space-x-1 text-xs font-medium px-2 py-0.5 rounded ${
                              dueInfo.isOverdue
                                ? 'bg-red-100 text-red-700 font-semibold'
                                : dueInfo.isToday
                                ? 'bg-amber-100 text-amber-800 font-semibold'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {dueInfo.isOverdue && <AlertCircle className="h-3 w-3 text-red-600 mr-0.5" />}
                            <Calendar className="h-3 w-3" />
                            <span>{dueInfo.text}</span>
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <h4 className="font-semibold text-slate-900 text-sm leading-snug">
                        {task.title}
                      </h4>

                      {/* Description */}
                      {task.description && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {task.description}
                        </p>
                      )}

                      {/* Card Footer: Quick Actions */}
                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        {/* Status Transition Shortcut */}
                        <div className="flex items-center space-x-1">
                          {column.id !== 'todo' && (
                            <button
                              type="button"
                              onClick={() =>
                                onStatusChange(
                                  task.id,
                                  column.id === 'done' ? 'in_progress' : 'todo'
                                )
                              }
                              className="text-slate-500 hover:text-indigo-600 p-1 rounded hover:bg-slate-100 transition-colors"
                              title="Move back"
                              aria-label={`Move ${task.title} back`}
                            >
                              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          {column.id !== 'done' && (
                            <button
                              type="button"
                              onClick={() =>
                                onStatusChange(
                                  task.id,
                                  column.id === 'todo' ? 'in_progress' : 'done'
                                )
                              }
                              className="inline-flex items-center space-x-1 text-[11px] font-medium text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded transition-colors"
                              title={`Advance to ${column.id === 'todo' ? 'In Progress' : 'Done'}`}
                            >
                              <span>{column.id === 'todo' ? 'Start' : 'Complete'}</span>
                              {column.id === 'todo' ? (
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Edit & Delete Action Buttons */}
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
                            title="Edit Task"
                            aria-label={`Edit task ${task.title}`}
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Delete Task"
                            aria-label={`Delete task ${task.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
