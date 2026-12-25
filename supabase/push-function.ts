// Supabase Edge Function named "push"
// Sends a phone notification to the OTHER person.
// Makes its own notification keys on first use and keeps them in the private app_keys table.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import { SignJWT, importPKCS8 } from "npm:jose@5";

// iPhone app notifications go through Apple (APNs).
// Secrets needed for that: APNS_KEY (the .p8 file text), APNS_KEY_ID, APNS_TEAM_ID
const BUNDLE_ID = "com.naser.us";
let apnsJwt = "", apnsAt = 0;
async function apnsToken() {
  if (apnsJwt && Date.now() - apnsAt < 45 * 60 * 1000) return apnsJwt;
  const key = await importPKCS8(Deno.env.get("APNS_KEY")!.replace(/\\n/g, "\n"), "ES256");
  apnsJwt = await new SignJWT({}).setProtectedHeader({ alg: "ES256", kid: Deno.env.get("APNS_KEY_ID")! }).setIssuer(Deno.env.get("APNS_TEAM_ID")!).setIssuedAt().sign(key);
  apnsAt = Date.now();
  return apnsJwt;
}
async function sendApns(token: string, title: string, body: string, type: string, tag: string, badge: number) {
  const isCall = type === "call" || type === "video";
  const r = await fetch(`https://api.push.apple.com/3/device/${token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${await apnsToken()}`,
      "apns-topic": BUNDLE_ID,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-collapse-id": tag.slice(0, 64),
      "apns-expiration": String(Math.floor(Date.now() / 1000) + (isCall ? 45 : 86400)),
    },
    body: JSON.stringify({ aps: { alert: { title, body }, badge, sound: "default", "thread-id": type, "interruption-level": isCall ? "time-sensitive" : "active" }, type }),
  });
  return r.status;
}

// A call rings like a phone call: a special push that iOS answers with its own call screen, even when the app is closed.
// what: "ring" | "stop" (the caller gave up)
async function sendVoip(token: string, data: Record<string, string>) {
  const r = await fetch(`https://api.push.apple.com/3/device/${token}`, {
    method: "POST",
    headers: {
      authorization: `bearer ${await apnsToken()}`,
      "apns-topic": BUNDLE_ID + ".voip",
      "apns-push-type": "voip",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 30),
    },
    body: JSON.stringify({ aps: {}, ...data }),
  });
  return r.status;
}
// the "decline" button works while the app is closed: the phone calls this address itself. The mark proves we made it
async function mark(id: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("no:" + id)));
  return [...s].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Notification texts. Messages never show their content.
// The plain one is sent by him (so it speaks to her), "_f" is sent by her (so it speaks to him).
const TEXTS: Record<string, { ar: [string, string]; en: [string, string] }> = {
  message: { ar: ["Us", "رسالة جديدة 💬"], en: ["Us", "New message 💬"] },
  call: { ar: ["Us", "مكالمة واردة 📞"], en: ["Us", "Incoming call 📞"] },
  video: { ar: ["Us", "مكالمة فيديو واردة 🎥"], en: ["Us", "Incoming video call 🎥"] },
  missed: { ar: ["Us", "مكالمة فايتة"], en: ["Us", "Missed call"] },
  miss: { ar: ["Us", "وحشتيني ❤️"], en: ["Us", "I miss you ❤️"] },
  miss_f: { ar: ["Us", "وحشتني ❤️"], en: ["Us", "I miss you ❤️"] },
  touch: { ar: ["Us", "مستنيكي تلمسي الشاشة 👆"], en: ["Us", "Waiting for your touch 👆"] },
  touch_f: { ar: ["Us", "مستنياك تلمس الشاشة 👆"], en: ["Us", "Waiting for your touch 👆"] },
  moon: { ar: ["Us", "بيبص للقمر دلوقتي 🌙"], en: ["Us", "Looking at the moon right now 🌙"] },
  moon_f: { ar: ["Us", "بتبص للقمر دلوقتي 🌙"], en: ["Us", "Looking at the moon right now 🌙"] },
  moonboth: { ar: ["Us", "بصّيتوا للقمر في نفس الوقت 🌕✨"], en: ["Us", "You both looked at the moon together 🌕✨"] },
  game: { ar: ["Us", "عايز يلعب معاكي 🎮"], en: ["Us", "Wants to play with you 🎮"] },
  game_f: { ar: ["Us", "عايزة تلعب معاك 🎮"], en: ["Us", "Wants to play with you 🎮"] },
  upset: { ar: ["Us", "فيه حد زعلان منك 🥺"], en: ["Us", "Someone is upset with you 🥺"] },
  makeup: { ar: ["Us", "جالك صلح 🤍"], en: ["Us", "Someone made up with you 🤍"] },
  letter: { ar: ["Us", "جواب جديد مستنيكي 💌"], en: ["Us", "A new letter is waiting 💌"] },
  letter_f: { ar: ["Us", "جواب جديد مستنيك 💌"], en: ["Us", "A new letter is waiting 💌"] },
  vent: { ar: ["Us", "فيه فضفضة جديدة… اسمعي بس 🤍"], en: ["Us", "Something was shared with you… just listen 🤍"] },
  vent_f: { ar: ["Us", "فيه فضفضة جديدة… اسمع بس 🤍"], en: ["Us", "Something was shared with you… just listen 🤍"] },
  heard: { ar: ["Us", "سمعتك 🤍"], en: ["Us", "I hear you 🤍"] },
  thought: { ar: ["Us", "خاطرة جديدة ✨"], en: ["Us", "A new thought ✨"] },
  comment: { ar: ["Us", "تعليق جديد على خاطرتك 💭"], en: ["Us", "A comment on your thought 💭"] },
  quiz: { ar: ["Us", "عنده سؤال ليكي: تعرفيه قد إيه؟ 🧠"], en: ["Us", "How well do you know me? A new question 🧠"] },
  quiz_f: { ar: ["Us", "عندها سؤال ليك: تعرفها قد إيه؟ 🧠"], en: ["Us", "How well do you know me? A new question 🧠"] },
  koko: { ar: ["Us", "كوكو جايبلك رسالة 🦜💌"], en: ["Us", "Koko has a message for you 🦜💌"] },
  memory: { ar: ["Us", "ذكرى جديدة ليكم 📷"], en: ["Us", "A new memory 📷"] },
  daily: { ar: ["Us", "جاوب على سؤال اليوم، دورك 💭"], en: ["Us", "Answered today's question, your turn 💭"] },
  daily_f: { ar: ["Us", "جاوبت على سؤال اليوم، دورك 💭"], en: ["Us", "Answered today's question, your turn 💭"] },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") ?? "";
    const admin = createClient(url, service);
    // declined from the iPhone's call screen
    const q = new URL(req.url).searchParams, no = q.get("no");
    if (no) {
      if (!/^[0-9a-f-]{36}$/.test(no) || q.get("k") !== (await mark(no))) return new Response("no", { status: 403, headers: cors });
      await admin.from("calls").update({ status: "declined", ended_at: new Date().toISOString() }).eq("id", no).eq("status", "ringing");
      return new Response("ok", { headers: cors });
    }
    const { data: u } = await admin.auth.getUser(auth.replace("Bearer ", ""));
    if (!u?.user) return new Response("no", { status: 401, headers: cors });
    const me = u.user.id;
    const { data: profs } = await admin.from("profiles").select("id, name, partner_nick, lang, gender");
    if (!profs?.some((p) => p.id === me)) return new Response("no", { status: 401, headers: cors }); // only the two of you

    const { type = "message", tag } = await req.json().catch(() => ({}));
    const { data: rows } = await admin.from("app_keys").select("name, value").in("name", ["vapid_public", "vapid_private"]);
    let pub = rows?.find((r) => r.name === "vapid_public")?.value, priv = rows?.find((r) => r.name === "vapid_private")?.value;
    if (!pub || !priv) {
      const k = webpush.generateVAPIDKeys();
      await admin.from("app_keys").upsert([{ name: "vapid_public", value: k.publicKey }, { name: "vapid_private", value: k.privateKey }]);
      pub = k.publicKey; priv = k.privateKey;
    }
    if (type === "vapid") return new Response(JSON.stringify({ key: pub }), { headers: { ...cors, "Content-Type": "application/json" } });
    webpush.setVapidDetails("mailto:us@example.com", pub, priv);

    const { data: subs } = await admin.from("push_subs").select("endpoint, owner, sub").neq("owner", me);
    const meFemale = profs?.find((p) => p.id === me)?.gender === "f";
    const langOf = (id: string) => (profs?.find((p) => p.id === id)?.lang === "en" ? "en" : "ar");
    // the number on the app icon: messages of mine they haven't seen yet
    const { count } = await admin.from("messages").select("id", { count: "exact", head: true }).eq("sender", me).eq("deleted", false).is("seen_at", null);
    const badge = Math.max(1, count ?? 1);

    // a call: phones that can ring like a phone get that, and no ordinary notification next to it
    const callId = /^call-([0-9a-f-]{36})$/.exec(tag ?? "")?.[1], ring = type === "call" || type === "video", rings = new Set<string>();
    if (callId && (ring || type === "missed")) {
      const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
      for (const s of (subs ?? []).filter((x) => x.sub.voip)) {
        const p = profs?.find((x) => x.id === s.owner), my = profs?.find((x) => x.id === me);
        const data: Record<string, string> = ring
          ? { what: "ring", id: callId, kind: type === "video" ? "video" : "audio", name: p?.partner_nick || my?.name || "Us", no: `${url}/functions/v1/push?no=${callId}&k=${await mark(callId)}`, auth: anon }
          : { what: "stop", id: callId, name: p?.partner_nick || my?.name || "Us" };
        try {
          const st = await sendVoip(s.sub.voip, data);
          if (st === 200) rings.add(s.owner);
          if (st === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
        } catch (_) { /* the ordinary notification goes out below */ }
      }
    }

    for (const s of subs ?? []) {
      if (s.sub.voip || (ring && rings.has(s.owner))) continue;
      const t = (meFemale && TEXTS[type + "_f"]) || TEXTS[type] || TEXTS.message;
      const [title, body] = t[langOf(s.owner)];
      const payload = JSON.stringify({ title, body, type, tag: tag ?? type });
      try {
        if (s.sub.apns) {
          const st = await sendApns(s.sub.apns, title, body, type, tag ?? type, badge);
          if (st === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
          continue;
        }
        await webpush.sendNotification(s.sub, payload, { TTL: type === "call" || type === "video" ? 45 : 86400, urgency: "high" });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
      }
    }
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
