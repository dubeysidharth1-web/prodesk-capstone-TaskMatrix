# TaskMatrix — AI Prompts and Architecture Decisions

## 1. Purpose

This document records the AI-assisted planning questions, architectural considerations, and decisions for the TaskMatrix Agile Project Management capstone.

Sprint 13 is focused on planning and documentation. Functional application development has not started as part of this planning phase.

## 2. Project and Track Selection

- **Project:** TaskMatrix — Agile Project Management
- **Track:** Frontend Specialist
- **Framework:** Next.js with App Router
- **Language:** JavaScript
- **Styling:** Tailwind CSS
- **Global State:** Zustand

## 3. Planning Prompts

### Prompt 1 — Product Requirements

**Prompt:**

Help define a product requirements document for TaskMatrix, a lightweight Agile project management application. Identify target users, the problem statement, MVP features, feature priorities, non-functional requirements, and features that should remain outside the initial scope.

**Planning outcome:**

The MVP will focus on project overview, Kanban task management, task assignment, priorities, due dates, search, and filtering. Advanced collaboration and AI features will remain future enhancements.

### Prompt 2 — Frontend Architecture

**Prompt:**

Propose a maintainable frontend architecture for TaskMatrix using Next.js App Router, JavaScript, Tailwind CSS, reusable UI components, and Zustand. Explain the responsibilities of pages, components, state, and the data-access layer.

**Planning outcome:**

Pages will organize application routes, reusable components will provide consistent UI, Zustand will manage shared client-side state, and a separate data-access layer will help support future API integration.

### Prompt 3 — Global State Design

**Prompt:**

Design a Zustand state tree for TaskMatrix. Include projects, tasks, team members, filters, activity history, and UI state. Explain which information belongs in global state and how components can access it.

**Planning outcome:**

The proposed store will contain `projects`, `tasks`, `teamMembers`, `filters`, `activity`, and `uiState`. The state tree will be documented in a Mermaid diagram.

### Prompt 4 — Mock API Contracts

**Prompt:**

Define REST-style mock API endpoints for managing projects, project tasks, task records, team members, and task activity. Include HTTP methods and endpoint paths without claiming that the endpoints are implemented.

**Planning outcome:**

The planned endpoints are documented in `README.md`. They will guide future implementation and API integration.

### Prompt 5 — Responsive UI/UX

**Prompt:**

Plan responsive wireframes for a project management dashboard, Kanban board, and task details view. Identify important desktop and mobile layout differences, navigation patterns, task-card information, and common interface states.

**Planning outcome:**

The wireframe plan includes desktop and mobile layouts for the Dashboard, Kanban Board, and Task Details views. Loading, empty, and error states will be considered.

### Prompt 6 — MVP Scope and Roadmap

**Prompt:**

Organize the TaskMatrix feature list into P0, P1, and P2 priorities. Keep Sprint 13 limited to planning deliverables and propose a phased roadmap for MVP implementation, CRUD functionality, integration, polish, and deployment.

**Planning outcome:**

Sprint 13 will produce planning documentation and design artifacts. Functional development and deployment are scheduled for later sprints according to the project roadmap.

### Prompt 7 — Persistence Strategy

**Prompt:**

Compare mock data with LocalStorage against a backend persistence option for an initial frontend-focused project. Recommend a simple starting approach that can be extended later.

**Planning outcome:**

Mock data with LocalStorage is the proposed initial approach for the MVP. The final persistence strategy will be reviewed during implementation.

## 4. Architecture Decisions

| Decision | Planned approach | Reason |
|---|---|---|
| Framework | Next.js App Router | Required frontend framework |
| Language | JavaScript | Keeps the initial implementation approachable |
| Styling | Tailwind CSS | Supports responsive UI development |
| Global state | Zustand | Provides shared state for tasks and projects |
| Initial data | Mock data and LocalStorage | Supports early frontend development |
| API design | Planned REST-style endpoints | Establishes a clear future integration contract |
| Wireframes | Figma | Documents desktop and mobile layouts |
| Diagram | Mermaid | Makes architecture easy to maintain in text form |

## 5. Scope Boundaries

The initial MVP will not include payment processing, video conferencing, enterprise single sign-on, or complex automation.

Real-time updates, notifications, analytics, and AI-powered summaries are considered future enhancements rather than confirmed MVP functionality.

## 6. Status and Next Steps

**Current phase:** Sprint 13 — Planning

- [x] Project and frontend track selected
- [x] Initial PRD drafted in `README.md`
- [ ] Desktop and mobile wireframes created in Figma
- [ ] Public Figma link added to `README.md`
- [ ] State architecture diagram exported and embedded in `README.md`
- [ ] Planning documents reviewed before Sprint 13 submission

This document records planned approaches and AI-assisted planning questions. It does not claim that the application, API endpoints, or diagrams have already been implemented.


---

## 7. Sprint 14 — The Walking Skeleton Prompts & Decisions

### Prompt 8 — Inspection & Architectural Proposal

**Prompt:**
> Inspect the existing TaskMatrix repository. Report:
> 1. Existing folder structure.
> 2. Next.js version.
> 3. Current dependencies.
> 4. Existing Zustand implementation.
> 5. Files that need to be created or modified.
> 6. Supabase integration plan.
> Wait for my review before making major changes.

**Architectural Outcome & Corrections:**
- Pinned Next.js to `14.2.16` with React `18.3.1` for production-grade stability with `@supabase/ssr` cookies management.
- Verified Edge Middleware convention (`middleware.js` with `createClient` using `getAll`/`setAll` cookies pattern).
- Established server-side `supabase.auth.getUser()` as the single source of truth for authentication.
- Restricted Zustand store to non-sensitive profile state (`id`, `name`, `email`), explicitly rejecting token or password storage.

### Prompt 9 — Scaffolding & Routing Scaffolding (Phase 2)

**Prompt:**
> Initialize the Next.js App Router project. Create `/login`, `/register`, and `/dashboard`. Build functional forms with validation, loading, and error states. Keep styling minimal. After Phase 2, show the folder structure and explain the files created. Do not begin Supabase integration until reviewed.

**Implementation Outcome:**
- Scaffolding initialized with Tailwind CSS, `jsconfig.json`, `next.config.mjs`, and root `store/useAuthStore.js`.
- Implemented `/login` with email/password validation and loading states.
- Implemented `/register` with name, email, password, and confirmation matching validation.
- Implemented `/dashboard` with display profile card, sprint notice, and logout action.
- Validated clean compilation with `npm run build`.

### Prompt 10 — Supabase Authentication Integration (Phase 3)

**Prompt:**
> Proceed with Phase 3: Supabase Authentication Integration.
> 1. Create reusable browser and server Supabase clients using `@supabase/ssr`.
> 2. Implement user registration with full name saved in user metadata, handling email confirmation (`data.session === null`).
> 3. Implement login using Supabase email/password.
> 4. Protect `/dashboard` server-side via `middleware.js` and `supabase.auth.getUser()`.
> 5. Redirect unauthenticated users to `/login`, and authenticated users away from `/login` and `/register`.
> 6. Synchronize only ID, name, email to Zustand.
> 7. Implement sign-out clearing sessions and redirecting to `/login`.
> 8. Add automated tests covering the 8 required scenarios and run `npm run build`.

**Implementation Outcome:**
- Created `lib/supabase/client.js`, `lib/supabase/server.js`, and `lib/supabase/middleware.js`.
- Created root `middleware.js` for server-side route gating.
- Created `app/auth/callback/route.js` for PKCE and email confirmation token exchange.
- Implemented registration with metadata and unconfirmed-session detection in `app/register/page.js`.
- Implemented login in `app/login/page.js` with `Suspense` boundary for `useSearchParams()`.
- Implemented server-verified `/dashboard` in `app/dashboard/page.js` and `DashboardClient.js`.
- Built automated test suite (`tests/auth-scenarios.test.mjs`) verifying all 8 scenarios; 8/8 passed.
- Production build verified with `npm run build` (zero errors).

---

## 8. Current Implementation Status

**Sprint 14 Status:** Completed & Fully Verified
- [x] Pinned Next.js 14.2.16 with App Router
- [x] `@supabase/ssr` browser, server, and middleware clients created
- [x] User registration with metadata and email confirmation handling
- [x] User login with credential validation
- [x] Server-side protected `/dashboard` via `middleware.js` (`supabase.auth.getUser()`)
- [x] Unauthenticated redirect to `/login`
- [x] Authenticated redirect away from `/login` and `/register`
- [x] Logout clearing Supabase session cookies and Zustand store
- [x] 8/8 automated scenario tests passing
- [x] Production build clean (`npm run build`)
- [x] README.md and Prompts.md updated while preserving Sprint 13 history


---

## 9. Sprint 15 — Feature Complete Prompts & Architectural Decisions

### Prompt 11 — BaaS CRUD Architecture & Row-Level Security (RLS)

**Prompt:**
> Define the Supabase database schema for TaskMatrix primary resource (`tasks`).
> Requirements:
> 1. Fields: `id` (UUID default random), `user_id` (foreign key to `auth.users(id)`), `title`, `description`, `status` (`todo`, `in_progress`, `done`), `priority` (`low`, `medium`, `high`, `urgent`), `due_date`, `created_at`, `updated_at`.
> 2. Enable Row-Level Security (RLS).
> 3. Create RLS policies ensuring that authenticated users can only SELECT, INSERT, UPDATE, and DELETE tasks where `user_id = auth.uid()`.
> 4. Add index on `user_id`, `(user_id, status)`, and `created_at`.
> 5. Implement an automated trigger for `updated_at`.

**Architectural Outcome & Decisions:**
- Created `supabase/schema.sql` containing production PostgreSQL DDL with strict RLS policies.
- Guaranteed data ownership validation at the BaaS layer: unauthorized users cannot query or mutate records belonging to other users.
- Built `lib/supabase/tasks.js` service abstraction with resilient local caching and schema detection.

### Prompt 12 — Data Hydration & Kanban / Table UI (Phase 1)

**Prompt:**
> Connect `/dashboard` to Supabase to hydrate tasks explicitly tied to the authenticated user UID on mount.
> Requirements:
> 1. Fetch user tasks with `.eq('user_id', user.id)`.
> 2. Render tasks in a 3-column Kanban board (`To Do`, `In Progress`, `Done`).
> 3. Provide an alternate Data Table grid view with view mode switcher.
> 4. Include search by title/description and status/priority filters.
> 5. Handle empty states, loading skeleton/spinner, and error states.

**Implementation Outcome:**
- Implemented `lib/supabase/tasks.js` `fetchUserTasks()` querying Supabase tasks table ordered by `created_at DESC`.
- Created `components/dashboard/KanbanBoard.js` with columns, priority badges, due date calculation (overdue / due today badges), and status transition shortcuts.
- Created `components/dashboard/TaskTableView.js` for data table view.
- Created `components/dashboard/TaskFilters.js` for search, status/priority filtering, view switching, and modal trigger.

### Prompt 13 — Payload Injection & State Mutation / Destruction (Phase 1 & 2)

**Prompt:**
> Implement complete Create, Update, and Delete actions with instant DOM reflection:
> 1. Create: Modal form to inject new tasks with title, description, status, priority, due date. Persist to Supabase and immediately append to state without hard page reload.
> 2. Update: Edit action pre-populating target task state in modal. Submits update to Supabase and mutates state array.
> 3. Delete: Must engineer a safety mechanism (confirmation modal) before permanently destroying cloud document and filtering from local state.
> 4. Instant UI feedback via toast notifications.

**Implementation Outcome:**
- Created `components/dashboard/TaskModal.js` supporting both task creation and pre-populated task editing with validation.
- Created `components/dashboard/DeleteConfirmModal.js` as an explicit safety mechanism requiring user confirmation before permanent destruction.
- Connected optimistic and instant state updates in `app/dashboard/DashboardClient.js` so user interactions never require hard page reloads.

### Prompt 14 — Analytical Aggregation & Recharts Visualization (Phase 3)

**Prompt:**
> Build the analytical data visualization engine for Track A:
> 1. Write JavaScript `.reduce()` and `.map()` utility functions in `lib/utils/analytics.js` to parse raw task data into metrics (status distribution, priority breakdown, completion rate percentage, deadline health).
> 2. Integrate `recharts` to render dynamic charts (Tasks by Status, Priority Urgency Distribution) on the dashboard.
> 3. Render KPI metric summary cards for Total Tasks, In Progress, Completed, and Completion Rate %.

**Implementation Outcome:**
- Built `lib/utils/analytics.js` containing pure functions: `computeStatusDistribution`, `computePriorityDistribution`, `computeCompletionMetrics`, `computeDeadlineHealth`, and `computeWeeklyVelocity`.
- Built `components/dashboard/AnalyticsSection.js` with responsive Recharts BarCharts, custom tooltips, color-coded cells, and animated completion progress bar.
- Tested edge cases (empty tasks, zero divisions, dates) via automated unit tests.

### Prompt 15 — Automated Test Suite & Production Verification

**Prompt:**
> Create automated tests covering Sprint 15 CRUD lifecycle, data ownership, analytics utilities, and verify production build.

**Implementation Outcome:**
- Built `tests/analytics.test.mjs` (7 unit tests for analytics pipelines).
- Built `tests/crud-scenarios.test.mjs` (8 integration tests verifying user hydration, ownership rejection, create injection, update mutation, delete safety, and fallback persistence).
- All 23 tests pass (15 Sprint 15 tests + 8 Sprint 14 auth tests).
- Production build verified with `npm run build` (compiled clean with 0 errors).

---

## 10. Sprint 15 Feature Complete Status

**Sprint 15 Status:** Completed & Fully Verified
- [x] Supabase PostgreSQL Schema with Row-Level Security (RLS) in `supabase/schema.sql`
- [x] Phase 1: Data Hydration (Read) querying user-owned tasks (`user_id = auth.uid()`)
- [x] Phase 1: Payload Injection (Create) modal persisting to BaaS and updating DOM
- [x] Phase 2: State Mutation (Update) pre-populated modal mutating database and local state
- [x] Phase 2: Destruction (Delete) safety confirmation modal permanently destroying document and filtering state
- [x] Phase 3: Analytical `.reduce()` & `.map()` pipelines in `lib/utils/analytics.js`
- [x] Phase 3: Recharts enterprise visualization engine in `components/dashboard/AnalyticsSection.js`
- [x] Both Kanban Board and Data Table views with live search and status/priority filters
- [x] Automated test suite passing (23/23 tests)
- [x] Production build clean (`npm run build`)

---

## 11. Sprint 16 — The AI Injection & Polish Prompts & Architectural Decisions

### Prompt 16 — Track A: Mobile Responsiveness, Hamburger Menu & Viewport Audit (P0)

**Prompt:**
> Implement Sprint 16 Track A Phase 1 responsiveness under Code Freeze:
> 1. Add an accessible responsive Hamburger Menu in the dashboard header for mobile viewports (`< md`), exposing user identity, Board/Table view switching, Create Task, Refresh, and Log Out.
> 2. Eliminate horizontal overflow on mobile viewports (e.g., iPhone 14 Pro 390px) across header, KPI summary cards, Recharts wrappers, filters, and modals.
> 3. Preserve existing `overflow-x-auto` isolation on `TaskTableView`.

**Implementation Outcome:**
- Updated `app/dashboard/DashboardClient.js` with an accessible mobile Hamburger Menu (`aria-expanded`, `aria-controls="mobile-nav-menu"`) and `overflow-x-hidden` shell.
- Hardened responsive grids, spacing, and `min-w-0` wrapping in `components/dashboard/AnalyticsSection.js`, `components/dashboard/TaskFilters.js`, `components/dashboard/TaskModal.js`, and `components/dashboard/DeleteConfirmModal.js`.

### Prompt 17 — Track A: Server-Side Gemini AI Sub-steps Micro-Feature (P1)

**Prompt:**
> Add ONE targeted AI micro-feature without changing the database schema:
> 1. Build `POST /api/ai/substeps` using `@google/generative-ai` and server-side `GEMINI_API_KEY` (never exposing secrets in the client bundle).
> 2. Verify authenticated Supabase session (`401`), validate payload (`400`), enforce strict JSON schema output (`{"substeps": ["..."]}`), and handle missing key / upstream errors gracefully.
> 3. Wire an "AI Sub-steps" trigger inside `TaskModal` that inserts generated checklist steps into the task description without overwriting existing notes.

**Implementation Outcome:**
- Created `lib/ai/substeps.js` with pure request validation, strict JSON prompt construction, defensive JSON parsing, and checklist formatting helpers.
- Created `app/api/ai/substeps/route.js` authenticated via `@/lib/supabase/server` and powered by `@google/generative-ai`.
- Added the "AI Sub-steps" button and inline loading/error states to `components/dashboard/TaskModal.js`.
- Documented `GEMINI_API_KEY` in `.env.local.example`.

### Prompt 18 — Track A: Sonner Toasts, Skeleton Loaders & Branded Empty States (P2)

**Prompt:**
> Polish micro-interactions and fallback UX:
> 1. Replace custom/blocking feedback with `sonner` non-blocking toast notifications mounted globally in `app/layout.js`.
> 2. Replace blank/generic loading spinners with animated CSS skeleton loaders (`DashboardSkeleton`).
> 3. Render branded empty states (`EmptyTasksState`) instructing the user on their next action for both zero-task and filtered-empty states.

**Implementation Outcome:**
- Mounted `<Toaster position="top-right" richColors closeButton />` in `app/layout.js` and migrated `DashboardClient.js` and `TaskModal.js` notifications to `sonner`.
- Created `components/dashboard/DashboardSkeleton.js` for Kanban and Table loading states.
- Created `components/dashboard/EmptyTasksState.js` with `+ Create Your First Task` and `Reset Filters` CTAs.
- Added `tests/ai-substeps.test.mjs` covering AI payload validation, strict prompt formatting, JSON response parsing, and description formatting.


---

## 12. Sprint 17 — Deployment & Go Live (WPO & Lighthouse Accessibility)

### Prompt 19 — Track A: Production Compilation, Lazy Loading & Lighthouse 90+ Audit

**Prompt:**
> Prepare TaskMatrix for Sprint 17 Track A production launch and Lighthouse 90+ Performance & Accessibility verification:
> 1. Lazy-load the Recharts analytics bundle (`AnalyticsSection`) via `next/dynamic` (`ssr: false`) with an inline skeleton fallback to trim initial `/dashboard` First Load JS.
> 2. Add semantic `<main>` landmarks on `/login` and `/register`, link `<label htmlFor>` + `id` attributes across `TaskModal`, add `aria-label` attributes to icon-only buttons and inline `<select>` controls in `KanbanBoard`, `TaskTableView`, and `TaskFilters`, fix sequential heading order, and tighten WCAG AA slate text contrast.
> 3. Verify `npm run build` compiles cleanly with zero errors prior to pushing to Vercel production.

**Implementation Outcome:**
- Updated `app/login/page.js` and `app/register/page.js` with semantic `<main>` landmarks and higher-contrast slate copy.
- Updated `app/dashboard/DashboardClient.js` to lazy-load `AnalyticsSection` via `next/dynamic` and fix alert heading hierarchy.
- Updated `components/dashboard/TaskModal.js`, `components/dashboard/TaskFilters.js`, `components/dashboard/TaskTableView.js`, and `components/dashboard/KanbanBoard.js` with linked form labels, `aria-label` accessible names, and `text-slate-500`/`600` contrast improvements.
