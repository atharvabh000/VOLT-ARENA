import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArenaConnection } from "./online";
import { roomCanStart, roomCapacity, type ArenaMode } from "./onlineRules";

export function OnlineLobby({ userId, username, onStart }: { userId: string; username: string; onStart: (connection: ArenaConnection) => void }) {
  const connection = useRef<ArenaConnection | null>(null);
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const start = useRef(onStart);
  start.current = onStart;
  useEffect(() => () => { if (!connection.current?.transferred) void connection.current?.close(); }, []);
  async function enter(mode: ArenaMode, matchmaking: boolean, friendCode?: string) {
    setBusy(true); setError("");
    try {
      const { data, error: failure } = await supabase.rpc("enter_arena_room", { request_mode: mode, matchmaking, ...(friendCode ? { friend_code: friendCode } : {}) });
      if (failure || !data) { setError("Room unavailable or full. Check the code and try again."); return; }
      const room = new ArenaConnection(data, userId, username);
      room.onChange = () => redraw(n => n + 1);
      room.onStart = () => { room.transferred = true; start.current(room); };
      connection.current = room;
      redraw(n => n + 1);
    } catch { setError("Could not connect. Please try again."); }
    finally { setBusy(false); }
  }
  async function startMatch() {
    const room = connection.current;
    if (!room) return;
    setBusy(true);
    const { error: failure } = await supabase.rpc("start_arena_room", { room_id: room.room.id });
    if (failure) setError("Two connected players and the host are needed to start.");
    else await room.refresh();
    setBusy(false);
  }
  const room = connection.current;
  const online = room?.players.filter(p => room.onlineIds.has(p.user_id)) ?? [];
  return <div className="volt-online-lobby">
    <p>Casual online matches · North Avenue · 5 minutes · no bots</p>
    {room ? <>
      <strong>ROOM CODE: {room.room.code}</strong>
      <p>{room.room.mode === "duel" ? "DUEL · 1v1" : "ONLINE FFA"} · {online.length}/{roomCapacity(room.room.mode as ArenaMode)} connected</p>
      <ul aria-label="Connected players">{online.map(p => <li key={p.user_id}>{p.username}{p.user_id === room.room.owner_id ? " · HOST" : ""}</li>)}</ul>
      <p role="status">{room.error || (!room.ready ? "Connecting…" : online.length < 2 ? "Waiting for another player…" : "Players connected. Host can start the match.")}</p>
      {room.room.owner_id === userId && <button className="volt-primary" disabled={busy || !room.ready || !roomCanStart(online.length, room.room.mode as ArenaMode)} onClick={startMatch}>START ONLINE MATCH</button>}
      <button className="volt-menu-button" disabled={busy} onClick={async () => { await room.close(); connection.current = null; redraw(n => n + 1); }}>LEAVE ROOM</button>
    </> : <>
      <h3>PLAY WITH FRIENDS</h3>
      <button className="volt-menu-button" disabled={busy} onClick={() => enter("ffa", false)}>CREATE FRIEND FFA</button>
      <button className="volt-menu-button" disabled={busy} onClick={() => enter("duel", false)}>CREATE FRIEND DUEL</button>
      <label htmlFor="volt-room-code">Friend room code</label>
      <input id="volt-room-code" value={code} maxLength={8} onChange={e => setCode(e.target.value.toUpperCase())} />
      <button className="volt-menu-button" disabled={busy || !/^[A-Z0-9]{8}$/.test(code)} onClick={() => enter("ffa", false, code)}>JOIN FRIEND ROOM</button>
      <h3>ONLINE PLAY</h3>
      <button className="volt-primary" disabled={busy} onClick={() => enter("ffa", true)}>ONLINE FFA</button>
      <button className="volt-menu-button" disabled={busy} onClick={() => enter("duel", true)}>DUELS · 1v1</button>
      <p>Public modes find an open room or create one. Another online player is needed; you are not matched with bots.</p>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}