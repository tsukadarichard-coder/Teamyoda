/* Mover aula na Agenda (10/12/2026, pedido do Richard: "Tem aulas que eu preciso, por exemplo, hoje que eu daria e eu vou mover
   para amanhã por conta de chuva... clicar e arrastar dentro da agenda, sem ter que abrir menu... para o professor também ter essa
   facilidade"; escolhas dele: arrastar no computador e segurar no celular, mais o botão "Mover"; o professor move só as aulas dele,
   a gestão move todas; "Choveu hoje" em lote; "Avisar no WhatsApp").

   Regras puras (sem tela): o que pode ser movido, para onde, e como fica a aula movida. Mover leva SÓ ESTA aula: o horário fixo
   (a série) não muda — isso continua no Editar. A aula movida guarda de onde veio (remarcadaDe: a primeira posição, mesmo que
   mude de novo) e o motivo; não vira falta nem gera reposição. Os conflitos (quadra, professor, aluno) são conferidos pelo app,
   que passa a função `checar`. */
(function (raiz) {
  const MOTIVOS = [
    { v: "chuva", r: "Chuva", icone: "🌧️" },
    { v: "professor", r: "Professor" },
    { v: "aluno", r: "Aluno pediu" },
    { v: "outro", r: "Outro" },
  ];
  const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

  const minutos = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  const hora = (min) => { const v = Math.max(0, Math.min(24 * 60 - 1, Math.round(min))); return String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"); };
  const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const diaSemana = (iso) => new Date(iso + "T12:00:00Z").getUTCDay();
  const dataCurta = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? DIAS_CURTOS[diaSemana(iso)] + " " + m[3] + "/" + m[2] : ""; };
  const dataLonga = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? DIAS_LONGOS[diaSemana(iso)] + " (" + m[3] + "/" + m[2] + ")" : ""; };
  /* motivo guardado: o código (chuva, professor, aluno) ou o texto livre do "Outro" */
  const motivoParaGuardar = (v, texto) => (v === "outro" ? String(texto || "").trim().slice(0, 80) : MOTIVOS.some((m) => m.v === v) ? v : "");
  const rotuloMotivo = (v) => { const m = MOTIVOS.find((x) => x.v === v); return m ? m.r : String(v || "").trim(); };

  /* Pode mover esta aula? Só aula/reposição ainda "agendada", sem presença marcada, que não esteja presa a outra aula (reposição
     junto / a mais). Professor: só as dele (titular ou substituto). Gestão, ou o app sem login: todas. */
  function podeMover(oc, quem) {
    const q = quem || {};
    if (!oc) return { ok: false, motivo: "Aula não encontrada." };
    if (oc.tipo === "locacao" || oc.tipo === "bloqueio") return { ok: false, motivo: "Locação e bloqueio não são movidos por aqui." };
    if (oc.status && oc.status !== "agendada") return { ok: false, motivo: oc.status === "cancelada" ? "Aula cancelada." : "Esta aula já foi fechada." };
    if (oc.presencas && Object.keys(oc.presencas).length) return { ok: false, motivo: "Esta aula já tem presença marcada." };
    if (oc.juntoDe || oc.extensao) return { ok: false, motivo: "Esta reposição faz parte de outra aula: mova a aula principal." };
    if (!q.gestao && !q.semLogin) {
      const dele = !!q.uid && [oc.professorUid, oc.substitutoUid].filter(Boolean).includes(q.uid);
      if (!dele) return { ok: false, motivo: "Só o professor da aula ou a gestão movem esta aula." };
    }
    return { ok: true, motivo: "" };
  }

  /* Destino com a mesma duração. quadraId ausente = a mesma quadra; "" = sem quadra (escolher depois). */
  function destino(oc, alvo) {
    const dur = Math.max(30, minutos(oc.horaFim) - minutos(oc.horaInicio));
    const ini = alvo.horaInicio || oc.horaInicio;
    return {
      data: alvo.data || oc.data,
      horaInicio: ini,
      horaFim: hora(Math.min(minutos(ini) + dur, 24 * 60 - 1)),
      quadraId: alvo.quadraId === undefined ? (oc.quadraId || "") : (alvo.quadraId || ""),
    };
  }
  const mesmoLugar = (oc, novo) => oc.data === novo.data && oc.horaInicio === novo.horaInicio && (oc.quadraId || "") === (novo.quadraId || "");
  const noPassado = (novo, hojeISO, agoraHHMM) => novo.data < hojeISO || (novo.data === hojeISO && !!agoraHHMM && novo.horaInicio < agoraHHMM);

  /* Avalia um destino: { ok, mesmo, passado, conflitos, soQuadra, texto }. checar(candidata) devolve [{ tipo, texto }]. */
  function avaliar(oc, novo, { hojeISO, agoraHHMM, checar }) {
    if (mesmoLugar(oc, novo)) return { ok: true, mesmo: true, conflitos: [], texto: "" };
    if (noPassado(novo, hojeISO, agoraHHMM)) return { ok: false, passado: true, conflitos: [], texto: "Esse horário já passou." };
    if (minutos(novo.horaFim) <= minutos(novo.horaInicio)) return { ok: false, conflitos: [], texto: "A aula passaria da meia-noite." };
    const conflitos = checar ? checar({ ...oc, ...novo }) || [] : [];
    const soQuadra = conflitos.length > 0 && conflitos.every((c) => c.tipo === "quadra" || c.tipo === "reserva");
    return { ok: !conflitos.length, conflitos, soQuadra, texto: conflitos.length ? conflitos[0].texto : "" };
  }

  /* Aplica os movimentos [{ id, data, horaInicio, horaFim, quadraId }] na lista. Devolve { ocorrencias, antes, excluidas }:
     antes = as aulas como estavam (para o Desfazer); excluidas = posições originais de aula fixa (origem "data|hora"), para a
     série não gerar de novo a aula no lugar antigo. */
  function aplicar(ocorrencias, movimentos, opcoes) {
    const o = opcoes || {}, agora = o.agoraISO || new Date().toISOString();
    const porId = new Map((movimentos || []).map((m) => [m.id, m]));
    const antes = [], excluidas = [];
    const lista = (ocorrencias || []).map((oc) => {
      const m = oc && porId.get(oc.id);
      if (!m) return oc;
      antes.push(oc);
      const origem = oc.remarcadaDe || { data: oc.data, horaInicio: oc.horaInicio, horaFim: oc.horaFim, quadraId: oc.quadraId || "" };
      const fixa = !!oc.recorrenciaChave && (oc.origemTipo === "individual" || oc.origemTipo === "turma");
      if (fixa && !oc.remarcadaDe) excluidas.push({ origemTipo: oc.origemTipo, origemId: oc.origemId, chave: oc.data + "|" + oc.horaInicio });
      const nova = { ...oc, data: m.data, horaInicio: m.horaInicio, horaFim: m.horaFim, quadraId: m.quadraId || "", atualizadoEm: agora };
      const voltou = origem.data === m.data && origem.horaInicio === m.horaInicio;
      if (voltou) { delete nova.remarcadaDe; delete nova.motivoRemarcacao; delete nova.remarcadaEm; delete nova.remarcadaPor; return nova; }
      nova.remarcadaDe = origem;
      nova.motivoRemarcacao = o.motivo || "";
      nova.remarcadaEm = agora;
      if (o.por) nova.remarcadaPor = String(o.por).slice(0, 80);
      return nova;
    });
    return { ocorrencias: lista, antes, excluidas };
  }

  /* Desfazer: volta as aulas como estavam (com atualizadoEm novo, para a junção entre aparelhos ficar com esta versão). */
  function desfazer(ocorrencias, antes, agoraISO) {
    const agora = agoraISO || new Date().toISOString();
    const porId = new Map((antes || []).map((a) => [a.id, a]));
    return (ocorrencias || []).map((oc) => (oc && porId.has(oc.id) ? { ...porId.get(oc.id), atualizadoEm: agora } : oc));
  }

  /* "Choveu hoje": as aulas do dia que dá para mover, separadas pela quadra (coberta segue normal; sem quadra entra como
     descoberta). Só as que ainda não terminaram. */
  function aulasDaChuva(ocorrencias, quadras, { data, agoraHHMM, quem }) {
    const coberta = new Set((quadras || []).filter((q) => q && q.cobertura === "coberta").map((q) => q.id));
    const descobertas = [], cobertas = [];
    (ocorrencias || []).forEach((oc) => {
      if (!oc || oc.data !== data) return;
      if (agoraHHMM && oc.horaFim && oc.horaFim <= agoraHHMM) return;
      if (!podeMover(oc, quem).ok) return;
      (oc.quadraId && coberta.has(oc.quadraId) ? cobertas : descobertas).push(oc);
    });
    const ord = (a, b) => (a.horaInicio || "").localeCompare(b.horaInicio || "");
    return { descobertas: descobertas.sort(ord), cobertas: cobertas.sort(ord) };
  }

  /* Plano do lote: cada aula para a data nova, mesmo horário e quadra. Confere uma de cada vez, já contando as que entram antes
     (duas aulas do lote não caem uma em cima da outra). Devolve { mover: [{ oc, novo }], naoCabem: [{ oc, novo, texto }] }. */
  function planoLote(ocorrencias, aulas, { dataDestino, hojeISO, agoraHHMM, checar }) {
    let lista = (ocorrencias || []).slice();
    const mover = [], naoCabem = [];
    (aulas || []).forEach((oc) => {
      const novo = destino(oc, { data: dataDestino, horaInicio: oc.horaInicio });
      const av = avaliar(oc, novo, { hojeISO, agoraHHMM, checar: checar ? (c) => checar(c, lista) : null });
      if (!av.ok || av.mesmo) { naoCabem.push({ oc, novo, texto: av.mesmo ? "Já está nesse dia e horário." : av.texto }); return; }
      mover.push({ oc, novo });
      lista = lista.map((x) => (x.id === oc.id ? { ...x, ...novo } : x));
    });
    return { mover, naoCabem };
  }

  /* Mensagem pronta para o WhatsApp (o app não envia nada: quem toca envia). */
  function textoAviso({ nome, de, para, motivo }) {
    const primeiro = String(nome || "").trim().split(/\s+/)[0] || "";
    const porque = motivo === "chuva" ? "Por causa da chuva, a" : "A";
    const hDe = de.horaInicio ? " às " + de.horaInicio : "", hPara = para.horaInicio ? " às " + para.horaInicio : "";
    return "Olá" + (primeiro ? ", " + primeiro : "") + "! " + porque + " aula de " + dataLonga(de.data) + hDe + " passou para " + dataLonga(para.data) + hPara +
      ". Qualquer dúvida, é só responder por aqui.";
  }

  const api = { MOTIVOS, minutos, hora, somaDias, dataCurta, dataLonga, rotuloMotivo, motivoParaGuardar, podeMover, destino, mesmoLugar, noPassado, avaliar, aplicar, desfazer,
    aulasDaChuva, planoLote, textoAviso };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.QLMoverAula = api;
})(typeof window !== "undefined" ? window : this);
