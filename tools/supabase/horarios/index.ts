// ════════════════════════════════════════════════════════════════════════
// Horarios de consultorios — función de Supabase (proyecto "Ceot"), propia
// del módulo js/horarios-consultorios.js. Tabla: schema.sql.
//
//   · Panel: token de la sesión de ADMIN, validado contra el Script de
//     Liquidación (action=whoami).
//   · Secretarias: clave del link (horarios/#k=…), sin usuario. Solo sirve
//     para leer y guardar horarios; crear o anular el link es de admin.
//
// Hace su propia autenticación: se publica con verify_jwt = false.
// ════════════════════════════════════════════════════════════════════════
const LIQ = "https://script.google.com/macros/s/AKfycbyTQSTf6gQEXFZYgrI2MPnS8RcxKOy7M-C-UD4PZsNtqtse8iK_Jy46oK-yFAAJ8kt3yw/exec";
const TABLA = Deno.env.get("SUPABASE_URL") + "/rest/v1/horarios_consultorios?id=eq.1";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const CORS = { "Access-Control-Allow-Origin": "https://febo983.github.io", "Vary": "Origin" };

function salida(o) {
  return new Response(JSON.stringify(o), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type" } });
  if (req.method !== "POST") return salida({ ok: true, servicio: "horarios" });
  let p;
  try {
    const t = await req.text();
    if (t.length > 100000) return salida({ error: "datos" });
    p = JSON.parse(t);
  } catch { return salida({ error: "pedido" }); }
  if (!p || typeof p !== "object") return salida({ error: "pedido" });
  try { return salida(await atender(p)); }
  catch (e) { console.error(String(e)); return salida({ error: "servidor" }); }
});

// ── Tabla ───────────────────────────────────────────────────────────────
async function db(filtro, cambios) {
  const r = await fetch(TABLA + filtro, {
    method: cambios ? "PATCH" : "GET",
    headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", Prefer: "return=representation" },
    body: cambios ? JSON.stringify(cambios) : undefined,
  });
  if (!r.ok) throw new Error("tabla " + r.status);
  return (await r.json())[0] || null;
}
function estado(f) {
  return f.datos ? { ok: true, rev: f.rev, act: f.act, por: f.por, datos: validar(f.datos) } : { ok: true, rev: 0, datos: null };
}
function claveOk(f, k) { return typeof k === "string" && /^[0-9a-f]{64}$/.test(k) && f.link === k; }

async function atender(p) {
  const conLink = p.k !== undefined;
  const admin = !conLink && await esAdmin(p.token);
  if (!conLink && !admin) return { error: "unauthorized" };
  const f = await db("");
  if (!admin && !claveOk(f, p.k)) return { error: "link" };

  if (p.accion === "leer") return estado(f);
  if (p.accion === "guardar") {
    const datos = validar(p.datos);
    if (!datos) return { error: "datos" };
    const act = estado(f);
    if (act.datos && JSON.stringify(act.datos) === JSON.stringify(datos)) return act;
    if (Number(p.rev) === act.rev) {
      // Solo escribe si nadie guardó (ni anuló el link) desde la lectura.
      const n = await db("&rev=eq." + act.rev + (admin ? "" : "&link=eq." + p.k),
        { rev: act.rev + 1, act: new Date().toISOString(), por: admin ? "Administración" : "Secretaría", datos });
      if (n) return estado(n);
    }
    const ult = await db("");
    if (!admin && !claveOk(ult, p.k)) return { error: "link" };
    return { ...estado(ult), error: "conflicto" };
  }
  if (!admin) return { error: "unauthorized" };
  if (p.accion === "link") return { ok: true, k: f.link || "" };
  if (p.accion === "link_crear") {
    if (!f.datos) return { error: "vacio" };
    const k = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
    await db("", { link: k }); // hay uno solo: el anterior deja de andar
    return { ok: true, k };
  }
  if (p.accion === "link_anular") { await db("", { link: null }); return { ok: true, k: "" }; }
  return { error: "accion" };
}

// ── Solo se guarda lo que tiene la forma de un horario ──────────────────
function hora(v) { return typeof v === "string" && /^([01]?\d|2[0-3])(:[0-5]\d)?$/.test(v); }
function min(v) { const p = v.split(":"); return +p[0] * 60 + (+p[1] || 0); }
function validar(d) {
  if (!d || !Array.isArray(d.turnos) || d.turnos.length > 400 || !d.cfg) return null;
  const turnos = [], cfg = {};
  for (const x of d.turnos) {
    const t = x || {}, n = typeof t.n === "string" ? t.n.trim() : "";
    if (!n || n.length > 60 || !/^[LMXJV]$/.test(t.d) || !/^[JC]$/.test(t.s)) return null;
    if (!hora(t.a) || !hora(t.b) || min(t.b) <= min(t.a)) return null;
    turnos.push({ n, d: t.d, a: t.a, b: t.b, s: t.s });
  }
  for (const s of ["J", "C"]) {
    const c = d.cfg[s] || {};
    if (!Number.isInteger(c.n) || c.n < 0 || c.n > 20 || !hora(c.a) || !hora(c.b) || min(c.b) <= min(c.a)) return null;
    cfg[s] = { n: c.n, a: c.a, b: c.b };
  }
  return { turnos, cfg };
}

// ── Sesión del panel ────────────────────────────────────────────────────
const vistos = new Map(); // token → vence (5 min)
async function esAdmin(token) {
  if (typeof token !== "string" || !token || token.length > 2000) return false;
  if ((vistos.get(token) || 0) > Date.now()) return true;
  const r = await fetch(LIQ + "?action=whoami&token=" + encodeURIComponent(token));
  if (!r.ok) return false;
  let j; try { j = await r.json(); } catch { return false; }
  const d = j && (j.data || j), role = d && (d.role || d.rol);
  if (!role || j.error || String(role) !== "admin") return false;
  if (vistos.size > 200) vistos.clear();
  vistos.set(token, Date.now() + 300000);
  return true;
}
