-- =========================================================================
-- Migration: Fix Supabase Storage RLS Policies for gallery-media Bucket
-- Enables high-speed CDN photo uploads and fast global caching
-- =========================================================================

-- 1. Ensure the gallery-media bucket exists, is public, and accepts images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'gallery-media',
    'gallery-media',
    true,
    10485760, -- 10MB limit
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

-- 2. Allow public/anon read access so images serve instantly from Supabase CDN
DROP POLICY IF EXISTS "Allow public read gallery media" ON storage.objects;
DROP POLICY IF EXISTS "Public Access Gallery Media" ON storage.objects;
CREATE POLICY "Allow public read gallery media"
ON storage.objects FOR SELECT
TO public, anon, authenticated
USING (bucket_id = 'gallery-media');

-- 3. Allow public/anon uploads to gallery-media bucket
DROP POLICY IF EXISTS "Allow upload to gallery media" ON storage.objects;
DROP POLICY IF EXISTS "Allow admin upload to gallery media" ON storage.objects;
CREATE POLICY "Allow upload to gallery media"
ON storage.objects FOR INSERT
TO public, anon, authenticated
WITH CHECK (bucket_id = 'gallery-media');

-- 4. Allow updates in gallery-media bucket
DROP POLICY IF EXISTS "Allow update to gallery media" ON storage.objects;
DROP POLICY IF EXISTS "Allow admin update to gallery media" ON storage.objects;
CREATE POLICY "Allow update to gallery media"
ON storage.objects FOR UPDATE
TO public, anon, authenticated
USING (bucket_id = 'gallery-media')
WITH CHECK (bucket_id = 'gallery-media');

-- 5. Allow deletion from gallery-media bucket
DROP POLICY IF EXISTS "Allow delete from gallery media" ON storage.objects;
DROP POLICY IF EXISTS "Allow admin delete from gallery media" ON storage.objects;
CREATE POLICY "Allow delete from gallery media"
ON storage.objects FOR DELETE
TO public, anon, authenticated
USING (bucket_id = 'gallery-media');
