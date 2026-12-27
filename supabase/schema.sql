-- =============================================================================
-- Centrify — Secure Credential Verification System
-- Dayalbagh Educational Institute (DEI)
-- Database Schema for Supabase (PostgreSQL)
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid() (enabled by default on Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES TABLE (Links to Supabase auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    login_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    department TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'general')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    initial_password_enc TEXT NULL,
    created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles USING btree (role);
CREATE INDEX IF NOT EXISTS idx_profiles_department ON public.profiles USING btree (department);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles USING btree (is_active);

-- -----------------------------------------------------------------------------
-- 2. CERTIFICATES TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.certificates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    verification_code TEXT NOT NULL UNIQUE,
    student_name TEXT NOT NULL,
    roll_no TEXT NOT NULL,
    course_or_event TEXT NOT NULL,
    achievement TEXT NOT NULL,
    issue_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    revoke_reason TEXT NULL,
    revoked_at TIMESTAMPTZ NULL,
    issued_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    -- Optional studio metadata for rich printable PDF rendering
    citation TEXT NULL,
    template_preset TEXT NOT NULL DEFAULT 'classic' CHECK (template_preset IN ('classic', 'modern', 'heritage', 'honors')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Ensure revocation metadata is consistent
    CONSTRAINT chk_revocation_fields CHECK (
        (status = 'ACTIVE' AND revoked_at IS NULL) OR
        (status = 'REVOKED' AND revoked_at IS NOT NULL AND revoke_reason IS NOT NULL AND length(trim(revoke_reason)) > 0)
    )
);

-- Explicit B-Tree index for sub-300ms public verification lookups by code
CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_verification_code_btree
    ON public.certificates USING btree (verification_code);

CREATE INDEX IF NOT EXISTS idx_certificates_issued_by
    ON public.certificates USING btree (issued_by);

CREATE INDEX IF NOT EXISTS idx_certificates_status
    ON public.certificates USING btree (status);

CREATE INDEX IF NOT EXISTS idx_certificates_roll_no
    ON public.certificates USING btree (roll_no);

CREATE INDEX IF NOT EXISTS idx_certificates_issue_date
    ON public.certificates USING btree (issue_date DESC);

-- Composite index for duplicate detection checks (roll_no + course_or_event)
CREATE INDEX IF NOT EXISTS idx_certificates_roll_course
    ON public.certificates USING btree (lower(roll_no), lower(course_or_event));

-- -----------------------------------------------------------------------------
-- 3. AUDIT LOGS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    action TEXT NOT NULL CHECK (action IN (
        'CREATE_GENERAL',
        'ISSUE_CERT',
        'BULK_UPLOAD',
        'REVOKE_CERT',
        'DISABLE_GENERAL'
    )),
    target_ref TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
    ON public.audit_logs USING btree (actor_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
    ON public.audit_logs USING btree (action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON public.audit_logs USING btree (created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. TEMPLATES TABLE (Smart Certificate Template Upload & AI Placement)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('image/png', 'image/jpeg', 'application/pdf')),
    qr_box JSONB NOT NULL DEFAULT '{"x": 80, "y": 68, "width": 14, "height": 20}'::jsonb,
    code_box JSONB NOT NULL DEFAULT '{"x": 79, "y": 90, "fontSize": 10}'::jsonb,
    text_boxes JSONB NULL DEFAULT '{}'::jsonb,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_templates_created_by
    ON public.templates USING btree (created_by);

CREATE INDEX IF NOT EXISTS idx_templates_created_at
    ON public.templates USING btree (created_at DESC);

-- Optional link from issued certificates to a saved custom template
ALTER TABLE public.certificates
    ADD COLUMN IF NOT EXISTS template_id UUID NULL REFERENCES public.templates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_certificates_template_id
    ON public.certificates USING btree (template_id);

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS)
-- Note: The Centrify Express backend uses SUPABASE_SERVICE_ROLE_KEY and
-- enforces strict RBAC + active-account checks on every endpoint.
-- RLS below locks down direct anonymous/client access to protect student data.
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

-- Helper function to check admin role safely without recursion
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
    );
$$;

-- Admins can view all profiles
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
    ON public.profiles FOR SELECT
    USING (public.is_admin());

-- Generals can read their own issued certificates; Admins can read all
DROP POLICY IF EXISTS "Read own or admin certificates" ON public.certificates;
CREATE POLICY "Read own or admin certificates"
    ON public.certificates FOR SELECT
    USING (
        issued_by = auth.uid()
        OR public.is_admin()
    );

-- Only active Generals can insert certificates directly if using anon client
DROP POLICY IF EXISTS "Active staff can insert certificates" ON public.certificates;
CREATE POLICY "Active staff can insert certificates"
    ON public.certificates FOR INSERT
    WITH CHECK (
        issued_by = auth.uid()
        AND EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND is_active = TRUE
        )
    );

-- Generals can update (revoke) their own certificates
DROP POLICY IF EXISTS "Issuers can revoke own certificates" ON public.certificates;
CREATE POLICY "Issuers can revoke own certificates"
    ON public.certificates FOR UPDATE
    USING (issued_by = auth.uid())
    WITH CHECK (issued_by = auth.uid());

-- Admins can view all audit logs
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
CREATE POLICY "Admins can view audit logs"
    ON public.audit_logs FOR SELECT
    USING (public.is_admin());

-- Staff can manage their own templates; Admins can view all
DROP POLICY IF EXISTS "Manage own or admin templates" ON public.templates;
CREATE POLICY "Manage own or admin templates"
    ON public.templates FOR SELECT
    USING (created_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Insert own templates" ON public.templates;
CREATE POLICY "Insert own templates"
    ON public.templates FOR INSERT
    WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Delete own templates" ON public.templates;
CREATE POLICY "Delete own templates"
    ON public.templates FOR DELETE
    USING (created_by = auth.uid() OR public.is_admin());

-- Explicit grants for Supabase service_role (required on newer projects / sb_secret keys)
GRANT USAGE ON SCHEMA public TO service_role, authenticated, anon;
GRANT ALL PRIVILEGES ON TABLE public.profiles TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.certificates TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.audit_logs TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.templates TO service_role;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.certificates TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.templates TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. BOOTSTRAP FIRST ADMINISTRATOR (Manual Post-Setup Step)
-- -----------------------------------------------------------------------------
-- Step A: Create your first admin user in Supabase Dashboard -> Authentication -> Users
--         (e.g., email: admin@dei.ac.in, strong password, Auto Confirm User = ON)
-- Step B: Copy the created user's UUID and run:
--
-- INSERT INTO public.profiles (id, login_id, full_name, department, role, is_active)
-- VALUES (
--     '<PASTE_AUTH_USER_UUID_HERE>',
--     'admin@dei.ac.in',
--     'DEI Central Administrator',
--     'Examination & Central Records',
--     'admin',
--     TRUE
-- );
-- =============================================================================
