-- Migration: Enable full cloud persistence and public access for public.members table
GRANT ALL ON TABLE public.members TO anon, authenticated, service_role;

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to members" ON public.members;
DROP POLICY IF EXISTS "Allow select members" ON public.members;
CREATE POLICY "Allow select members"
ON public.members FOR SELECT
TO anon, authenticated, public
USING (true);

DROP POLICY IF EXISTS "Allow insert members" ON public.members;
CREATE POLICY "Allow insert members"
ON public.members FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update members" ON public.members;
CREATE POLICY "Allow update members"
ON public.members FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete members" ON public.members;
CREATE POLICY "Allow delete members"
ON public.members FOR DELETE
TO anon, authenticated
USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.members;
  END IF;
END $$;
