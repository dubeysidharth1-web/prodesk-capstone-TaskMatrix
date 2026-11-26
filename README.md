# TaskMatrix — Agile Project Management

## 1. Project Overview

TaskMatrix is a web-based Agile project management application designed to help teams organize projects, assign tasks, track progress, and manage deadlines through a simple and responsive Kanban board.

The project is being developed as part of the Prodesk IT Capstone. This Sprint 13 submission focuses on product planning, UI/UX wireframes, frontend architecture, state management, and technical documentation. Functional application development will begin in the following sprint.

## 2. Problem Statement

Teams often struggle to manage tasks across different projects, understand current work status, track deadlines, and identify pending tasks. TaskMatrix aims to provide a centralized workspace where users can view projects, organize tasks by status, assign team members, and monitor progress.

## 3. Project Goals

- Provide a clear dashboard for project and task overview.
- Organize tasks using a Kanban board.
- Support task creation, editing, assignment, and deletion.
- Allow users to search, filter, and sort tasks.
- Provide a responsive experience on desktop, tablet, and mobile.
- Maintain a clear and scalable frontend architecture.

## 4. Target Users

- Project managers who organize work and monitor progress.
- Developers and designers who manage assigned tasks.
- Small teams following Agile workflows.
- Students coordinating group projects and assignments.

## 5. Project Track

**Selected Project:** TaskMatrix — Agile Project Management  
**Selected Track:** Frontend Specialist

The primary focus is frontend development, reusable components, responsive design, client-side state management, and integration with planned API endpoints.

## 6. Core Features and Priorities

### P0 — Core MVP Features

- Dashboard with project and task summaries.
- Project listing and project details.
- Kanban board with To Do, In Progress, and Done columns.
- Create, view, edit, and delete tasks.
- Assign tasks to team members.
- Task priority and due-date fields.
- Search and filter tasks by status and priority.
- Client-side state management and persistence.

### P1 — Usability Improvements

- Task details panel.
- Responsive mobile navigation and layouts.
- Loading, empty, and error states.
- Deadline indicators.
- Task activity history.
- Sorting and improved filtering controls.

### P2 — Future Enhancements

- Real-time task updates.
- In-app notifications.
- Project analytics.
- Optional AI-powered task summaries.

P2 features are outside the initial MVP scope unless time permits.

## 7. Technology Stack

- **Framework:** Next.js with App Router
- **Language:** JavaScript
- **Styling:** Tailwind CSS
- **UI Components:** shadcn/ui
- **Global State:** Zustand
- **Icons:** Lucide
- **Initial Persistence:** Mock data with LocalStorage
- **Planned API Integration:** Next.js Route Handlers
- **Design and Wireframes:** Figma
- **Architecture Diagrams:** Mermaid
- **Version Control:** Git and GitHub
- **Deployment Target:** Vercel

The final persistence approach will be reviewed during implementation. Mock data and LocalStorage will be used for the initial MVP unless the project requirements require a different solution.

## 8. Planned Application Screens

### 8.1 Dashboard

- Overview of projects and tasks.
- Task counts by status.
- Upcoming deadlines.
- Quick navigation to projects.

### 8.2 Projects Page

- List of available projects.
- Project name and description.
- Project progress summary.
- Navigation to a selected project board.

### 8.3 Kanban Board

- To Do, In Progress, and Done columns.
- Task cards with title, priority, assignee, and due date.
- Search, filter, and sorting controls.
- Task creation and editing actions.

### 8.4 Task Details

- Task title and description.
- Status and priority.
- Assignee and due date.
- Task activity history.
- Edit and delete actions.

### 8.5 Responsive Layout

The interface will be planned for desktop, tablet, and mobile. On smaller screens, navigation and board layouts will adapt to the available width.

## 9. Frontend Architecture

The application will use the Next.js App Router to organize pages and layouts. Reusable components will handle common interface elements, while Zustand will manage shared client-side state.

Planned global state:

- `projects` — project list and active project.
- `tasks` — task records and selected task.
- `teamMembers` — users available for task assignment.
- `filters` — search, status, priority, and sorting settings.
- `activity` — task activity history.
- `uiState` — loading, error, and notification states.

Components will use the store where shared state is required. Data access will be organized separately so the initial mock-data implementation can later be connected to API endpoints.

## 10. Planned Mock API Endpoints

The following endpoints are planned for future implementation. They are not implemented as part of Sprint 13 planning.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/projects` | Retrieve projects |
| POST | `/api/projects` | Create a project |
| GET | `/api/projects/[projectId]` | Retrieve project details |
| GET | `/api/projects/[projectId]/tasks` | Retrieve project tasks |
| POST | `/api/tasks` | Create a task |
| PATCH | `/api/tasks/[taskId]` | Update a task |
| DELETE | `/api/tasks/[taskId]` | Delete a task |
| GET | `/api/users` | Retrieve team members |
| GET | `/api/tasks/[taskId]/activity` | Retrieve task activity |

## 11. State Architecture Diagram

The planned state architecture will show how Next.js pages and reusable UI components interact with the Zustand store and the planned API service layer.

**Diagram:**

![TaskMatrix State Architecture](docs/architecture/state-tree.png)

The exported diagram will be added to this repository after the architecture diagram is created.

## 12. UI/UX Design and Wireframes

Wireframes will be created in Figma for the following views:

1. Dashboard — desktop and mobile.
2. Kanban Board — desktop and mobile.
3. Task Details — desktop and mobile.

The design will prioritize clarity, consistent spacing, readable task cards, visible status labels, accessible controls, and responsive layouts.
**Public Figma Link:**
[View TaskMatrix Figma Prototype](https://www.figma.com/proto/U8giAibV9yR4lsgBOhscWs/taskmatrix)
**Public Figma Link:** 

## 13. Non-Functional Requirements

- Responsive layouts across common screen sizes.
- Reusable and maintainable components.
- Clear loading, empty, and error states.
- Accessible labels and keyboard-friendly controls where applicable.
- Consistent UI patterns and readable typography.
- Separation of presentation, state management, and data access.

## 14. Development Roadmap

- **Sprint 13 — Planning:** PRD, technology stack, wireframes, architecture diagram, and AI prompt documentation.
- **Sprint 14 — MVP:** Build the initial responsive interface and core project/task views.
- **Sprint 15 — CRUD:** Implement and test project and task creation, editing, and deletion.
- **Sprint 16 — Integration and Polish:** Add planned AI integration if approved, improve UX, and handle edge cases.
- **Sprint 17 — Delivery:** Configure CI/CD, deploy the application, and complete final testing.

## 15. Out of Scope for the Initial MVP

- Payment processing.
- Video conferencing.
- Full team chat system.
- Complex enterprise automation.
- Enterprise single sign-on.
- Advanced AI workflows.

## 16. AI Usage and Documentation

AI tools may be used to support planning, architecture exploration, documentation, and debugging. Important architectural decisions and relevant AI prompts will be documented in `Prompts.md`.

All generated or suggested code will be reviewed and understood before implementation. Project decisions and implementation status will be documented honestly.

## 17. Current Project Status

**Current Phase:** Sprint 15 — Feature Complete (BaaS CRUD Architecture & Data Visualization)

TaskMatrix has achieved full **Feature Complete** status for **Track A (Frontend Specialists)**. The application executes complete end-to-end CRUD data lifecycles utilizing Supabase BaaS with PostgreSQL Row-Level Security (RLS), real-time DOM reflection, optimistic state management, safety deletion confirmation, and an enterprise Recharts analytics visualization engine powered by JavaScript `.reduce()` and `.map()` pipelines.

---

## 18. Sprint 14 — The Walking Skeleton Implementation

### 18.1 Architecture & Security Model
- **Next.js Version:** `14.2.16` (App Router)
- **Authentication Service:** Supabase Auth via official `@supabase/ssr` (`^0.5.1`)
- **Session Management:** Secure HTTP-only cookies. No access tokens, refresh tokens, or passwords are ever stored in localStorage or Zustand.
- **Server Verification:** `supabase.auth.getUser()` is enforced on every protected request in `middleware.js` and Server Components as the single source of truth.
- **Client State Synchronization:** Zustand store (`store/useAuthStore.js`) synchronizes only non-sensitive user profile attributes (`id`, `name`, `email`) and UI auth flag.

### 18.2 Application Routes
| Route | Access | Purpose |
|---|---|---|
| `/` | Public (Dynamic redirect) | Server-side auth check; redirects to `/dashboard` if authenticated, else `/login` |
| `/login` | Public (Guest only) | Email and password sign-in form with client validation; redirects to `/dashboard` if already authenticated |
| `/register` | Public (Guest only) | Full name, email, password, and confirmation registration form; handles email confirmation notices |
| `/dashboard` | Protected (Server verified) | Protected workspace displaying authenticated user name, email, UID, and logout control |
| `/auth/callback` | Route Handler | Exchanges PKCE verification codes for session cookies |

### 18.3 Supabase Setup Instructions
1. Create a project at [supabase.com](https://supabase.com).
2. Navigate to **Project Settings > API**.
3. Copy **Project URL** and the public **anon key**.
4. In **Authentication > URL Configuration**:
   - Set **Site URL** to `http://localhost:3000` (or your Vercel deployment URL).
   - Add Redirect URL: `http://localhost:3000/auth/callback` (and `https://your-domain.vercel.app/auth/callback`).
5. In **Authentication > Providers > Email**:
   - Toggle "Confirm email" as desired. If enabled, the application automatically handles and displays the verification notice without creating false authenticated sessions.

### 18.4 Required Environment Variables
Create a `.env.local` file in the project root:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-publishable-key
```

### 18.5 Local Run Instructions
```bash
# 1. Install dependencies
npm install

# 2. Run automated tests (8 comprehensive scenarios)
npm test

# 3. Run production build validation
npm run build

# 4. Start development server
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the application.



---

## 19. Sprint 15 — Feature Complete (Track A: Frontend Specialists)

### 19.1 Engineering Objective
Implement complete CRUD logic utilizing Backend-as-a-Service (Supabase) with Row-Level Security, instant client-side state mutation without hard refresh, and dynamic analytical visualizations.

### 19.2 Phase 1: Create & Read (P0 - Mandatory)
- **Data Hydration (Read):** Upon authentication and redirection to `/dashboard`, TaskMatrix queries Supabase for tasks explicitly tied to the authenticated user UID (`user_id = auth.uid()`).
- **Dynamic Views:** Hydrated tasks are rendered dynamically in either a **3-column Kanban Board** (`To Do`, `In Progress`, `Done`) or a **Data Table Grid**, toggled via an interactive view mode switcher.
- **Payload Injection (Create):** Clicking **"+ Add Task"** triggers an accessible modal dialog collecting title, description, status, priority (`low`, `medium`, `high`, `urgent`), and due date. On submission, the payload is persisted to Supabase and immediately prepended to local state, re-rendering the DOM without a page refresh.

### 19.3 Phase 2: Update & Delete (P1 - Priority)
- **State Mutation (Update):** Clicking the **Edit** action pre-populates the modal with the target task's current state. Submissions execute a targeted update in Supabase (`.update().eq('id', id).eq('user_id', userId)`) and instantly update the DOM array.
- **Quick Status Transitions:** One-click status buttons on Kanban cards allow rapid transition from `To Do` -> `In Progress` -> `Done` with optimistic state update.
- **Destruction Safety Mechanism (Delete):** Clicking **Delete** opens a safety confirmation modal (`DeleteConfirmModal`) displaying the task title and an explicit warning. The document is permanently destroyed in Supabase only after confirmation, and immediately filtered from local state (`setTasks(prev => prev.filter(t => t.id !== id))`).

### 19.4 Phase 3: Data Analytics & Visualization (P2 - Advanced)
- **Data Aggregation Utilities (`lib/utils/analytics.js`):** Pure JavaScript `.reduce()` and `.map()` aggregation functions parse raw BaaS data into metrics:
  - `computeStatusDistribution()`: Aggregates tasks by status (`todo`, `in_progress`, `done`) using `.reduce()`.
  - `computePriorityDistribution()`: Aggregates tasks by priority using `.reduce()`.
  - `computeCompletionMetrics()`: Computes total tasks, completed count, in-progress count, and completion percentage (`Math.round((completed / total) * 100)`).
  - `computeDeadlineHealth()`: Classifies tasks into Overdue, Due Today, Upcoming, and Completed.
  - `computeWeeklyVelocity()`: Maps 7-day velocity arrays using `.map()` and `.reduce()`.
- **Visualization Engine (`components/dashboard/AnalyticsSection.js`):** Integrates **Recharts** to render:
  - KPI summary metric cards (Total Tasks, In Progress, Completed, Completion Rate % with progress bar).
  - Tasks by Status bar chart.
  - Urgency & Priority breakdown bar chart.

### 19.5 Supabase Database Schema & RLS Migration
The schema is defined in `supabase/schema.sql`. To initialize in your Supabase project:
1. Open the **SQL Editor** in your [Supabase Dashboard](https://supabase.com/dashboard).
2. Paste and run the following script:

```sql
CREATE TABLE IF NOT EXISTS public.tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    due_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own tasks"
    ON public.tasks FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own tasks"
    ON public.tasks FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own tasks"
    ON public.tasks FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own tasks"
    ON public.tasks FOR DELETE USING (auth.uid() = user_id);
```

### 19.6 QA Demo Walkthrough Video Script (< 3 Minutes)
For recording your QA demo video:
1. **Introduction & Auth Hydration (0:00 - 0:30):**
   - Log in with your test account.
   - Point out the server-verified welcome banner and user UID.
   - Show the hydrated tasks populated into the Kanban Board.
2. **Phase 1: Create Task (0:30 - 1:00):**
   - Click "+ Add Task". Fill in Title ("Deploy Sprint 15 to Vercel"), Priority ("Urgent"), and Status ("To Do").
   - Click "Create Task". Demonstrate that the card instantly appears in the To Do column without a page reload, and the "Total Tasks" KPI metric increments immediately.
3. **Phase 2: Edit Task & Status Mutation (1:00 - 1:40):**
   - Click the pencil icon on the card to open the Edit modal.
   - Change Priority to "High" and update the description. Save changes and show the instant update.
   - Click the "Start" shortcut button to advance the task from "To Do" to "In Progress".
4. **Phase 2: Delete Task with Safety Confirmation (1:40 - 2:15):**
   - Click the trash icon on a task.
   - Show the safety confirmation modal ("Permanently Delete Task?").
   - Click "Cancel" first to show the task is preserved.
   - Click "Delete" again and confirm. Show that the card is instantly removed from the DOM and state.
5. **Phase 3: Data Analytics & Visualization (2:15 - 3:00):**
   - Scroll to the "Agile Analytics & Health" dashboard section.
   - Showcase the 4 KPI cards (Total, In Progress, Completed, Completion Rate %).
   - Showcase the Recharts Status Distribution and Priority Breakdown charts.
   - Mark a task as "Done" and highlight how the completion percentage and charts re-aggregate in real time.
   - Toggle to "Data Table View" to demonstrate dual presentation.

### 19.7 Automated Test Suite
Run the test suite covering both Sprint 14 auth scenarios and Sprint 15 CRUD/analytics scenarios:
```bash
npm test
```
**Results:** 23/23 tests passing (0 failures).
