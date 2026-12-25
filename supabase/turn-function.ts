// Edge Function "turn": gives the app short-lived Cloudflare TURN credentials for calls.
// Secrets needed: CF_TURN_KEY_ID, CF_TURN_API_TOKEN
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  // only the two signed-in users may get call credentials
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u } = await admin.auth.getUser((req.headers.get("Authorization") ?? "").replace("Bearer ", ""));
  if (!u?.user) return json({ error: "no" }, 401);
  const { data: mine } = await admin.from("profiles").select("id").eq("id", u.user.id).maybeSingle();
  if (!mine) return json({ error: "no" }, 401);

  const fallback = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
  const id = Deno.env.get("CF_TURN_KEY_ID"), token = Deno.env.get("CF_TURN_API_TOKEN");
  if (!id || !token) return json({ iceServers: fallback });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 86400 }),
    });
    const data = await r.json();
    let servers = data.iceServers;
    if (servers && !Array.isArray(servers)) servers = [servers];
    // some browsers stall on port 53, drop it
    servers = (servers || []).map((s: { urls: string | string[] }) => ({ ...s, urls: ([] as string[]).concat(s.urls).filter((x) => !/:53(\?|$)/.test(x)) }));
    return json({ iceServers: servers.length ? servers : fallback });
  } catch (_e) {
    return json({ iceServers: fallback });
  }
});
