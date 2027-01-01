CREATE OR REPLACE FUNCTION public.start_arena_room(room_id uuid) RETURNS public.arena_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE room public.arena_rooms; BEGIN
 SELECT * INTO room FROM public.arena_rooms WHERE id=start_arena_room.room_id FOR UPDATE;
 IF room.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only host can start'; END IF;
 IF room.started_at IS NOT NULL OR (SELECT count(*) FROM public.arena_members m WHERE m.room_id=start_arena_room.room_id)<2 THEN RAISE EXCEPTION 'Two players required'; END IF;
 UPDATE public.arena_rooms SET started_at=now() WHERE id=start_arena_room.room_id RETURNING * INTO room;
 RETURN room; END; $$;
CREATE OR REPLACE FUNCTION public.leave_arena_room(room_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 DELETE FROM public.arena_members m WHERE m.room_id=leave_arena_room.room_id AND m.user_id=auth.uid();
 UPDATE public.arena_rooms r SET owner_id=(SELECT m.user_id FROM public.arena_members m WHERE m.room_id=leave_arena_room.room_id ORDER BY m.joined_at LIMIT 1) WHERE r.id=leave_arena_room.room_id AND r.owner_id=auth.uid() AND EXISTS(SELECT 1 FROM public.arena_members m WHERE m.room_id=leave_arena_room.room_id);
 END; $$;