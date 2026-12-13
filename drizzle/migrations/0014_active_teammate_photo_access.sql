ALTER POLICY "Users can view their own files and teammates' profile photos"
ON storage.objects
USING (
  bucket_id = 'user-files'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (
      (storage.foldername(name))[2] = 'profile'
      AND name = (storage.foldername(name))[1] || '/profile/avatar'
      AND (storage.foldername(name))[1] IN (
        SELECT m.user_id::text FROM public.org_members m
        WHERE m.org_id = (SELECT public.my_org_id()) AND m.active = true
      )
    )
  )
);