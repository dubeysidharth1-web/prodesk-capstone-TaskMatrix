'use client';

import { useState, useEffect } from 'react';
import {
  computeStatusDistribution,
  computePriorityDistribution,
  computeCompletionMetrics,
  computeDeadlineHealth,
} from '@/lib/utils/analytics';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  ListTodo,
  TrendingUp,
  BarChart2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function AnalyticsSection({ tasks = [] }) {
  const [isMounted, setIsMounted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const metrics = computeCompletionMetrics(tasks);
  const statusData = computeStatusDistribution(tasks);
  const priorityData = computePriorityDistribution(tasks);
  const deadlineData = computeDeadlineHealth(tasks);

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 mb-6 shadow-sm">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5 sm:mb-6">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 flex-shrink-0">
            <BarChart2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Agile Analytics & Health</h2>
            <p className="text-xs text-slate-500">
              Real-time sprint metrics across your TaskMatrix backlog
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-xs text-slate-500 hover:text-slate-800 flex items-center space-x-1 py-1.5 px-2.5 rounded-lg hover:bg-slate-50 border border-slate-200 sm:border-transparent transition-colors"
        >
          <span>{isExpanded ? 'Collapse' : 'Expand'}</span>
          {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {/* Total Tasks */}
        <div className="bg-slate-50 p-3 sm:p-4 rounded-lg border border-slate-200 flex items-center space-x-3 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0">
            <ListTodo className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">Total Tasks</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900">{metrics.total}</p>
          </div>
        </div>

        {/* In Progress */}
        <div className="bg-slate-50 p-3 sm:p-4 rounded-lg border border-slate-200 flex items-center space-x-3 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center flex-shrink-0">
            <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">In Progress</p>
            <p className="text-xl sm:text-2xl font-bold text-indigo-600">{metrics.inProgress}</p>
          </div>
        </div>

        {/* Completed */}
        <div className="bg-slate-50 p-3 sm:p-4 rounded-lg border border-slate-200 flex items-center space-x-3 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">Completed</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-600">{metrics.completed}</p>
          </div>
        </div>

        {/* Velocity / Completion Rate */}
        <div className="bg-slate-50 p-3 sm:p-4 rounded-lg border border-slate-200 flex items-center space-x-3 min-w-0">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0">
            <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">Completion</p>
              <span className="text-xs font-bold text-purple-700 hidden sm:inline">{metrics.completionRate}%</span>
            </div>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{metrics.completionRate}%</p>
            <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div
                className="bg-purple-600 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${metrics.completionRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Visualizations Grid */}
      {isExpanded && isMounted && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2">
          {/* Chart 1: Status Distribution */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 min-w-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Tasks by Status
              </h3>
              <span className="text-xs text-slate-500">BaaS Live Hydration</span>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '12px',
                      border: 'none',
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-status-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Priority Distribution */}
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 min-w-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Tasks by Priority
              </h3>
              <span className="text-xs text-slate-500">Urgency Distribution</span>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '12px',
                      border: 'none',
                    }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {priorityData.map((entry, index) => (
                      <Cell key={`cell-priority-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
