-- Migration: Enable full cloud persistence and public access for public.leadership table
-- Ensures that executive leadership members uploaded from the admin portal
-- persist across all sessions, devices, and display live on leadership.html.

CREATE TABLE IF NOT EXISTS public.leadership (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    office TEXT NOT NULL,
    class_year TEXT DEFAULT 'Class of 1995',
    bio TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    display_order INTEGER DEFAULT 0,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure columns exist if table was already created
ALTER TABLE IF EXISTS public.leadership
  ADD COLUMN IF NOT EXISTS class_year TEXT DEFAULT 'Class of 1995';

ALTER TABLE IF EXISTS public.leadership
  ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- 2. Grant permissions on leadership to anon, authenticated, and service_role
GRANT ALL ON TABLE public.leadership TO anon, authenticated, service_role;

-- 3. Row Level Security for leadership
ALTER TABLE public.leadership ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to leadership" ON public.leadership;
DROP POLICY IF EXISTS "Allow select leadership" ON public.leadership;
CREATE POLICY "Allow select leadership"
ON public.leadership FOR SELECT
TO anon, authenticated, public
USING (true);

DROP POLICY IF EXISTS "Allow insert leadership" ON public.leadership;
CREATE POLICY "Allow insert leadership"
ON public.leadership FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update leadership" ON public.leadership;
CREATE POLICY "Allow update leadership"
ON public.leadership FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete leadership" ON public.leadership;
CREATE POLICY "Allow delete leadership"
ON public.leadership FOR DELETE
TO anon, authenticated
USING (true);

-- 4. Enable Realtime for leadership table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'leadership'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.leadership;
  END IF;
END $$;
