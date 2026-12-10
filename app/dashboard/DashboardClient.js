'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/store/useAuthStore';
import {
  fetchUserTasks,
  createNewTask,
  updateExistingTask,
  deleteExistingTask,
} from '@/lib/supabase/tasks';

import TaskFilters from '@/components/dashboard/TaskFilters';
import KanbanBoard from '@/components/dashboard/KanbanBoard';
import TaskTableView from '@/components/dashboard/TaskTableView';
import TaskModal from '@/components/dashboard/TaskModal';
import DeleteConfirmModal from '@/components/dashboard/DeleteConfirmModal';
import SchemaNoticeBanner from '@/components/dashboard/SchemaNoticeBanner';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import EmptyTasksState from '@/components/dashboard/EmptyTasksState';

const AnalyticsSection = dynamic(
  () => import('@/components/dashboard/AnalyticsSection'),
  {
    ssr: false,
    loading: () => (
      <section
        aria-label="Loading analytics"
        className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 mb-6 shadow-sm animate-pulse"
      >
        <div className="h-6 w-48 bg-slate-200 rounded mb-4" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-20 bg-slate-100 rounded-lg border border-slate-200" />
          ))}
        </div>
      </section>
    ),
  }
);
import {
  AlertCircle,
  RefreshCw,
  Menu,
  X,
  Plus,
  LayoutGrid,
  Table as TableIcon,
  LogOut,
} from 'lucide-react';

export default function DashboardClient({ initialUser }) {
  const router = useRouter();
  const { user, setAuthUser, clearAuthUser } = useAuthStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Task State Management
  const [tasks, setTasks] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [isSchemaMissing, setIsSchemaMissing] = useState(false);
  const [loadError, setLoadError] = useState(null);

  // Filter & View State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'table'

  // Modal States
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);

  // Mobile Hamburger Menu State
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Synchronize server-verified profile into Zustand on mount
  useEffect(() => {
    if (initialUser && initialUser.id) {
      setAuthUser({
        id: initialUser.id,
        name: initialUser.name,
        email: initialUser.email,
      });
    }
  }, [initialUser, setAuthUser]);

  const activeUserId = initialUser?.id || user?.id;

  // Hydrate user tasks from Supabase on mount
  const loadTasks = useCallback(async () => {
    if (!activeUserId) return;
    setIsLoadingTasks(true);
    setLoadError(null);
    try {
      const supabase = createClient();
      const { data, error, isOfflineOrMissingSchema } = await fetchUserTasks(
        supabase,
        activeUserId
      );
      setIsSchemaMissing(isOfflineOrMissingSchema);

      if (error && !isOfflineOrMissingSchema) {
        const message = error.message || 'Failed to load tasks from Supabase.';
        setTasks([]);
        setLoadError(message);
        toast.error(message);
        return;
      }

      setTasks(data || []);
    } catch (err) {
      console.error('Error hydrating tasks:', err);
      const message = err?.message || 'Unexpected error while loading tasks.';
      setTasks([]);
      setLoadError(message);
      toast.error(message);
    } finally {
      setIsLoadingTasks(false);
    }
  }, [activeUserId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // Derived filtered tasks for Board & Table rendering
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (task.title || '').toLowerCase().includes(q);
        const matchDesc = (task.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }

      // Status filter
      if (statusFilter !== 'all' && task.status !== statusFilter) {
        return false;
      }

      // Priority filter
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }

      return true;
    });
  }, [tasks, searchQuery, statusFilter, priorityFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
  };

  // CRUD Handlers
  const handleOpenCreate = () => {
    setIsMobileMenuOpen(false);
    setEditingTask(null);
    setIsTaskModalOpen(true);
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setIsTaskModalOpen(true);
  };

  const handleTaskSubmit = async (formData) => {
    if (!activeUserId) return;
    setIsSubmittingTask(true);
    const supabase = createClient();

    try {
      if (editingTask) {
        // State Mutation (Update)
        const { data, error, isFallback } = await updateExistingTask(
          supabase,
          editingTask.id,
          formData,
          activeUserId
        );
        if (error || !data) {
          throw error || new Error('Task not found or update failed.');
        }
        if (isFallback) setIsSchemaMissing(true);

        // Instant DOM / state mutation
        setTasks((prev) =>
          prev.map((t) => (t.id === editingTask.id ? { ...t, ...data } : t))
        );
        toast.success('Task updated successfully!');
      } else {
        // Payload Injection (Create)
        const { data, error, isFallback } = await createNewTask(
          supabase,
          formData,
          activeUserId
        );
        if (error || !data) {
          throw error || new Error('Task creation failed.');
        }
        if (isFallback) setIsSchemaMissing(true);

        // Instant DOM re-render with new item
        setTasks((prev) => [data, ...prev]);
        toast.success('Task created successfully!');
      }

      setIsTaskModalOpen(false);
      setEditingTask(null);
    } catch (err) {
      console.error('Task mutation error:', err);
      toast.error(err.message || 'Failed to save task.');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  // Quick Status Transition
  const handleStatusChange = async (taskId, newStatus) => {
    if (!activeUserId) return;

    // Optimistic DOM update (capture only the target task so concurrent updates aren't clobbered)
    const previousTask = tasks.find((t) => t.id === taskId) || null;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      const supabase = createClient();
      const { data, error, isFallback } = await updateExistingTask(
        supabase,
        taskId,
        { status: newStatus },
        activeUserId
      );
      if (error || !data) {
        throw error || new Error('Failed to update task status.');
      }
      if (isFallback) setIsSchemaMissing(true);

      // Synchronize returned database row (e.g., updated_at) with local state
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...data } : t))
      );
    } catch (err) {
      console.error('Status mutation failed, rolling back:', err);
      if (previousTask) {
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? previousTask : t))
        );
      }
      toast.error(err?.message || 'Failed to update task status.');
    }
  };

  // Destruction (Delete) Handlers
  const handleOpenDelete = (task) => {
    setTaskToDelete(task);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async (taskId) => {
    if (!activeUserId || !taskId) return;
    setIsDeletingTask(true);

    // Instant filter from local state (restore only the target task on rollback)
    const deletedIndex = tasks.findIndex((t) => t.id === taskId);
    const deletedTask = deletedIndex >= 0 ? tasks[deletedIndex] : null;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));

    try {
      const supabase = createClient();
      const { success, error, isFallback } = await deleteExistingTask(
        supabase,
        taskId,
        activeUserId
      );
      if (error || !success) throw error || new Error('Delete operation failed');
      if (isFallback) setIsSchemaMissing(true);

      toast.success('Task permanently deleted.');
      setIsDeleteModalOpen(false);
      setTaskToDelete(null);
    } catch (err) {
      console.error('Task deletion error, rolling back:', err);
      if (deletedTask) {
        setTasks((prev) => {
          if (prev.some((t) => t.id === taskId)) return prev;
          const next = [...prev];
          next.splice(Math.min(deletedIndex, next.length), 0, deletedTask);
          return next;
        });
      }
      toast.error(err?.message || 'Failed to delete task from database.');
    } finally {
      setIsDeletingTask(false);
    }
  };

  // Sign out handler
  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      clearAuthUser();
      router.push('/login');
      router.refresh();
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayName = user?.name || initialUser?.name || 'Team Member';
  const displayEmail = user?.email || initialUser?.email || '';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 overflow-x-hidden">
      {/* Top Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="h-9 w-9 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-base shadow-sm flex-shrink-0">
              TM
            </div>
            <div className="min-w-0">
              <span className="font-bold text-slate-900 text-lg leading-tight block truncate">
                TaskMatrix
              </span>
              <span className="text-[10px] text-indigo-600 uppercase font-semibold tracking-wider block truncate">
                Production Workspace
              </span>
            </div>
          </div>

          {/* Desktop Navigation Controls */}
          <div className="hidden md:flex items-center space-x-3">
            <span className="text-sm text-slate-600 max-w-[220px] truncate">
              {displayEmail}
            </span>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center space-x-1.5 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center space-x-1.5 py-1.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 transition-colors disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isLoggingOut ? 'Logging out...' : 'Log Out'}</span>
            </button>
          </div>

          {/* Mobile Hamburger Trigger */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-nav-menu"
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Hamburger Drawer */}
        {isMobileMenuOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-md"
          >
            <div className="px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
              {displayEmail && (
                <p className="text-xs text-slate-500 truncate mt-0.5">{displayEmail}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setViewMode('kanban');
                  setIsMobileMenuOpen(false);
                }}
                className={`flex items-center justify-center space-x-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                <span>Board View</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('table');
                  setIsMobileMenuOpen(false);
                }}
                className={`flex items-center justify-center space-x-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  viewMode === 'table'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <TableIcon className="h-4 w-4" />
                <span>Table View</span>
              </button>
            </div>

            <div className="flex flex-col space-y-2 pt-1">
              <button
                type="button"
                onClick={handleOpenCreate}
                className="w-full inline-flex items-center justify-center space-x-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>Create New Task</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  loadTasks();
                }}
                disabled={isLoadingTasks}
                className="w-full inline-flex items-center justify-center space-x-2 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg border border-slate-200 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isLoadingTasks ? 'animate-spin' : ''}`} />
                <span>Refresh Tasks</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="w-full inline-flex items-center justify-center space-x-2 py-2 px-4 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-medium rounded-lg border border-red-200 transition-colors disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{isLoggingOut ? 'Logging out...' : 'Log Out'}</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Welcome Section */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 mb-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 break-words">
                Welcome back, <span className="text-indigo-600">{displayName}</span>!
              </h1>
              <p className="text-slate-600 text-xs sm:text-sm mt-1">
                Full BaaS CRUD Architecture, Gemini AI Sub-steps & Real-Time Analytics
              </p>
            </div>
            <button
              type="button"
              onClick={loadTasks}
              disabled={isLoadingTasks}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium border border-slate-300 transition-colors self-start sm:self-auto"
              title="Refresh Tasks from Supabase"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingTasks ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Database Schema Setup Notice */}
        <SchemaNoticeBanner isSchemaMissing={isSchemaMissing} />

        {/* Non-Schema Task Hydration Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="bg-red-50 border-l-4 border-red-500 p-4 mb-6 rounded-r-lg shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start space-x-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-red-900">
                  Unable to load tasks
                </p>
                <p className="text-xs text-red-700 mt-0.5">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadTasks}
              disabled={isLoadingTasks}
              className="whitespace-nowrap px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50 self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {/* Phase 3: Analytics & Visualization Engine */}
        <AnalyticsSection tasks={tasks} />

        {/* Search, Filter, & View Mode Controls */}
        <TaskFilters
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityFilterChange={setPriorityFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onOpenCreateModal={handleOpenCreate}
        />

        {/* Main Task Grid / Board */}
        {isLoadingTasks ? (
          <DashboardSkeleton viewMode={viewMode} />
        ) : filteredTasks.length === 0 ? (
          <EmptyTasksState
            mode={tasks.length === 0 ? 'empty' : 'filtered'}
            onCreateTask={handleOpenCreate}
            onResetFilters={handleResetFilters}
          />
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            tasks={filteredTasks}
            onEditTask={handleOpenEdit}
            onDeleteTask={handleOpenDelete}
            onStatusChange={handleStatusChange}
          />
        ) : (
          <TaskTableView
            tasks={filteredTasks}
            onEditTask={handleOpenEdit}
            onDeleteTask={handleOpenDelete}
            onStatusChange={handleStatusChange}
          />
        )}
      </main>

      {/* Task Creation / Editing Modal */}
      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSubmit={handleTaskSubmit}
        initialTask={editingTask}
        isSubmitting={isSubmittingTask}
      />

      {/* Delete Confirmation Safety Modal */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setTaskToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        task={taskToDelete}
        isDeleting={isDeletingTask}
      />
    </div>
  );
}
