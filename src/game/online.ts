import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { validPlayerPacket, type PlayerPacket } from "./onlineRules";

export type ArenaRoom = Database["public"]["Tables"]["arena_rooms"]["Row"];
export type RoomPlayer = { user_id: string; username: string };
export class ArenaConnection {
  channel: RealtimeChannel;
  players: RoomPlayer[] = [];
  onlineIds = new Set<string>();
  states = new Map<string, PlayerPacket>();
  ready = false;
  transferred = false;
  closed = false;
  started = false;
  onChange: () => void = () => {};
  onStart: () => void = () => {};
  onHit: (from: string, amount: number, shot: string) => void = () => {};
  onAward: (killer: string, victim: string) => void = () => {};
  error = "";
  private seq = 0;
  private sentAt = 0;
  private signature = "";
  private seen = new Set<string>();
  constructor(public room: ArenaRoom, public userId: string, public username: string) {
    this.channel = supabase.channel(`arena:${room.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: userId } } });
    this.channel.on("presence", { event: "sync" }, () => {
      this.onlineIds = new Set(Object.keys(this.channel.presenceState()));
      void this.refresh();
    }).on("broadcast", { event: "player" }, ({ payload }) => {
      if (!validPlayerPacket(payload) || payload.id === this.userId || !this.players.some(p => p.user_id === payload.id)) return;
      if (payload.seq > (this.states.get(payload.id)?.seq ?? -1)) this.states.set(payload.id, payload);
    }).on("broadcast", { event: "hit" }, ({ payload }) => {
      if (payload.target !== this.userId || !this.players.some(p => p.user_id === payload.from) || typeof payload.amount !== "number" || !Number.isFinite(payload.amount) || payload.amount <= 0 || payload.amount > 400 || typeof payload.shot !== "string" || this.seen.has(payload.shot)) return;
      this.seen.add(payload.shot);
      if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value ?? "");
      this.onHit(payload.from, payload.amount, payload.shot);
    }).on("broadcast", { event: "award" }, ({ payload }) => {
      if (typeof payload.shot !== "string" || this.seen.has(`award:${payload.shot}`) || !this.players.some(p => p.user_id === payload.victim) || !this.players.some(p => p.user_id === payload.killer)) return;
      this.seen.add(`award:${payload.shot}`);
      this.onAward(payload.killer, payload.victim);
    }).on("postgres_changes", { event: "UPDATE", schema: "public", table: "arena_rooms", filter: `id=eq.${room.id}` }, () => { void this.refresh(); })
      .subscribe(status => {
        this.ready = status === "SUBSCRIBED";
        if (this.ready) { this.error = ""; void this.channel.track({ username }); void this.refresh(); }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") this.error = "Connection interrupted. Leave and rejoin the room.";
        this.onChange();
      });
  }
  async refresh() {
    if (this.closed) return;
    const [roomResult, roster] = await Promise.all([
      supabase.from("arena_rooms").select("*").eq("id", this.room.id).single(),
      supabase.from("arena_members").select("user_id,username").eq("room_id", this.room.id).order("user_id"),
    ]);
    if (this.closed) return;
    if (roomResult.error || roster.error) { this.error = "Room could not load. Leave and try again."; this.onChange(); return; }
    this.room = roomResult.data;
    this.players = roster.data;
    this.onChange();
    if (this.ready && this.room.started_at && !this.started) { this.started = true; this.onStart(); }
  }
  sendPlayer(packet: Omit<PlayerPacket, "id" | "seq">, now: number) {
    if (!this.ready || this.closed || document.hidden || now - this.sentAt < 125) return;
    const signature = JSON.stringify(packet);
    if (signature === this.signature && now - this.sentAt < 1000) return;
    this.signature = signature;
    this.sentAt = now;
    void this.channel.send({ type: "broadcast", event: "player", payload: { ...packet, id: this.userId, seq: ++this.seq } });
  }
  hit(target: string, amount: number) {
    void this.channel.send({ type: "broadcast", event: "hit", payload: { from: this.userId, target, amount, shot: `${this.userId}:${++this.seq}` } });
  }
  award(killer: string, shot: string) {
    void this.channel.send({ type: "broadcast", event: "award", payload: { killer, victim: this.userId, shot } });
  }
  async close() {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    await supabase.removeChannel(this.channel);
    await supabase.rpc("leave_arena_room", { room_id: this.room.id });
  }
}