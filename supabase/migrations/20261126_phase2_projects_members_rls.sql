-- ==============================================================================
-- TaskMatrix Supabase Migration — Sprint 15 Phase 2 (Final Review Candidate)
-- Adds: public.profiles, public.projects, public.project_members,
--       tasks.project_id, tasks.assignee_id, non-recursive RLS, integrity
--       triggers, idempotent backfill, and secured email-invite RPC.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 0. Ensure shared updated_at trigger function exists
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    NEW.updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now());
    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Private schema for non-RPC-exposed SECURITY DEFINER RLS helpers
-- ------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. Verified team-member identity table (public.profiles)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT '',
    email TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM auth.users
        WHERE email IS NOT NULL
        GROUP BY pg_catalog.lower(email)
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration aborted: duplicate case-insensitive email addresses exist in auth.users'
            USING ERRCODE = '23505';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE email IS NOT NULL
        GROUP BY pg_catalog.lower(email)
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration aborted: duplicate case-insensitive email addresses exist in public.profiles'
            USING ERRCODE = '23505';
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_lower_idx
    ON public.profiles (lower(email))
    WHERE email IS NOT NULL;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.protect_profile_immutable_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF (NEW.id IS DISTINCT FROM OLD.id OR NEW.email IS DISTINCT FROM OLD.email)
       AND current_user IN ('anon', 'authenticated') THEN
        RAISE EXCEPTION 'Profile id and email cannot be modified directly'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_profile_immutable_fields ON public.profiles;
CREATE TRIGGER enforce_profile_immutable_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_immutable_fields();

CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
DECLARE
    v_name TEXT;
BEGIN
    v_name := COALESCE(
        NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'display_name'), ''),
        NULLIF(pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1), ''),
        'Team Member'
    );

    INSERT INTO public.profiles (id, full_name, email)
    VALUES (NEW.id, v_name, NEW.email)
    ON CONFLICT (id) DO UPDATE
    SET
        full_name = CASE
            WHEN COALESCE(
                NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'full_name'), ''),
                NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'display_name'), '')
            ) IS NOT NULL
                THEN EXCLUDED.full_name
            ELSE public.profiles.full_name
        END,
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now());

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_synced ON auth.users;
CREATE TRIGGER on_auth_user_synced
    AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_auth_user_sync();

-- Backfill all existing registered Supabase Auth users into public.profiles
INSERT INTO public.profiles (id, full_name, email)
SELECT
    u.id,
    COALESCE(
        NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(u.raw_user_meta_data->>'display_name'), ''),
        NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
        'Team Member'
    ) AS full_name,
    u.email
FROM auth.users AS u
ON CONFLICT (id) DO UPDATE
SET
    full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name),
    email = COALESCE(public.profiles.email, EXCLUDED.email);

-- ------------------------------------------------------------------------------
-- 3. Projects, Project Members & Pending Invitations tables
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
    is_personal BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS is_personal BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS projects_owner_id_idx ON public.projects (owner_id);
CREATE INDEX IF NOT EXISTS projects_owner_status_idx ON public.projects (owner_id, status);
CREATE INDEX IF NOT EXISTS projects_created_at_idx ON public.projects (created_at DESC);

DROP TRIGGER IF EXISTS enforce_project_owner_immutable ON public.projects;

-- Preflight & safe promotion of pre-existing Personal Workspace rows before unique index
DO $$
DECLARE
    v_has_projects_updated_at BOOLEAN := FALSE;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.projects
        WHERE is_personal IS TRUE
        GROUP BY owner_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration aborted: multiple personal workspaces (is_personal = true) exist for the same owner in public.projects'
            USING ERRCODE = '23505';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.projects
        WHERE name = 'Personal Workspace'
        GROUP BY owner_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration aborted: multiple projects named "Personal Workspace" exist for the same owner in public.projects'
            USING ERRCODE = '23505';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS tg
        JOIN pg_catalog.pg_class AS c ON c.oid = tg.tgrelid
        JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'projects'
          AND tg.tgname = 'set_projects_updated_at'
          AND NOT tg.tgisinternal
    ) INTO v_has_projects_updated_at;

    IF v_has_projects_updated_at THEN
        EXECUTE 'ALTER TABLE public.projects DISABLE TRIGGER set_projects_updated_at';
    END IF;

    UPDATE public.projects AS p
    SET is_personal = TRUE
    WHERE p.name = 'Personal Workspace'
      AND p.is_personal IS FALSE
      AND NOT EXISTS (
          SELECT 1
          FROM public.projects AS existing_personal
          WHERE existing_personal.owner_id = p.owner_id
            AND existing_personal.is_personal IS TRUE
      );

    IF v_has_projects_updated_at THEN
        EXECUTE 'ALTER TABLE public.projects ENABLE TRIGGER set_projects_updated_at';
    END IF;
END;
$$;

DROP INDEX IF EXISTS public.projects_owner_personal_workspace_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS projects_owner_personal_workspace_uidx
    ON public.projects (owner_id)
    WHERE is_personal IS TRUE;

DROP TRIGGER IF EXISTS set_projects_updated_at ON public.projects;
CREATE TRIGGER set_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.protect_project_owner_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_personal IS TRUE AND current_user IN ('anon', 'authenticated') THEN
            RAISE EXCEPTION 'Personal workspace flag cannot be set directly by client'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.is_personal IS TRUE
           AND EXISTS (
               SELECT 1
               FROM public.profiles AS p
               WHERE p.id = OLD.owner_id
           ) THEN
            RAISE EXCEPTION 'Personal workspace cannot be deleted while the user profile exists'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
        RAISE EXCEPTION 'Project ownership cannot be changed via standard project update'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.is_personal IS DISTINCT FROM OLD.is_personal THEN
        RAISE EXCEPTION 'Project personal workspace flag cannot be changed'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_project_owner_immutable ON public.projects;
CREATE TRIGGER enforce_project_owner_immutable
    BEFORE INSERT OR UPDATE OR DELETE ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_project_owner_change();

CREATE TABLE IF NOT EXISTS public.project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT project_members_project_user_key UNIQUE (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS project_members_user_active_idx
    ON public.project_members (user_id, project_id)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS project_members_project_role_status_idx
    ON public.project_members (project_id, role, status);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.project_members
        WHERE role = 'owner'
        GROUP BY project_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration aborted: multiple owner memberships exist for the same project in public.project_members'
            USING ERRCODE = '23505';
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS project_members_single_owner_uidx
    ON public.project_members (project_id)
    WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS public.project_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    invited_email TEXT NOT NULL CHECK (char_length(trim(invited_email)) > 0),
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'revoked')),
    responded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    responded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS project_invitations_pending_email_uidx
    ON public.project_invitations (project_id, lower(invited_email))
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS project_invitations_email_status_idx
    ON public.project_invitations (lower(invited_email), status);

DROP TRIGGER IF EXISTS set_project_invitations_updated_at ON public.project_invitations;
CREATE TRIGGER set_project_invitations_updated_at
    BEFORE UPDATE ON public.project_invitations
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_project_members_updated_at ON public.project_members;
CREATE TRIGGER set_project_members_updated_at
    BEFORE UPDATE ON public.project_members
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.handle_project_owner_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
BEGIN
    INSERT INTO public.project_members (project_id, user_id, role, status)
    VALUES (NEW.id, NEW.owner_id, 'owner', 'active')
    ON CONFLICT (project_id, user_id) DO UPDATE
    SET role = 'owner',
        status = 'active',
        updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_project_created_add_owner ON public.projects;
CREATE TRIGGER on_project_created_add_owner
    AFTER INSERT ON public.projects
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_project_owner_membership();

CREATE OR REPLACE FUNCTION public.handle_new_user_personal_workspace()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
BEGIN
    -- Ensure profile exists even if triggers ever fire out of expected order
    INSERT INTO public.profiles (id, full_name, email)
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'full_name'), ''),
            NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'display_name'), ''),
            NULLIF(pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1), ''),
            'Team Member'
        ),
        NEW.email
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.projects (owner_id, name, description, status, is_personal)
    VALUES (
        NEW.id,
        'Personal Workspace',
        'Default personal workspace for TaskMatrix tasks.',
        'active',
        TRUE
    )
    ON CONFLICT (owner_id) WHERE is_personal IS TRUE DO NOTHING;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_synced_personal_workspace ON auth.users;
CREATE TRIGGER on_auth_user_synced_personal_workspace
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user_personal_workspace();

-- ------------------------------------------------------------------------------
-- 4. Extend public.tasks with project_id & assignee_id + idempotent backfill
-- ------------------------------------------------------------------------------
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

INSERT INTO public.projects (owner_id, name, description, status, is_personal)
SELECT
    p.id,
    'Personal Workspace',
    'Default personal project created for existing TaskMatrix tasks.',
    'active',
    TRUE
FROM public.profiles AS p
WHERE NOT EXISTS (
    SELECT 1
    FROM public.projects AS existing_p
    WHERE existing_p.owner_id = p.id
      AND existing_p.is_personal IS TRUE
)
ON CONFLICT (owner_id) WHERE is_personal IS TRUE DO NOTHING;

DO $$
DECLARE
    v_has_updated_at_trigger BOOLEAN := FALSE;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS tg
        JOIN pg_catalog.pg_class AS c ON c.oid = tg.tgrelid
        JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'tasks'
          AND tg.tgname = 'set_tasks_updated_at'
          AND NOT tg.tgisinternal
    ) INTO v_has_updated_at_trigger;

    IF v_has_updated_at_trigger THEN
        EXECUTE 'ALTER TABLE public.tasks DISABLE TRIGGER set_tasks_updated_at';
    END IF;

    UPDATE public.tasks AS t
    SET project_id = (
        SELECT p.id
        FROM public.projects AS p
        WHERE p.owner_id = t.user_id
          AND p.is_personal IS TRUE
        ORDER BY p.created_at ASC, p.id ASC
        LIMIT 1
    )
    WHERE t.project_id IS NULL;

    IF v_has_updated_at_trigger THEN
        EXECUTE 'ALTER TABLE public.tasks ENABLE TRIGGER set_tasks_updated_at';
    END IF;
END;
$$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.tasks WHERE project_id IS NULL) THEN
        RAISE EXCEPTION 'Migration aborted: found tasks with NULL project_id after backfill';
    END IF;
END;
$$;

ALTER TABLE public.tasks
    ALTER COLUMN project_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS tasks_project_id_idx ON public.tasks (project_id);
CREATE INDEX IF NOT EXISTS tasks_project_id_status_idx ON public.tasks (project_id, status);
CREATE INDEX IF NOT EXISTS tasks_project_id_created_at_idx ON public.tasks (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tasks_assignee_id_idx ON public.tasks (assignee_id);

-- ------------------------------------------------------------------------------
-- 5. Non-recursive SECURITY DEFINER RLS helpers (private schema)
--    Internal 2-arg helpers are never granted to authenticated/anon/PUBLIC.
--    RLS-facing helpers derive caller identity strictly via auth.uid().
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_user_project_owner(p_project_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT p_user_id IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM public.projects
           WHERE id = p_project_id
             AND owner_id = p_user_id
       );
$$;

CREATE OR REPLACE FUNCTION private.is_user_active_project_member(p_project_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT p_user_id IS NOT NULL
       AND (
           EXISTS (
               SELECT 1
               FROM public.projects
               WHERE id = p_project_id
                 AND owner_id = p_user_id
           )
           OR EXISTS (
               SELECT 1
               FROM public.project_members
               WHERE project_id = p_project_id
                 AND user_id = p_user_id
                 AND status = 'active'
           )
       );
$$;

CREATE OR REPLACE FUNCTION private.is_user_project_admin_or_owner(p_project_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT p_user_id IS NOT NULL
       AND (
           EXISTS (
               SELECT 1
               FROM public.projects
               WHERE id = p_project_id
                 AND owner_id = p_user_id
           )
           OR EXISTS (
               SELECT 1
               FROM public.project_members
               WHERE project_id = p_project_id
                 AND user_id = p_user_id
                 AND status = 'active'
                 AND role IN ('owner', 'admin')
           )
       );
$$;

CREATE OR REPLACE FUNCTION private.is_project_owner(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT private.is_user_project_owner(p_project_id, auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.is_active_project_member(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT private.is_user_active_project_member(p_project_id, auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.is_project_admin_or_owner(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT private.is_user_project_admin_or_owner(p_project_id, auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.shares_active_project_with(p_other_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT auth.uid() IS NOT NULL
       AND p_other_user_id IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM public.project_members AS pm_self
           JOIN public.project_members AS pm_other
             ON pm_self.project_id = pm_other.project_id
           WHERE pm_self.user_id = auth.uid()
             AND pm_self.status = 'active'
             AND pm_other.user_id = p_other_user_id
             AND pm_other.status = 'active'
       );
$$;

CREATE OR REPLACE FUNCTION private.can_assign_project_member(p_project_id UUID, p_assignee_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT private.is_user_active_project_member(p_project_id, auth.uid())
       AND (
           p_assignee_id IS NULL
           OR private.is_user_active_project_member(p_project_id, p_assignee_id)
       );
$$;

CREATE OR REPLACE FUNCTION private.current_user_verified_email()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
    SELECT pg_catalog.lower(pg_catalog.btrim(u.email))
    FROM auth.users AS u
    WHERE u.id = auth.uid()
      AND u.email IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION private.is_user_project_owner(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_user_active_project_member(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_user_project_admin_or_owner(UUID, UUID) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION private.is_project_owner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_active_project_member(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_project_admin_or_owner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.shares_active_project_with(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_assign_project_member(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_user_verified_email() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_project_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_project_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_project_admin_or_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.shares_active_project_with(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_assign_project_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_user_verified_email() TO authenticated;

-- ------------------------------------------------------------------------------
-- 6. Transactional integrity triggers (tasks & project_members)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_task_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
DECLARE
    v_is_valid_assignee BOOLEAN := FALSE;
    v_caller_id UUID := auth.uid();
    v_workspace_owner_id UUID;
BEGIN
    IF TG_OP = 'INSERT' AND current_user IN ('anon', 'authenticated') THEN
        IF v_caller_id IS NULL OR NEW.user_id IS DISTINCT FROM v_caller_id THEN
            RAISE EXCEPTION 'Task creator (user_id) must match authenticated user'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    IF TG_OP = 'INSERT' AND NEW.project_id IS NULL THEN
        IF current_user IN ('anon', 'authenticated') THEN
            v_workspace_owner_id := v_caller_id;
        ELSE
            v_workspace_owner_id := COALESCE(v_caller_id, NEW.user_id);
        END IF;

        SELECT p.id
        INTO NEW.project_id
        FROM public.projects AS p
        WHERE p.owner_id = v_workspace_owner_id
          AND p.is_personal IS TRUE
        ORDER BY p.created_at ASC, p.id ASC
        LIMIT 1;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
        RAISE EXCEPTION 'Task creator (user_id) is immutable'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND OLD.project_id IS NOT NULL
       AND NEW.project_id IS DISTINCT FROM OLD.project_id THEN
        RAISE EXCEPTION 'Task project_id cannot be changed via task update'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.assignee_id IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.projects AS p
            WHERE p.id = NEW.project_id
              AND p.owner_id = NEW.assignee_id
        ) INTO v_is_valid_assignee;

        IF NOT v_is_valid_assignee THEN
            PERFORM 1
            FROM public.project_members AS pm
            WHERE pm.project_id = NEW.project_id
              AND pm.user_id = NEW.assignee_id
              AND pm.status = 'active'
            FOR SHARE;

            v_is_valid_assignee := FOUND;
        END IF;

        IF NOT v_is_valid_assignee THEN
            RAISE EXCEPTION 'Assignee must be an active member of the selected project'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_task_integrity ON public.tasks;
CREATE TRIGGER enforce_task_integrity
    BEFORE INSERT OR UPDATE ON public.tasks
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_task_integrity();

CREATE OR REPLACE FUNCTION public.handle_member_deactivated_or_removed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE'
       OR (TG_OP = 'UPDATE' AND OLD.status = 'active' AND NEW.status <> 'active') THEN
        UPDATE public.tasks
        SET assignee_id = NULL,
            updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now())
        WHERE project_id = OLD.project_id
          AND assignee_id = OLD.user_id;
    END IF;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_project_member_removed_or_deactivated ON public.project_members;
CREATE TRIGGER on_project_member_removed_or_deactivated
    AFTER DELETE OR UPDATE OF status ON public.project_members
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_member_deactivated_or_removed();

CREATE OR REPLACE FUNCTION public.protect_project_owner_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.role = 'owner' THEN
        IF NOT private.is_user_project_owner(NEW.project_id, NEW.user_id)
           OR NEW.status <> 'active' THEN
            RAISE EXCEPTION 'Only the active project owner may hold the owner membership'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE'
       AND OLD.role = 'owner'
       AND private.is_user_project_owner(OLD.project_id, OLD.user_id) THEN
        RAISE EXCEPTION 'Project owner membership cannot be removed while they own the project'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND (NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
        RAISE EXCEPTION 'Project membership identity (project_id, user_id) cannot be changed'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND OLD.role = 'owner'
       AND (NEW.role <> 'owner' OR NEW.status <> 'active') THEN
        RAISE EXCEPTION 'Project owner membership must remain active with owner role'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.role = 'owner'
       AND OLD.role <> 'owner' THEN
        RAISE EXCEPTION 'Project owner role cannot be assigned via membership update'
            USING ERRCODE = '42501';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS enforce_project_owner_membership ON public.project_members;
CREATE TRIGGER enforce_project_owner_membership
    BEFORE INSERT OR UPDATE OR DELETE ON public.project_members
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_project_owner_membership();

-- ------------------------------------------------------------------------------
-- 7. Row Level Security (RLS) Policies
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (full_name) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can read own and active teammate profiles" ON public.profiles;
CREATE POLICY "Users can read own and active teammate profiles"
    ON public.profiles
    FOR SELECT
    USING (
        auth.uid() = id
        OR private.shares_active_project_with(id)
    );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles
    FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.projects FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;

DROP POLICY IF EXISTS "Owner and active members can read projects" ON public.projects;
CREATE POLICY "Owner and active members can read projects"
    ON public.projects
    FOR SELECT
    USING (
        owner_id = auth.uid()
        OR private.is_active_project_member(id)
    );

DROP POLICY IF EXISTS "Authenticated users can create own projects" ON public.projects;
CREATE POLICY "Authenticated users can create own projects"
    ON public.projects
    FOR INSERT
    WITH CHECK (
        auth.uid() = owner_id
        AND is_personal IS FALSE
    );

DROP POLICY IF EXISTS "Project owner can update project" ON public.projects;
CREATE POLICY "Project owner can update project"
    ON public.projects
    FOR UPDATE
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Project owner only can delete project" ON public.projects;
CREATE POLICY "Project owner only can delete project"
    ON public.projects
    FOR DELETE
    USING (
        owner_id = auth.uid()
        AND is_personal IS FALSE
    );

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.project_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_members TO authenticated;

DROP POLICY IF EXISTS "Owner and active members can read project roster" ON public.project_members;
CREATE POLICY "Owner and active members can read project roster"
    ON public.project_members
    FOR SELECT
    USING (private.is_active_project_member(project_id));

DROP POLICY IF EXISTS "Owner or admin can add project members" ON public.project_members;
CREATE POLICY "Owner or admin can add project members"
    ON public.project_members
    FOR INSERT
    WITH CHECK (
        status = 'active'
        AND (
            (private.is_project_owner(project_id) AND role IN ('admin', 'member'))
            OR (private.is_project_admin_or_owner(project_id) AND role = 'member')
        )
    );

DROP POLICY IF EXISTS "Owner or admin can update eligible memberships" ON public.project_members;
CREATE POLICY "Owner or admin can update eligible memberships"
    ON public.project_members
    FOR UPDATE
    USING (
        (private.is_project_owner(project_id) AND role <> 'owner')
        OR (private.is_project_admin_or_owner(project_id) AND role = 'member')
    )
    WITH CHECK (
        (private.is_project_owner(project_id) AND role IN ('admin', 'member'))
        OR (private.is_project_admin_or_owner(project_id) AND role = 'member')
    );

DROP POLICY IF EXISTS "Owner or admin can remove members or active member can leave" ON public.project_members;
CREATE POLICY "Owner or admin can remove members or active member can leave"
    ON public.project_members
    FOR DELETE
    USING (
        (private.is_project_owner(project_id) AND role <> 'owner')
        OR (private.is_project_admin_or_owner(project_id) AND role = 'member')
        OR (user_id = auth.uid() AND role <> 'owner' AND status = 'active')
    );

ALTER TABLE public.project_invitations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.project_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.project_invitations TO authenticated;

DROP POLICY IF EXISTS "Project admins and invitee can read invitations" ON public.project_invitations;
CREATE POLICY "Project admins and invitee can read invitations"
    ON public.project_invitations
    FOR SELECT
    USING (
        private.is_project_admin_or_owner(project_id)
        OR pg_catalog.lower(invited_email) = private.current_user_verified_email()
    );

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;

DROP POLICY IF EXISTS "Users can read their own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can insert their own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can update their own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can delete their own tasks" ON public.tasks;

DROP POLICY IF EXISTS "Owner and active members can read project tasks" ON public.tasks;
CREATE POLICY "Owner and active members can read project tasks"
    ON public.tasks
    FOR SELECT
    USING (private.is_active_project_member(project_id));

DROP POLICY IF EXISTS "Owner and active members can create tasks" ON public.tasks;
CREATE POLICY "Owner and active members can create tasks"
    ON public.tasks
    FOR INSERT
    WITH CHECK (
        auth.uid() = user_id
        AND private.is_active_project_member(project_id)
        AND private.can_assign_project_member(project_id, assignee_id)
    );

DROP POLICY IF EXISTS "Owner and active members can edit tasks" ON public.tasks;
CREATE POLICY "Owner and active members can edit tasks"
    ON public.tasks
    FOR UPDATE
    USING (private.is_active_project_member(project_id))
    WITH CHECK (
        private.is_active_project_member(project_id)
        AND private.can_assign_project_member(project_id, assignee_id)
    );

DROP POLICY IF EXISTS "Owner or project admin can delete tasks" ON public.tasks;
CREATE POLICY "Owner or project admin can delete tasks"
    ON public.tasks
    FOR DELETE
    USING (private.is_project_admin_or_owner(project_id));

-- ------------------------------------------------------------------------------
-- 8. Secured, consent-based & non-enumerating email invitation RPCs
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.add_project_member_by_email(UUID, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.add_project_member_by_email(
    p_project_id UUID,
    p_email TEXT,
    p_role TEXT DEFAULT 'member'
)
RETURNS TABLE (
    project_id UUID,
    requested_role TEXT,
    outcome TEXT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_is_owner BOOLEAN := FALSE;
    v_normalized_email TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_email, '')));
    v_role TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_role, 'member')));
    v_existing_membership public.project_members%ROWTYPE;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF NOT private.is_user_project_admin_or_owner(p_project_id, v_caller_id) THEN
        RAISE EXCEPTION 'Only project owners or admins can manage membership' USING ERRCODE = '42501';
    END IF;

    v_is_owner := private.is_user_project_owner(p_project_id, v_caller_id);

    IF v_role NOT IN ('member', 'admin') THEN
        RAISE EXCEPTION 'Invalid member role: must be member or admin' USING ERRCODE = '22023';
    END IF;

    IF v_role = 'admin' AND NOT v_is_owner THEN
        RAISE EXCEPTION 'Only the project owner can assign the admin role' USING ERRCODE = '42501';
    END IF;

    IF v_normalized_email = '' THEN
        RAISE EXCEPTION 'Email address is required' USING ERRCODE = '22023';
    END IF;

    -- Inspect only existing members of this project (never external profiles)
    SELECT pm.*
    INTO v_existing_membership
    FROM public.project_members AS pm
    JOIN public.profiles AS pr
      ON pr.id = pm.user_id
    WHERE pm.project_id = p_project_id
      AND pg_catalog.lower(pr.email) = v_normalized_email
    LIMIT 1;

    IF FOUND THEN
        IF v_existing_membership.role = 'admin' AND NOT v_is_owner THEN
            RAISE EXCEPTION 'Only the project owner can manage or reactivate admin memberships'
                USING ERRCODE = '42501';
        END IF;

        IF v_existing_membership.role = 'owner' THEN
            RETURN QUERY
            SELECT
                p_project_id,
                v_role,
                'invitation_processed'::TEXT,
                'If an account matches that email address, a project invitation has been recorded.'::TEXT;
            RETURN;
        END IF;

        IF v_existing_membership.status = 'active' THEN
            IF v_is_owner AND v_existing_membership.role IS DISTINCT FROM v_role THEN
                UPDATE public.project_members
                SET role = v_role,
                    updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now())
                WHERE id = v_existing_membership.id;
            END IF;

            RETURN QUERY
            SELECT
                p_project_id,
                v_role,
                'invitation_processed'::TEXT,
                'If an account matches that email address, a project invitation has been recorded.'::TEXT;
            RETURN;
        END IF;
    END IF;

    INSERT INTO public.project_invitations (project_id, invited_email, invited_by, role, status)
    VALUES (p_project_id, v_normalized_email, v_caller_id, v_role, 'pending')
    ON CONFLICT (project_id, pg_catalog.lower(invited_email)) WHERE status = 'pending' DO UPDATE
    SET role = CASE
            WHEN v_is_owner THEN EXCLUDED.role
            ELSE public.project_invitations.role
        END,
        invited_by = EXCLUDED.invited_by,
        updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now());

    RETURN QUERY
    SELECT
        p_project_id,
        v_role,
        'invitation_processed'::TEXT,
        'If an account matches that email address, a project invitation has been recorded.'::TEXT;
END;
$$;

DROP FUNCTION IF EXISTS public.respond_to_project_invitation(UUID, BOOLEAN);
CREATE OR REPLACE FUNCTION public.respond_to_project_invitation(
    p_invitation_id UUID,
    p_accept BOOLEAN
)
RETURNS TABLE (
    invitation_id UUID,
    project_id UUID,
    role TEXT,
    status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_verified_email TEXT := private.current_user_verified_email();
    v_invitation public.project_invitations%ROWTYPE;
    v_next_status TEXT := CASE WHEN p_accept IS TRUE THEN 'accepted' ELSE 'declined' END;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF v_verified_email IS NULL THEN
        RAISE EXCEPTION 'A verified email address is required to respond to invitations'
            USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_invitation
    FROM public.project_invitations AS inv
    WHERE inv.id = p_invitation_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_invitation.status <> 'pending'
       OR pg_catalog.lower(v_invitation.invited_email) <> v_verified_email THEN
        RAISE EXCEPTION 'Pending invitation not found for this verified account'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.project_invitations
    SET status = v_next_status,
        responded_by = v_caller_id,
        responded_at = pg_catalog.timezone('utc'::text, pg_catalog.now()),
        updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now())
    WHERE id = v_invitation.id;

    IF p_accept IS TRUE AND NOT private.is_user_project_owner(v_invitation.project_id, v_caller_id) THEN
        INSERT INTO public.project_members (project_id, user_id, role, status)
        VALUES (v_invitation.project_id, v_caller_id, v_invitation.role, 'active')
        ON CONFLICT (project_id, user_id) DO UPDATE
        SET role = CASE
                WHEN EXCLUDED.role = 'admin' THEN 'admin'
                ELSE public.project_members.role
            END,
            status = 'active',
            updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now());
    END IF;

    RETURN QUERY
    SELECT
        v_invitation.id,
        v_invitation.project_id,
        v_invitation.role,
        v_next_status;
END;
$$;

DROP FUNCTION IF EXISTS public.revoke_project_invitation(UUID);
CREATE OR REPLACE FUNCTION public.revoke_project_invitation(
    p_invitation_id UUID
)
RETURNS TABLE (
    invitation_id UUID,
    project_id UUID,
    status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private, pg_temp
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_invitation public.project_invitations%ROWTYPE;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    SELECT *
    INTO v_invitation
    FROM public.project_invitations AS inv
    WHERE inv.id = p_invitation_id
    FOR UPDATE;

    IF NOT FOUND OR v_invitation.status <> 'pending' THEN
        RAISE EXCEPTION 'Pending invitation not found' USING ERRCODE = 'P0002';
    END IF;

    IF NOT private.is_user_project_admin_or_owner(v_invitation.project_id, v_caller_id) THEN
        RAISE EXCEPTION 'Only project owners or admins can revoke invitations' USING ERRCODE = '42501';
    END IF;

    IF v_invitation.role = 'admin'
       AND NOT private.is_user_project_owner(v_invitation.project_id, v_caller_id) THEN
        RAISE EXCEPTION 'Only the project owner can revoke admin invitations' USING ERRCODE = '42501';
    END IF;

    UPDATE public.project_invitations
    SET status = 'revoked',
        responded_at = pg_catalog.timezone('utc'::text, pg_catalog.now()),
        updated_at = pg_catalog.timezone('utc'::text, pg_catalog.now())
    WHERE id = v_invitation.id;

    RETURN QUERY
    SELECT
        v_invitation.id,
        v_invitation.project_id,
        'revoked'::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.add_project_member_by_email(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_to_project_invitation(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_project_invitation(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.add_project_member_by_email(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_project_invitation(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_project_invitation(UUID) TO authenticated;

-- Remove legacy 2-argument RLS helpers if upgrading from an earlier revision
DROP FUNCTION IF EXISTS private.is_project_owner(UUID, UUID);
DROP FUNCTION IF EXISTS private.is_active_project_member(UUID, UUID);
DROP FUNCTION IF EXISTS private.is_project_admin_or_owner(UUID, UUID);
DROP FUNCTION IF EXISTS private.shares_active_project_with(UUID, UUID);

COMMIT;
