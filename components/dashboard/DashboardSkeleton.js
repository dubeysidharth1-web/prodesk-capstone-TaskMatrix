'use client';

/**
 * Animated skeleton loader displayed while tasks hydrate from Supabase BaaS
 * so users never stare at an empty page or a generic blank spinner box.
 */
export default function DashboardSkeleton({ viewMode = 'kanban' }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading tasks">
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              className="bg-slate-100/70 rounded-xl border border-slate-200 border-t-4 border-t-slate-300 flex flex-col min-h-[380px] shadow-sm overflow-hidden animate-pulse"
            >
              <div className="p-4 border-b border-slate-200/60 flex items-center justify-between bg-white">
                <div className="flex items-center space-x-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                  <span className="h-4 w-24 rounded bg-slate-200" />
                </div>
                <span className="h-5 w-7 rounded-full bg-slate-200" />
              </div>

              <div className="p-3 space-y-3">
                {[0, 1].map((card) => (
                  <div
                    key={card}
                    className="bg-white rounded-lg border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-4 w-16 rounded bg-slate-200" />
                      <span className="h-4 w-20 rounded bg-slate-100" />
                    </div>
                    <div className="h-4 w-3/4 rounded bg-slate-200" />
                    <div className="space-y-1.5">
                      <div className="h-3 w-full rounded bg-slate-100" />
                      <div className="h-3 w-5/6 rounded bg-slate-100" />
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="h-6 w-16 rounded bg-slate-100" />
                      <div className="flex space-x-2">
                        <span className="h-6 w-6 rounded bg-slate-100" />
                        <span className="h-6 w-6 rounded bg-slate-100" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-pulse">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3.5 grid grid-cols-5 gap-4">
            {[0, 1, 2, 3, 4].map((h) => (
              <div key={h} className="h-3 rounded bg-slate-200" />
            ))}
          </div>
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="px-4 py-4 grid grid-cols-5 gap-4 items-center">
                <div className="space-y-1.5 col-span-1">
                  <div className="h-4 w-4/5 rounded bg-slate-200" />
                  <div className="h-3 w-3/5 rounded bg-slate-100" />
                </div>
                <div className="h-6 w-20 rounded-full bg-slate-100" />
                <div className="h-5 w-14 rounded bg-slate-100" />
                <div className="h-4 w-20 rounded bg-slate-100" />
                <div className="flex justify-end space-x-2">
                  <span className="h-7 w-7 rounded bg-slate-100" />
                  <span className="h-7 w-7 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
