CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,20}$'), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own player profile" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE FUNCTION public.create_player_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN INSERT INTO public.profiles(id, username) VALUES (NEW.id, NEW.raw_user_meta_data->>'username'); RETURN NEW; END; $$;
REVOKE EXECUTE ON FUNCTION public.create_player_profile() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER create_player_profile_on_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_player_profile();