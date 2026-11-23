-- Migration: Enable full cloud persistence for payment_categories and system_config
-- Ensures that administrative changes (dues, categories, config, president photo)
-- persist across all devices, sessions, and public visitor checkouts.

-- 1. Ensure table structure, type constraints, and columns
ALTER TABLE IF EXISTS public.system_config
  ADD COLUMN IF NOT EXISTS president_image TEXT DEFAULT 'images/president.jpg?v=2.0';

ALTER TABLE IF EXISTS public.payment_categories
  DROP CONSTRAINT IF EXISTS payment_categories_type_check;

ALTER TABLE IF EXISTS public.payment_categories
  ADD CONSTRAINT payment_categories_type_check
  CHECK (type IN ('monthly', 'fixed', 'custom', 'dues', 'donation', 'reunion', 'levy'));

-- 2. Grant permissions on payment_categories and system_config to anon, authenticated, and service_role
GRANT ALL ON TABLE public.payment_categories TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.system_config TO anon, authenticated, service_role;

-- 3. Row Level Security for payment_categories
ALTER TABLE public.payment_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view payment categories" ON public.payment_categories;
DROP POLICY IF EXISTS "Allow select payment categories" ON public.payment_categories;
CREATE POLICY "Allow select payment categories"
ON public.payment_categories FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Allow insert payment categories" ON public.payment_categories;
CREATE POLICY "Allow insert payment categories"
ON public.payment_categories FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update payment categories" ON public.payment_categories;
CREATE POLICY "Allow update payment categories"
ON public.payment_categories FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete payment categories" ON public.payment_categories;
CREATE POLICY "Allow delete payment categories"
ON public.payment_categories FOR DELETE
TO anon, authenticated
USING (true);

-- 4. Row Level Security for system_config
ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view config" ON public.system_config;
DROP POLICY IF EXISTS "Allow select system config" ON public.system_config;
CREATE POLICY "Allow select system config"
ON public.system_config FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Allow update system config" ON public.system_config;
CREATE POLICY "Allow update system config"
ON public.system_config FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow insert system config" ON public.system_config;
CREATE POLICY "Allow insert system config"
ON public.system_config FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- 5. Clean up obsolete/test rows first to avoid unique constraint collisions
DELETE FROM public.payment_categories 
WHERE id IN ('1', '2', '3', 'dues-annual', 'annual_dues', 'development_levy', 'event_registration', 'reunion_fee', 'special_levy')
   OR name IN ('Monthly Dues', 'Project Donation', 'Reunion Fee', 'Annual Dues');

-- 6. Seed / Sync Official Categories
INSERT INTO public.payment_categories (id, name, type, base_amount, description, is_active)
VALUES
  ('monthly_dues', 'Monthly Dues', 'monthly', 5000.00, 'Mandatory monthly welfare and operations dues.', true),
  ('welfare_contribution', 'Welfare Contribution', 'custom', 5000.00, 'Voluntary support fund for alumni welfare and emergency assistance.', true),
  ('donation', 'Donation', 'custom', 10000.00, 'General philanthropy and endowment donations for the association.', true),
  ('project_contribution', 'Project Contribution', 'custom', 20000.00, 'Direct financing of ongoing alumni school rehabilitation projects.', true),
  ('other_payments', 'Other Payments', 'custom', 5000.00, 'Miscellaneous alumni association fees and contributions.', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  type = EXCLUDED.type,
  base_amount = EXCLUDED.base_amount,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active;

-- 7. Upsert Singleton system_config Row
INSERT INTO public.system_config (id, association_name, slogan, monthly_dues_rate, president_image)
VALUES (1, 'CIC ALUMNI 1995 SET', 'Connecting the Past. Building the Future.', 5000.00, 'images/president.jpg?v=2.0')
ON CONFLICT (id) DO UPDATE SET
  association_name = EXCLUDED.association_name,
  slogan = EXCLUDED.slogan,
  monthly_dues_rate = EXCLUDED.monthly_dues_rate,
  president_image = EXCLUDED.president_image;

-- 8. Add payment_categories and system_config to Realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'payment_categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_categories;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'system_config'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.system_config;
  END IF;
END $$;
