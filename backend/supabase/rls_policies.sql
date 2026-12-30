-- ============================================================================
-- PeerLoop — Supabase Row Level Security (RLS), Realtime & Storage Policies
-- Run this script in the Supabase SQL Editor AFTER running:
--   alembic upgrade head
--
-- Notes:
-- - The FastAPI backend connects using PostgreSQL credentials and performs
--   full server-side JWT verification and resource-level authorization.
-- - These RLS policies protect direct Supabase PostgREST / Realtime client
--   connections using `auth.uid()` so users can never read or modify other
--   users' private records.
-- ============================================================================

-- 1. Enable RLS on all 18 application tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connection_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

-- 2. Users & Profiles
CREATE POLICY "users_select_own"
  ON public.users FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Skills, User Skills & Availability
CREATE POLICY "skills_select_approved_or_own"
  ON public.skills FOR SELECT
  TO authenticated
  USING (is_approved = true OR created_by_user_id = auth.uid());

CREATE POLICY "user_skills_select_authenticated"
  ON public.user_skills FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "availability_select_authenticated"
  ON public.availability FOR SELECT
  TO authenticated
  USING (true);

-- 4. Connections & Connection Requests (participants only)
CREATE POLICY "connection_requests_select_party"
  ON public.connection_requests FOR SELECT
  TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "connections_select_party"
  ON public.connections FOR SELECT
  TO authenticated
  USING (user_a_id = auth.uid() OR user_b_id = auth.uid());

-- 5. Learning Sessions (meeting links should always be fetched via FastAPI)
CREATE POLICY "session_participants_select_party"
  ON public.session_participants FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "session_requests_select_party"
  ON public.session_requests FOR SELECT
  TO authenticated
  USING (
    requester_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_requests.session_id AND s.host_id = auth.uid()
    )
  );

-- 6. Conversations & Messages (participants only — powers Supabase Realtime!)
CREATE POLICY "conversations_select_participant"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (user_a_id = auth.uid() OR user_b_id = auth.uid());

CREATE POLICY "conversation_participants_select_own"
  ON public.conversation_participants FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "messages_select_participant"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user_a_id = auth.uid() OR c.user_b_id = auth.uid())
    )
  );

-- Note: inserts into messages, xp_transactions, reviews, and notifications are
-- intentionally NOT granted directly to clients — they flow through the FastAPI
-- backend where business rules and duplicate prevention are enforced.

-- 7. Notifications (recipient only)
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 8. Gamification & Reviews (read-only to authenticated users)
CREATE POLICY "reviews_select_authenticated"
  ON public.reviews FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "achievements_select_authenticated"
  ON public.achievements FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "user_achievements_select_own"
  ON public.user_achievements FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "xp_transactions_select_own"
  ON public.xp_transactions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 9. Enable Supabase Realtime on messages and notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- 10. Storage Bucket Setup (create bucket named 'avatars' as public in Supabase UI)
-- Users may only upload/update inside their own `<user_id>/` folder.
-- CREATE POLICY "avatars_public_read"
--   ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
-- CREATE POLICY "avatars_user_upload"
--   ON storage.objects FOR INSERT TO authenticated
--   WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 11. Session Resources Vault (create PRIVATE bucket named 'session-resources' in Supabase UI)
-- Only confirmed participants of a session can view/upload files inside `<session_id>/`.
-- CREATE POLICY "session_resources_participant_select"
--   ON storage.objects FOR SELECT TO authenticated
--   USING (
--     bucket_id = 'session-resources'
--     AND EXISTS (
--       SELECT 1 FROM public.session_participants sp
--       WHERE sp.session_id::text = (storage.foldername(name))[1]
--         AND sp.user_id = auth.uid()
--     )
--   );
-- CREATE POLICY "session_resources_participant_insert"
--   ON storage.objects FOR INSERT TO authenticated
--   WITH CHECK (
--     bucket_id = 'session-resources'
--     AND EXISTS (
--       SELECT 1 FROM public.session_participants sp
--       WHERE sp.session_id::text = (storage.foldername(name))[1]
--         AND sp.user_id = auth.uid()
--     )
--   );
-- CREATE POLICY "session_resources_owner_or_host_delete"
--   ON storage.objects FOR DELETE TO authenticated
--   USING (
--     bucket_id = 'session-resources'
--     AND (
--       owner = auth.uid()
--       OR EXISTS (
--         SELECT 1 FROM public.sessions s
--         WHERE s.id::text = (storage.foldername(name))[1]
--           AND s.host_id = auth.uid()
--       )
--     )
--   );

-- 12. PeerLoop v3 Tables (run AFTER `alembic upgrade head` for 0002_v3_endorsements_and_circles)
ALTER TABLE public.skill_endorsements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_circles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_circle_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_circle_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "skill_endorsements_select_public"
  ON public.skill_endorsements FOR SELECT
  USING (true);

CREATE POLICY "study_circles_select_visible"
  ON public.study_circles FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR EXISTS (
      SELECT 1 FROM public.study_circle_members m
      WHERE m.circle_id = study_circles.id AND m.user_id = auth.uid()
    )
  );

CREATE POLICY "study_circle_members_select_visible"
  ON public.study_circle_members FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.study_circles c
      WHERE c.id = study_circle_members.circle_id AND c.is_public = true
    )
  );

CREATE POLICY "study_circle_posts_select_visible"
  ON public.study_circle_posts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.study_circles c
      WHERE c.id = study_circle_posts.circle_id
        AND (
          c.is_public = true
          OR EXISTS (
            SELECT 1 FROM public.study_circle_members m
            WHERE m.circle_id = c.id AND m.user_id = auth.uid()
          )
        )
    )
  );

-- 13. PeerLoop v4 Tables (run AFTER `alembic upgrade head` for 0003_v4_snapshots_and_interviews)
ALTER TABLE public.session_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mock_interview_scorecards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "session_snapshots_select_participant"
  ON public.session_snapshots FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.session_participants sp
      WHERE sp.session_id = session_snapshots.session_id AND sp.user_id = auth.uid()
    )
  );

CREATE POLICY "mock_interview_scorecards_select_party"
  ON public.mock_interview_scorecards FOR SELECT
  TO authenticated
  USING (interviewer_id = auth.uid() OR candidate_id = auth.uid());
