/* Consultoria: avisos agendados (de hora em hora) — encontro na véspera e 1 hora antes; lembrete do check-in no domingo às 18h;
   ao vivo da comunidade 1 hora antes. */
const { admin, app } = require("./_firebase-admin");
const AC = require("./_consultoria-acomp");
const CM = require("./_consultoria-comunidade");
const P = require("./_push");

exports.handler = async function () {
  try {
    app();
    const ctx = { db: () => admin.firestore(), agora: () => new Date().toISOString(),
      avisarCliente: (uid, titulo, corpo, url) => P.avisar(admin, { app: "consultoria", uid }, { titulo, corpo, url: url || "/richard/", tag: "consultoria-agenda" }),
      avisarRichard: (titulo, corpo, url) => P.avisar(admin, { app: "consultoria", papel: "richard" }, { titulo, corpo, url: url || "/richard/", tag: "consultoria-agenda" }),
      avisarClientes: (titulo, corpo, url) => P.avisar(admin, { app: "consultoria", papel: "cliente" }, { titulo, corpo, url: url || "/richard/#/comunidade", tag: "consultoria-mural" }) };
    const r = await AC.avisosAgendados(ctx);
    r.aoVivo = await CM.avisosAoVivo(ctx); // ao vivo da comunidade: aviso 1 hora antes
    console.log("consultoria-avisos:", JSON.stringify(r));
    return { statusCode: 200, body: JSON.stringify(r) };
  } catch (e) { console.error("consultoria-avisos:", e); return { statusCode: 500, body: JSON.stringify({ erro: String(e && e.message) }) }; }
};
