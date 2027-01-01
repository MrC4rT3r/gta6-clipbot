/**
 * ViceCityMoments Uploader — Cloudflare Worker (free plan).
 *
 * A small web app that uses TikTok Login Kit + Content Posting API (Direct Post)
 * so the channel owner can publish their own GTA 6 highlight videos to their own
 * TikTok account. It follows TikTok's Direct Post UX guidelines: shows the
 * creator's account, lets them pick privacy (no default), interaction settings,
 * commercial content disclosure, shows the consent text, and the post status.
 *
 * Secrets / variables (Cloudflare → Worker → Settings → Variables):
 *   TIKTOK_CLIENT_KEY      (secret)  from TikTok for Developers
 *   TIKTOK_CLIENT_SECRET   (secret)  from TikTok for Developers
 *   SESSION_SECRET         (secret)  any long random text (signs the login cookie)
 *   ADMIN_KEY              (secret)  any long random text (protects /admin)
 *   TIKTOK_VERIFICATION    (text, optional)  "tiktokXXXX.txt=tiktok-developers-site-verification=XXXX"
 *                                            (several entries separated by commas)
 *   TERMS_URL, PRIVACY_URL (text, optional)  links shown in the footer
 */

const AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/";
const API = "https://open.tiktokapis.com/v2";
const SCOPES = "user.info.basic,video.publish";
const MUSIC_URL = "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en";
const BRANDED_URL = "https://www.tiktok.com/legal/page/global/bc-policy/en";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      // One or more "file=content" entries, separated by commas, spaces or new lines
      // (e.g. one file for the sandbox and another for production).
      for (const entry of (env.TIKTOK_VERIFICATION || "").split(/[\s,]+/)) {
        if (!entry.includes("=")) continue;
        const [name, content] = entry.split(/=(.+)/);
        if (url.pathname === "/" + name.trim()) return text(content.trim());
      }
      switch (url.pathname) {
        case "/": return await home(request, env);
        case "/login": return await login(request, env);
        case "/callback": return await callback(request, env);
        case "/logout": return logout();
        case "/api/publish": return await publish(request, env);
        case "/api/status": return await status(request, env);
        case "/admin": return await admin(request, env);
        case "/terms": return await legal(env, "terms");
        case "/privacy": return await legal(env, "privacy");
        default: return new Response("Not found", { status: 404 });
      }
    } catch (e) {
      return page(env, "Error", `<div class="card err"><h2>Something went wrong</h2><p>${esc(String(e.message || e))}</p><p><a href="/">Back</a></p></div>`);
    }
  },
};

/* ---------------- pages ---------------- */

async function home(request, env) {
  const s = await getSession(request, env);
  if (!s) {
    return page(env, "ViceCityMoments Uploader", `
      <div class="step">Step 1 · Connect your TikTok account</div>
      <div class="card">
        <h1>ViceCityMoments Uploader</h1>
        <p>Publish your own edited GTA 6 highlight videos to your TikTok account.
        Every video credits the original streamer.</p>
        <a class="btn tiktok" href="/login">Continue with TikTok</a>
        <p class="muted">You will be asked to allow: basic profile info (<code>user.info.basic</code>)
        and posting videos to your account (<code>video.publish</code>). You can revoke access at any time in TikTok settings.</p>
      </div>`);
  }
  const info = await api(env, s.at, "/post/publish/creator_info/query/", {});
  const c = info.data || {};
  const opts = (c.privacy_level_options || []).map(
    (o) => `<option value="${esc(o)}">${esc(PRIVACY_LABELS[o] || o)}</option>`).join("");
  return page(env, "ViceCityMoments Uploader", `
    <div class="step">Step 2 · Connected account</div>
    <div class="card row">
      <img class="avatar" src="${esc(c.creator_avatar_url || "")}" alt="">
      <div><b>${esc(c.creator_nickname || "")}</b><div class="muted">@${esc(c.creator_username || "")}</div></div>
      <a class="link" href="/logout">Log out</a>
    </div>

    <form id="f" class="card">
      <div class="step inner">Step 3 · Choose the video</div>
      <input type="file" id="video" name="video" accept="video/mp4,video/quicktime" required>
      <video id="preview" controls playsinline hidden></video>
      <p class="muted">Max duration for this account: ${esc(c.max_video_post_duration_sec || "?")} seconds.</p>

      <div class="step inner">Step 4 · Caption</div>
      <textarea name="title" maxlength="2200" rows="3" placeholder="Caption, credit and hashtags"></textarea>

      <div class="step inner">Step 5 · Who can view this video</div>
      <select name="privacy" id="privacy" required>
        <option value="" selected disabled>Select privacy…</option>${opts}
      </select>

      <div class="step inner">Step 6 · Allow users to</div>
      <label><input type="checkbox" name="comment" ${c.comment_disabled ? "disabled" : ""}> Comment</label>
      <label><input type="checkbox" name="duet" ${c.duet_disabled ? "disabled" : ""}> Duet</label>
      <label><input type="checkbox" name="stitch" ${c.stitch_disabled ? "disabled" : ""}> Stitch</label>

      <div class="step inner">Step 7 · Content disclosure</div>
      <label><input type="checkbox" id="disclose"> Disclose video content (promotes a brand, product or service)</label>
      <div id="discloseOpts" hidden>
        <label><input type="checkbox" name="brand_organic" id="organic"> Your brand</label>
        <label><input type="checkbox" name="brand_content" id="branded"> Branded content</label>
        <p class="muted" id="discloseNote"></p>
      </div>

      <p class="consent" id="consent">By posting, you agree to TikTok's
        <a href="${MUSIC_URL}" target="_blank">Music Usage Confirmation</a>.</p>
      <button class="btn" id="post" type="submit" disabled>Post to TikTok</button>
      <div id="msg"></div>
    </form>

    <script>
      const f = document.getElementById("f"), v = document.getElementById("video"),
        pv = document.getElementById("preview"), pr = document.getElementById("privacy"),
        btn = document.getElementById("post"), msg = document.getElementById("msg"),
        disclose = document.getElementById("disclose"), dopts = document.getElementById("discloseOpts"),
        organic = document.getElementById("organic"), branded = document.getElementById("branded"),
        note = document.getElementById("discloseNote"), consent = document.getElementById("consent");
      function refresh() {
        const needsPick = disclose.checked && !organic.checked && !branded.checked;
        btn.disabled = !v.files.length || !pr.value || needsPick;
        dopts.hidden = !disclose.checked;
        const priv = pr.querySelector('option[value="SELF_ONLY"]');
        if (priv) priv.disabled = branded.checked;            // branded content can't be private
        if (branded.checked && pr.value === "SELF_ONLY") pr.value = "";
        note.textContent = branded.checked ? 'Your video will be labeled "Paid partnership".'
          : organic.checked ? 'Your video will be labeled "Promotional content".' : "";
        consent.innerHTML = "By posting, you agree to TikTok's " +
          (branded.checked ? '<a href="${BRANDED_URL}" target="_blank">Branded Content Policy</a> and ' : "") +
          '<a href="${MUSIC_URL}" target="_blank">Music Usage Confirmation</a>.';
      }
      v.onchange = () => { if (v.files[0]) { pv.src = URL.createObjectURL(v.files[0]); pv.hidden = false; } refresh(); };
      [pr, disclose, organic, branded].forEach((el) => el.onchange = refresh);
      f.onsubmit = async (e) => {
        e.preventDefault(); btn.disabled = true; msg.className = ""; msg.textContent = "Uploading…";
        const file = v.files[0], fd = new FormData(f), q = new URLSearchParams();
        q.set("privacy", pr.value); q.set("title", fd.get("title") || ""); q.set("size", String(file.size));
        for (const k of ["comment", "duet", "stitch", "brand_content", "brand_organic"]) if (fd.get(k)) q.set(k, "1");
        let r, j;
        try {
          r = await fetch("/api/publish?" + q, { method: "POST", body: file,
                          headers: { "Content-Type": file.type || "video/mp4" } });
          const t = await r.text();
          try { j = JSON.parse(t); } catch { j = { error: "Server error (" + r.status + "): " + t.slice(0, 200) }; }
        } catch (err) { j = { error: "Network error: " + err.message }; r = { ok: false }; }
        if (!r.ok) { msg.className = "err"; msg.textContent = j.error || "Failed"; refresh(); return; }
        msg.textContent = "Uploaded. TikTok is processing the video…";
        for (let i = 0; i < 40; i++) {
          await new Promise((ok) => setTimeout(ok, 3000));
          let s = {};
          try { s = await (await fetch("/api/status?id=" + encodeURIComponent(j.publish_id))).json(); } catch {}
          if (s.status === "PUBLISH_COMPLETE" || s.status === "SEND_TO_USER_INBOX") {
            msg.className = "ok";
            msg.textContent = "✅ Posted! It may take a few minutes for the video to appear on your profile.";
            return;
          }
          if (s.status === "FAILED") { msg.className = "err"; msg.textContent = "TikTok could not publish: " + (s.reason || ""); refresh(); return; }
          if (s.status === "ERROR" && i >= 2) {
            msg.className = "err";
            msg.textContent = "Uploaded, but the status check failed: " + (s.reason || "") + " — check your TikTok profile.";
            return;
          }
          msg.textContent = "TikTok is processing the video… (" + (s.status || "…") + ")";
        }
        msg.textContent = "Still processing. It may take a few minutes to appear on your profile.";
      };
    </script>`);
}

const PRIVACY_LABELS = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Friends",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};

/* ---------------- OAuth ---------------- */

function redirectUri(request) {
  return new URL("/callback", request.url).toString();
}

async function login(request, env) {
  const state = crypto.randomUUID();
  const q = new URLSearchParams({
    client_key: env.TIKTOK_CLIENT_KEY, scope: SCOPES, response_type: "code",
    redirect_uri: redirectUri(request), state,
    disable_auto_auth: "1",   // always show the consent screen, even if already authorized
  });
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${AUTH_URL}?${q}`,
      "Set-Cookie": `oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function callback(request, env) {
  const url = new URL(request.url);
  const state = cookie(request, "oauth_state");
  if (url.searchParams.get("error")) throw new Error(url.searchParams.get("error_description") || "Login cancelled");
  if (!state || state !== url.searchParams.get("state")) throw new Error("Invalid login state, please try again");
  const r = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET,
      code: url.searchParams.get("code") || "", grant_type: "authorization_code",
      redirect_uri: redirectUri(request),
    }),
  });
  const t = await r.json();
  if (!t.access_token) throw new Error(t.error_description || t.error || "Could not get the access token");
  const value = await sign(env, { at: t.access_token, rt: t.refresh_token, oid: t.open_id, exp: Date.now() + t.expires_in * 1000 });
  const headers = new Headers({ Location: "/" });
  headers.append("Set-Cookie", `session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`);
  headers.append("Set-Cookie", "oauth_state=; Path=/; Max-Age=0");
  return new Response(null, { status: 302, headers });
}

function logout() {
  return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": "session=; Path=/; Max-Age=0" } });
}

/* ---------------- posting ---------------- */

async function publish(request, env) {
  if (request.method !== "POST") return json({ error: "POST only" }, 405);
  const s = await getSession(request, env);
  if (!s) return json({ error: "Please log in again" }, 401);
  // The video is the raw request body and the options come in the URL: nothing is parsed or
  // buffered here, so the free plan's CPU limit is never hit.
  const q = new URL(request.url).searchParams;
  const privacy = q.get("privacy") || "";
  const size = Number(request.headers.get("Content-Length") || q.get("size") || 0);
  if (!privacy) return json({ error: "Choose who can view the video" }, 400);
  if (!size || !request.body) return json({ error: "Choose a video" }, 400);
  if (size > 64 * 1024 * 1024) return json({ error: "Video too large (max 64 MB here)" }, 400);

  const init = await api(env, s.at, "/post/publish/video/init/", {
    post_info: {
      title: (q.get("title") || "").slice(0, 2200),
      privacy_level: privacy,
      disable_comment: q.get("comment") !== "1",
      disable_duet: q.get("duet") !== "1",
      disable_stitch: q.get("stitch") !== "1",
      brand_content_toggle: q.get("brand_content") === "1",
      brand_organic_toggle: q.get("brand_organic") === "1",
      video_cover_timestamp_ms: 1000,
    },
    source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: size, total_chunk_count: 1 },
  });
  let body;
  if (typeof FixedLengthStream !== "undefined") {   // Cloudflare: stream straight through
    const { readable, writable } = new FixedLengthStream(size);
    request.body.pipeTo(writable);
    body = readable;
  } else {                                           // local tests (Node)
    body = await request.arrayBuffer();
  }
  const up = await fetch(init.data.upload_url, {
    method: "PUT",
    headers: { "Content-Type": request.headers.get("Content-Type") || "video/mp4",
               "Content-Length": String(size), "Content-Range": `bytes 0-${size - 1}/${size}` },
    body,
  });
  if (!up.ok) return json({ error: `Upload to TikTok failed (${up.status}): ${(await up.text()).slice(0, 200)}` }, 502);
  return json({ publish_id: init.data.publish_id });
}

async function status(request, env) {
  const s = await getSession(request, env);
  if (!s) return json({ error: "Please log in again" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  try {
    const r = await api(env, s.at, "/post/publish/status/fetch/", { publish_id: id });
    return json({ status: r.data?.status || "UNKNOWN", reason: r.data?.fail_reason });
  } catch (e) {
    return json({ status: "ERROR", reason: String(e.message || e) });
  }
}

/* ---------------- owner-only: get the refresh token for the bot ---------------- */

async function admin(request, env) {
  const key = new URL(request.url).searchParams.get("key");
  if (!env.ADMIN_KEY || key !== env.ADMIN_KEY) return new Response("Not found", { status: 404 });
  const s = await getSession(request, env);
  if (!s) return page(env, "Admin", `<div class="card"><p>Log in with TikTok first (<a href="/">home</a>), then open this page again.</p></div>`);
  return page(env, "Admin", `<div class="card"><h2>Token for the bot</h2>
    <p>Save this as the GitHub secret <code>TIKTOK_REFRESH_TOKEN</code>. Don't share it.</p>
    <textarea rows="3" readonly onclick="this.select()">${esc(s.rt || "")}</textarea></div>`);
}

/* ---------------- terms & privacy, served on this same domain ---------------- */

async function legal(env, which) {
  const base = env.DOCS_BASE || "https://mrc4rt3r.github.io/gta6-clipbot";
  const r = await fetch(`${base}/${which}.html`);
  if (!r.ok) return new Response("Not available right now", { status: 502 });
  let html = await r.text();
  html = html.replace(/href="style\.css"/, `href="${base}/style.css"`)
             .replace(/href="(terms|privacy)\.html"/g, 'href="/$1"');
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

/* ---------------- helpers ---------------- */

async function api(env, token, path, body) {
  const r = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (j.error && j.error.code && j.error.code !== "ok") throw new Error(`${j.error.code}: ${j.error.message || ""}`);
  return j;
}

async function hmac(env, data) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return b64url(new Uint8Array(sig));
}

async function sign(env, obj) {
  const data = b64url(new TextEncoder().encode(JSON.stringify(obj)));
  return `${data}.${await hmac(env, data)}`;
}

async function getSession(request, env) {
  const raw = cookie(request, "session");
  if (!raw || !raw.includes(".")) return null;
  const [data, sig] = raw.split(".");
  if ((await hmac(env, data)) !== sig) return null;
  const obj = JSON.parse(new TextDecoder().decode(fromB64url(data)));
  return obj.exp > Date.now() ? obj : null;
}

function cookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? m[1] : null;
}

function b64url(bytes) {
  let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const text = (t) => new Response(t, { headers: { "Content-Type": "text/plain" } });

function page(env, title, body) {
  const terms = env.TERMS_URL || "/terms";
  const privacy = env.PRIVACY_URL || "/privacy";
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
:root{--bg:#f6f6f8;--card:#fff;--fg:#161823;--muted:#6b6f7b;--accent:#fe2c55;--line:#e3e3e8}
@media (prefers-color-scheme:dark){:root{--bg:#121218;--card:#1c1c24;--fg:#f1f1f4;--muted:#a0a3ad;--line:#2c2c36}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:24px 16px 48px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;margin:10px 0 18px}
.row{display:flex;align-items:center;gap:12px}.row .link{margin-left:auto}
.avatar{width:48px;height:48px;border-radius:50%;background:var(--line)}
.step{font-weight:700;color:var(--accent);font-size:14px;text-transform:uppercase;letter-spacing:.04em}
.step.inner{margin:18px 0 6px}
.btn{display:inline-block;background:var(--accent);color:#fff;border:0;border-radius:10px;padding:12px 18px;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer}
.btn:disabled{opacity:.45;cursor:not-allowed}
.muted{color:var(--muted);font-size:14px}label{display:block;margin:6px 0}
select,textarea,input[type=file]{width:100%;font:inherit;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--fg)}
video{width:100%;max-height:420px;margin-top:10px;border-radius:10px;background:#000}
.consent{font-size:14px;color:var(--muted);margin:18px 0 12px}a{color:var(--accent)}
#msg{margin-top:12px;font-weight:600}.ok{color:#1a9b4b}.err{color:#d0213f}
footer{text-align:center;font-size:13px;color:var(--muted)}
</style></head><body><main>${body}
<footer><a href="${esc(terms)}">Terms of Service</a> · <a href="${esc(privacy)}">Privacy Policy</a></footer>
</main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
