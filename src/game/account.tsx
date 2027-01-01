import { createContext, useContext, useEffect, useState, type ReactNode, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { accountAddress, normalizeUsername, validUsername, multiplayerUnlocked } from "./accountRules";
import { OnlineLobby } from "./OnlineLobby";
import type { ArenaConnection } from "./online";

type Profile = { id: string; username: string };
const AccountContext = createContext<{ user: User | null; profile: Profile | null; ready: boolean; profileError: string }>({ user: null, profile: null, ready: false, profileError: "" });

export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [profileError, setProfileError] = useState("");
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => { if (active) { setUser(data.user); setReady(true); } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      setProfile(null);
      setUser(session?.user ?? null);
      setReady(true);
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [queryClient, router]);
  useEffect(() => {
    let active = true;
    setProfile(null);
    setProfileError("");
    if (user) void supabase.from("profiles").select("id,username").eq("id", user.id).single().then(({ data, error }) => {
      if (active) { setProfile(data); if (error) setProfileError("Profile could not load. Please log out and log in again."); }
    });
    return () => { active = false; };
  }, [user]);
  return <AccountContext.Provider value={{ user, profile, ready, profileError }}>{children}</AccountContext.Provider>;
}

export function AccountControls({ onOnlineStart }: { onOnlineStart: (connection: ArenaConnection) => void }) {
  const { user, profile, ready, profileError } = useContext(AccountContext);
  const [open, setOpen] = useState(false);
  const [lobby, setLobby] = useState(false);
  const [signup, setSignup] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const queryClient = useQueryClient();
  const unlocked = multiplayerUnlocked(user?.id ?? null, profile?.id ?? null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!validUsername(username)) { setMessage("Use 3–20 letters, numbers or underscores for your username."); return; }
    if (password.length < 8) { setMessage("Password must be at least 8 characters."); return; }
    setBusy(true);
    try {
      const credentials = { email: accountAddress(username), password };
      const result = signup
        ? await supabase.auth.signUp({ ...credentials, options: { data: { username: normalizeUsername(username) }, emailRedirectTo: window.location.origin } })
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) { setMessage(signup ? "Account could not be created. Try another username or a stronger password." : "Username or password is incorrect, or sign-in is unavailable. Try again."); return; }
      setPassword("");
      if (result.data.session) setOpen(false);
      else setMessage("Account needs confirmation. Username-only signup is temporarily unavailable.");
    } catch { setMessage("Connection failed. Please try again."); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    setBusy(false);
    if (error) { setMessage("Log out failed. Please try again."); return; }
    setLobby(false);
  }
  return <div className="volt-account">
    <div className="volt-account-actions">
      {user ? <button className="volt-menu-button" disabled={busy} onClick={logout}>LOG OUT</button> : <button className="volt-menu-button" disabled={!ready} onClick={() => { setMessage(""); setOpen(true); }}>LOG IN</button>}
      <button className="volt-menu-button" disabled={!ready} onClick={() => unlocked ? setLobby(true) : setOpen(true)}>{unlocked ? "MULTIPLAYER · UNLOCKED" : "MULTIPLAYER · LOCKED"}</button>
    </div>
    {profile && <div className="volt-player-profile"><strong>{profile.username}</strong><span>PLAYER ID: {profile.id}</span></div>}
    {profileError && <p role="alert">{profileError}</p>}
    {!open && message && <p role="alert">{message}</p>}
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) setPassword(""); }}>
      <DialogContent className="volt-account-dialog">
        <DialogTitle>{signup ? "Create your Volt Arena account" : "Log in to Volt Arena"}</DialogTitle>
        <DialogDescription>Your account works across devices. Sign in to unlock multiplayer access.</DialogDescription>
        <form onSubmit={submit} className="volt-account-form">
          <label htmlFor="volt-username">Username</label><input id="volt-username" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} maxLength={20} required disabled={busy} />
          <label htmlFor="volt-password">Password</label><input id="volt-password" type="password" autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} minLength={8} required disabled={busy} />
          {message && <p role="alert">{message}</p>}
          <button className="volt-primary" disabled={busy}>{busy ? "PLEASE WAIT…" : signup ? "SIGN UP" : "LOG IN"}</button>
        </form>
        <button className="volt-menu-button" disabled={busy} onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "Already registered? Log in" : "New player? Sign up"}</button>
        <p className="volt-account-warning">No email is collected. Email-based password recovery is not available—keep your password safe. Progress and settings remain on this device.</p>
      </DialogContent>
    </Dialog>
    <Dialog open={lobby && unlocked} onOpenChange={setLobby}>
      <DialogContent className="volt-account-dialog">
        <DialogTitle>Multiplayer access unlocked</DialogTitle>
        <DialogDescription>Welcome, {profile?.username}. Your player account is ready.</DialogDescription>
        {user && profile && <OnlineLobby userId={user.id} username={profile.username} onStart={connection => { setLobby(false); onOnlineStart(connection); }} />}
      </DialogContent>
    </Dialog>
  </div>;
}