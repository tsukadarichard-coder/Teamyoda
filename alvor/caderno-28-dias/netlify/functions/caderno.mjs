// Caderno 28 dias: guarda o caderno de cada conta (login do Firebase do Team Yoda, projeto metodologia-mty).
// GET  → { estado: { json, salvoEm } | null }
// PUT  { json, salvoEm, forcar? } → grava se for mais novo que o guardado (ou forcar); senão 409 com o guardado.
// DELETE → apaga o caderno da conta.
// O token é conferido aqui (assinatura RS256 com as chaves públicas do Google, aud/iss do projeto, validade).
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const PROJETO = "metodologia-mty";
const CERTS = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const MAX = 400_000;
let cache = { chaves: null, ate: 0 };

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const b64 = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

async function chaves() {
  if (cache.chaves && Date.now() < cache.ate) return cache.chaves;
  const r = await fetch(CERTS);
  if (!r.ok) throw new Error("certs");
  const m = /max-age=(\d+)/.exec(r.headers.get("cache-control") || "");
  cache = { chaves: await r.json(), ate: Date.now() + (m ? +m[1] : 3600) * 1000 };
  return cache.chaves;
}

export async function conferirToken(token, agora = Date.now() / 1000, obterChaves = chaves) {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) return null;
  let cab, dados;
  try { cab = JSON.parse(b64(partes[0]).toString("utf8")); dados = JSON.parse(b64(partes[1]).toString("utf8")); } catch { return null; }
  if (cab.alg !== "RS256" || !cab.kid) return null;
  const pem = (await obterChaves())[cab.kid];
  if (!pem) return null;
  const ok = crypto.createVerify("RSA-SHA256").update(partes[0] + "." + partes[1]).verify(pem, b64(partes[2]));
  if (!ok) return null;
  if (dados.aud !== PROJETO || dados.iss !== "https://securetoken.google.com/" + PROJETO) return null;
  if (!dados.sub || typeof dados.sub !== "string" || dados.sub.length > 128) return null;
  if (!(dados.exp > agora - 30) || !(dados.iat < agora + 300)) return null;
  return { uid: dados.sub, email: dados.email || "" };
}

export default async (req) => {
  const auth = req.headers.get("authorization") || "";
  let quem = null;
  try { quem = await conferirToken(auth.replace(/^Bearer\s+/i, "")); } catch { return json(503, { erro: "sem_chaves" }); }
  if (!quem) return json(401, { erro: "login" });

  const loja = getStore({ name: "caderno28", consistency: "strong" });
  const chave = "conta/" + quem.uid;

  if (req.method === "GET") {
    const e = await loja.get(chave, { type: "json" });
    return json(200, { estado: e || null });
  }
  if (req.method === "DELETE") {
    await loja.delete(chave);
    return json(200, { ok: true });
  }
  if (req.method === "PUT" || req.method === "POST") {
    const texto = await req.text();
    if (texto.length > MAX + 1000) return json(413, { erro: "grande" });
    let corpo;
    try { corpo = JSON.parse(texto); } catch { return json(400, { erro: "json" }); }
    const salvoEm = Number(corpo.salvoEm);
    if (typeof corpo.json !== "string" || corpo.json.length > MAX || !Number.isFinite(salvoEm)) return json(400, { erro: "formato" });
    try { const v = JSON.parse(corpo.json); if (!v || typeof v !== "object") throw 0; } catch { return json(400, { erro: "formato" }); }
    const atual = await loja.get(chave, { type: "json" });
    if (atual && !corpo.forcar && (atual.salvoEm || 0) > salvoEm) return json(409, { estado: atual });
    const novo = { json: corpo.json, salvoEm, em: Date.now() };
    await loja.setJSON(chave, novo);
    return json(200, { ok: true, salvoEm });
  }
  return json(405, { erro: "metodo" });
};

export const config = { path: "/api/caderno" };
