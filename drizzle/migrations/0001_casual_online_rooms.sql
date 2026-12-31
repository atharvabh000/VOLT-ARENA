CREATE TABLE public.arena_rooms (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)), owner_id uuid NOT NULL REFERENCES public.profiles(id), mode text NOT NULL CHECK (mode IN ('ffa','duel')), is_public boolean NOT NULL DEFAULT false, started_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX arena_rooms_owner_idx ON public.arena_rooms(owner_id);
CREATE INDEX arena_rooms_matchmaking_idx ON public.arena_rooms(mode,created_at) WHERE is_public AND started_at IS NULL;
CREATE TABLE public.arena_members (room_id uuid NOT NULL REFERENCES public.arena_rooms(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES public.profiles(id), username text NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(room_id,user_id));
CREATE INDEX arena_members_user_idx ON public.arena_members(user_id,room_id);
GRANT SELECT ON public.arena_rooms, public.arena_members TO authenticated;
GRANT ALL ON public.arena_rooms, public.arena_members TO service_role;
ALTER TABLE public.arena_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arena_members ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.arena_member(room uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT EXISTS(SELECT 1 FROM public.arena_members WHERE room_id=room AND user_id=(select auth.uid())); $$;
REVOKE ALL ON FUNCTION public.arena_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arena_member(uuid) TO authenticated;
CREATE POLICY "Members read rooms" ON public.arena_rooms FOR SELECT TO authenticated USING (public.arena_member(id));
CREATE POLICY "Members read roster" ON public.arena_members FOR SELECT TO authenticated USING (public.arena_member(room_id));
CREATE FUNCTION public.enter_arena_room(request_mode text, friend_code text DEFAULT NULL, matchmaking boolean DEFAULT false) RETURNS public.arena_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE room public.arena_rooms; player_name text; cap integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF request_mode NOT IN ('ffa','duel') THEN RAISE EXCEPTION 'Invalid mode'; END IF;
 SELECT username INTO player_name FROM public.profiles WHERE id=auth.uid();
 IF player_name IS NULL THEN RAISE EXCEPTION 'Profile required'; END IF;
 IF friend_code IS NOT NULL THEN
  SELECT * INTO room FROM public.arena_rooms WHERE code=upper(trim(friend_code)) AND created_at>now()-interval '2 hours' AND started_at IS NULL FOR UPDATE;
  IF room.id IS NULL THEN RAISE EXCEPTION 'Room unavailable'; END IF;
 ELSIF matchmaking THEN
  PERFORM pg_advisory_xact_lock(hashtext('arena-match-'||request_mode));
  SELECT r.* INTO room FROM public.arena_rooms r WHERE mode=request_mode AND is_public AND started_at IS NULL AND created_at>now()-interval '30 minutes' AND (SELECT count(*) FROM public.arena_members m WHERE m.room_id=r.id)<CASE WHEN request_mode='duel' THEN 2 ELSE 4 END ORDER BY created_at LIMIT 1 FOR UPDATE;
 END IF;
 IF room.id IS NULL THEN
  INSERT INTO public.arena_rooms(owner_id,mode,is_public) VALUES(auth.uid(),request_mode,matchmaking) RETURNING * INTO room;
 END IF;
 cap:=CASE WHEN room.mode='duel' THEN 2 ELSE 4 END;
 IF NOT EXISTS(SELECT 1 FROM public.arena_members WHERE room_id=room.id AND user_id=auth.uid()) AND (SELECT count(*) FROM public.arena_members WHERE room_id=room.id)>=cap THEN RAISE EXCEPTION 'Room full'; END IF;
 INSERT INTO public.arena_members(room_id,user_id,username) VALUES(room.id,auth.uid(),player_name) ON CONFLICT DO NOTHING;
 RETURN room;
END; $$;
CREATE FUNCTION public.start_arena_room(room_id uuid) RETURNS public.arena_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE room public.arena_rooms; BEGIN
 SELECT * INTO room FROM public.arena_rooms WHERE id=room_id FOR UPDATE;
 IF room.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only host can start'; END IF;
 IF room.started_at IS NOT NULL OR (SELECT count(*) FROM public.arena_members m WHERE m.room_id=room_id)<2 THEN RAISE EXCEPTION 'Two players required'; END IF;
 UPDATE public.arena_rooms SET started_at=now() WHERE id=room_id RETURNING * INTO room;
 RETURN room; END; $$;
CREATE FUNCTION public.leave_arena_room(room_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 DELETE FROM public.arena_members m WHERE m.room_id=room_id AND m.user_id=auth.uid();
 UPDATE public.arena_rooms r SET owner_id=(SELECT m.user_id FROM public.arena_members m WHERE m.room_id=room_id ORDER BY m.joined_at LIMIT 1) WHERE r.id=room_id AND r.owner_id=auth.uid() AND EXISTS(SELECT 1 FROM public.arena_members m WHERE m.room_id=room_id);
 END; $$;
REVOKE ALL ON FUNCTION public.enter_arena_room(text,text,boolean),public.start_arena_room(uuid),public.leave_arena_room(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.enter_arena_room(text,text,boolean),public.start_arena_room(uuid),public.leave_arena_room(uuid) TO authenticated;
CREATE FUNCTION public.can_use_arena_topic(topic text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT EXISTS(SELECT 1 FROM public.arena_members m WHERE 'arena:'||m.room_id::text=topic AND m.user_id=(select auth.uid())); $$;
REVOKE ALL ON FUNCTION public.can_use_arena_topic(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_use_arena_topic(text) TO authenticated;
CREATE POLICY "Arena members receive" ON realtime.messages FOR SELECT TO authenticated USING (public.can_use_arena_topic(realtime.topic()));
CREATE POLICY "Arena members send" ON realtime.messages FOR INSERT TO authenticated WITH CHECK (public.can_use_arena_topic(realtime.topic()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.arena_rooms;