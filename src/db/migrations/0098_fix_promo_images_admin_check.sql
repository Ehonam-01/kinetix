-- Custom SQL migration file, put your code below! --

-- Fixes "permission denied for table profiles" when an admin uploads a
-- promo visual (user report, 10 December 2026). Migration 0095 checked the
-- admin role with `EXISTS (SELECT 1 FROM public.profiles ...)` run as the
-- `authenticated` role, which has no grant on profiles — the same bug
-- migration 0050 fixed for course thumbnails and reward images. Same fix:
-- the SECURITY DEFINER public.is_admin() from 0050.
DROP POLICY IF EXISTS "Admins can upload promo images" ON storage.objects;--> statement-breakpoint
CREATE POLICY "Admins can upload promo images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'promo-images' AND public.is_admin());--> statement-breakpoint
DROP POLICY IF EXISTS "Admins can replace promo images" ON storage.objects;--> statement-breakpoint
CREATE POLICY "Admins can replace promo images" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'promo-images' AND public.is_admin());--> statement-breakpoint
DROP POLICY IF EXISTS "Admins can delete promo images" ON storage.objects;--> statement-breakpoint
CREATE POLICY "Admins can delete promo images" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'promo-images' AND public.is_admin());
