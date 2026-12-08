ALTER TABLE "promo_codes" ADD COLUMN "image_url" text;--> statement-breakpoint
-- The promo visuals: public read (the homepage popup), written by admins
-- only — same shape as reward-images (0041) and mentor-services (0091).
DO $$ BEGIN IF to_regclass('storage.buckets') IS NOT NULL THEN INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('promo-images', 'promo-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']) ON CONFLICT (id) DO NOTHING; END IF; END $$;--> statement-breakpoint
CREATE POLICY "Anyone can view promo images" ON storage.objects FOR SELECT TO public USING (bucket_id = 'promo-images');--> statement-breakpoint
CREATE POLICY "Admins can upload promo images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'promo-images' AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'ADMIN'));--> statement-breakpoint
CREATE POLICY "Admins can replace promo images" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'promo-images' AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'ADMIN'));--> statement-breakpoint
CREATE POLICY "Admins can delete promo images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'promo-images' AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'ADMIN'));
