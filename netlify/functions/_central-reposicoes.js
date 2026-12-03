/* Central Tsukada — agente "Reposições" (pedido do Richard em 3/12/2026, "Faça o 2 e o 3 os agentes me envie"). Regras puras, sem
   Firebase e sem IA: para cada jogador com aula a repor, sugere até 3 horários livres nos próximos 7 dias e monta a mensagem pronta
   para o WhatsApp. O Richard (ou o administrativo) escolhe, confere na Agenda e manda: nada é marcado nem enviado sozinho.
   · Agenda da semana: as ocorrências que não foram canceladas + os horários fixos (jogador e turma) que a Agenda ainda não abriu
     (o mesmo cuidado da página do aluno: aula remarcada não volta no horário original, pela recorrenciaChave).
   · Professor da reposição: quem deu (ou daria) a aula que faltou; sem isso, o professor do jogador ou da turma.
   · Horário livre: 1 hora, de segunda a sábado, entre 6h e 22h, sem aula do professor, sem aula do jogador e com quadra livre
     (quando a academia tem quadras cadastradas).
   · Os melhores primeiro: colado numa aula do próprio jogador (ele já vem naquele dia), depois colado numa aula do professor
     (ele já está na academia), e o dia mais perto; no máximo um horário por dia. */
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const min = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const somaDias = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dow = (d) => new Date(d + "T12:00:00Z").getUTCDay();
const dataCurta = (d) => d.split("-").reverse().slice(0, 2).join("/");
const horaTxt = (h) => { const [a, b] = h.split(":"); return Number(a) + "h" + (b === "00" ? "" : b); };
const primeiro = (n) => String(n || "").trim().split(/\s+/)[0] || "";
const DURACAO = 60, ABRE = 6 * 60, FECHA = 22 * 60;

function chavesProf(uid, nome) { const k = []; if (uid) k.push("u:" + uid); if (nome) k.push("n:" + String(nome).trim().toLowerCase()); return k; }
function membros(o, turmas) {
  if (o.origemTipo === "individual") return o.origemId ? [o.origemId] : [];
  if (o.origemTipo === "turma") { const t = (turmas || []).find((x) => x.id === o.origemId); return t ? t.membros || [] : []; }
  return [];
}
function duracaoDe(x) { const n = Number(x); return n >= 20 && n <= 240 ? n : DURACAO; }

/* os blocos ocupados dos dias [de, ate]: Agenda + horários fixos ainda não abertos */
function blocosDaSemana({ ocorrencias, alunos, turmas, de, ate }) {
  const out = [], ocupado = new Set(), ch = (org, d, h) => org + "|" + d + "|" + h;
  (ocorrencias || []).forEach((o) => {
    if (!o || o.data < de || o.data > ate || o.status === "cancelada") return;
    const ini = min(o.horaInicio), fim = min(o.horaFim) || (ini != null ? ini + DURACAO : null);
    if (ini == null) return;
    const org = o.origemTipo === "turma" ? "t:" + o.origemId : o.origemTipo === "individual" ? "a:" + o.origemId : "o:" + o.id;
    ocupado.add(ch(org, o.data, o.horaInicio));
    const rc = String(o.recorrenciaChave || "").split(":"); if (rc.length >= 4) ocupado.add(ch(org, o.data, rc.slice(3).join(":")));
    out.push({ data: o.data, ini, fim, quadraId: o.quadraId || "", alunos: membros(o, turmas),
      profs: [].concat(chavesProf(o.professorUid, o.professorNome), chavesProf(o.professorAuxiliarUid, o.professorAuxiliarNome), chavesProf(o.substitutoUid, o.substitutoNome)) });
  });
  const fixos = [];
  (alunos || []).forEach((a) => (a.horarios || []).forEach((h) => fixos.push({ org: "a:" + a.id, h, alunos: [a.id], profs: chavesProf(a.professorUid, a.professorNome), dur: duracaoDe(a.duracaoPadrao) })));
  (turmas || []).forEach((t) => (t.horarios || []).forEach((h) => fixos.push({ org: "t:" + t.id, h, alunos: t.membros || [], profs: chavesProf(t.professorUid, t.professorNome).concat(chavesProf(t.professorAuxiliarUid, t.professorAuxiliarNome)), dur: duracaoDe(t.duracaoPadrao) })));
  for (let d = de; d <= ate; d = somaDias(d, 1)) {
    const w = dow(d);
    fixos.forEach((f) => {
      if (!f.h || Number(f.h.dia) !== w || !f.h.hora || ocupado.has(ch(f.org, d, f.h.hora))) return;
      const ini = min(f.h.hora); if (ini == null) return;
      ocupado.add(ch(f.org, d, f.h.hora));
      out.push({ data: d, ini, fim: ini + f.dur, quadraId: f.h.quadraId || "", alunos: f.alunos, profs: f.profs });
    });
  }
  return out;
}

/* o professor da reposição: quem deu a aula que faltou; sem isso, o do jogador ou da turma */
function professorDa(p, aluno, turmas) {
  const au = p.aula || {}, deu = au.deu && au.deu.uid ? au.deu : au.titular && (au.titular.uid || au.titular.nome) ? au.titular : null;
  if (deu && (deu.uid || (deu.nome && deu.nome !== "Professor não definido"))) return { uid: deu.uid || "", nome: deu.nome || "" };
  if (au.origemTipo === "turma") { const t = (turmas || []).find((x) => x.id === au.origemId); if (t && (t.professorUid || t.professorNome)) return { uid: t.professorUid || "", nome: t.professorNome || "" }; }
  return { uid: (aluno && aluno.professorUid) || "", nome: (aluno && aluno.professorNome) || "" };
}

function horariosLivres({ blocos, quadras, alunoId, prof, de, ate }) {
  const kp = chavesProf(prof.uid, prof.nome), temProf = kp.length > 0, qs = (quadras || []).filter((q) => q && q.id && q.ativa !== false);
  const cands = [];
  for (let d = de; d <= ate; d = somaDias(d, 1)) {
    if (dow(d) === 0) continue;
    const doDia = blocos.filter((b) => b.data === d);
    const meus = doDia.filter((b) => b.alunos.includes(alunoId)), doProf = temProf ? doDia.filter((b) => b.profs.some((k) => kp.includes(k))) : [];
    const inicios = new Map(); // início → motivo (o melhor fica)
    const por = (ini, peso, motivo) => { if (ini < ABRE || ini + DURACAO > FECHA) return; const j = inicios.get(ini); if (!j || j.peso < peso) inicios.set(ini, { peso, motivo }); };
    meus.forEach((b) => { por(b.fim, 3, "logo depois da aula dele(a)"); por(b.ini - DURACAO, 3, "logo antes da aula dele(a)"); });
    doProf.forEach((b) => { por(b.fim, 2, "na sequência das aulas do professor"); por(b.ini - DURACAO, 2, "na sequência das aulas do professor"); });
    inicios.forEach((v, ini) => {
      const fim = ini + DURACAO, bate = (b) => b.ini < fim && b.fim > ini;
      if (meus.some(bate) || doProf.some(bate)) return;
      let quadra = "";
      if (qs.length) {
        const usadas = new Set(doDia.filter(bate).map((b) => b.quadraId).filter(Boolean)), livre = qs.find((q) => !usadas.has(q.id));
        if (!livre) return;
        quadra = livre.nome || "";
      }
      const distancia = (Date.parse(d) - Date.parse(de)) / 864e5;
      cands.push({ data: d, hora: hhmm(ini), horaFim: hhmm(fim), quadra, motivo: v.motivo, nota: v.peso * 10 - distancia });
    });
  }
  /* um por dia, os melhores primeiro; depois em ordem de data */
  const porDia = new Map();
  cands.sort((a, b) => b.nota - a.nota || a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora)).forEach((c) => { if (!porDia.has(c.data)) porDia.set(c.data, c); });
  return [...porDia.values()].sort((a, b) => b.nota - a.nota).slice(0, 3).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))
    .map(({ nota, ...c }) => ({ ...c, dia: DIAS[dow(c.data)] }));
}

function mensagemPara(item) {
  const nome = primeiro(item.nome), aulas = item.aRepor === 1 ? "1 aula" : String(item.aRepor).replace(".", ",") + " aulas";
  const quando = item.desde ? " (" + (item.aRepor === 1 ? "a aula de " : "desde ") + dataCurta(item.desde) + ")" : "";
  if (!item.opcoes.length) return "Olá! Aqui é do Team Yoda. " + nome + " tem " + aulas + " para repor" + quando + ". Quais dias e horários ficam bons para vocês nesta semana?";
  return "Olá! Aqui é do Team Yoda. " + nome + " tem " + aulas + " para repor" + quando + ". Temos estes horários" + (item.professor ? " com " + primeiro(item.professor) : "") + ":\n"
    + item.opcoes.map((o) => "- " + o.dia + " " + dataCurta(o.data) + ", " + horaTxt(o.hora)).join("\n") + "\nQual fica melhor?";
}

/* pendentes: QLAulasMes.todasPendentes (já sem as cobertas e dispensadas). Devolve um item por jogador (as mais antigas primeiro). */
function sugerir({ pendentes, ocorrencias, alunos, turmas, quadras, hoje, dias, max }) {
  const de = somaDias(hoje, 1), ate = somaDias(hoje, dias || 7);
  const blocos = blocosDaSemana({ ocorrencias, alunos, turmas, de, ate });
  const porAluno = new Map(), turmasCanceladas = [];
  (pendentes || []).forEach((p) => {
    if (p.entTipo === "turma") { turmasCanceladas.push({ turma: p.entNome, data: p.data }); return; }
    const g = porAluno.get(p.entId) || { alunoId: p.entId, nome: p.entNome, itens: [] };
    g.itens.push(p); porAluno.set(p.entId, g);
  });
  const lista = [...porAluno.values()].map((g) => {
    g.itens.sort((a, b) => (a.data + (a.hora || "")).localeCompare(b.data + (b.hora || "")));
    const aluno = (alunos || []).find((a) => a.id === g.alunoId) || {};
    const prof = professorDa(g.itens[0], aluno, turmas);
    const aRepor = Math.round(g.itens.reduce((t, p) => t + (p.reposto ? 1 - p.reposto : p.aulasVale || 1), 0) * 100) / 100;
    const item = { alunoId: g.alunoId, nome: g.nome, aRepor, desde: g.itens[0].data, professor: prof.nome || "", contato: String(aluno.telefoneResponsavel || aluno.telefone || "").trim(),
      faltas: g.itens.slice(0, 4).map((p) => dataCurta(p.data) + (p.inicial ? " (de antes do marco)" : p.hora ? " " + p.hora : "")),
      opcoes: horariosLivres({ blocos, quadras, alunoId: g.alunoId, prof, de, ate }) };
    item.mensagem = mensagemPara(item);
    return item;
  }).sort((a, b) => a.desde.localeCompare(b.desde) || a.nome.localeCompare(b.nome));
  return { de, ate, total: lista.length, jogadores: lista.slice(0, max || 15), turmasCanceladas: turmasCanceladas.slice(0, 10), comQuadras: (quadras || []).length > 0 };
}

/* o rascunho, como texto (o agente não usa IA: os horários vêm da Agenda e a mensagem é montada aqui) */
function texto(s) {
  if (!s || (!s.total && !s.turmasCanceladas.length)) return "Nenhuma reposição pendente.";
  const blocos = s.jogadores.map((j) => j.nome + " · " + (j.aRepor === 1 ? "1 aula" : String(j.aRepor).replace(".", ",") + " aulas") + " para repor" + (j.professor ? " · " + j.professor : "")
    + "\nFaltas: " + j.faltas.join(", ")
    + (j.opcoes.length ? "\nHorários livres:\n" + j.opcoes.map((o) => "- " + o.dia + " " + dataCurta(o.data) + ", " + o.hora + "–" + o.horaFim + (o.quadra ? " · " + o.quadra : "") + " (" + o.motivo + ")").join("\n")
      : "\nSem horário livre colado nas aulas dele(a) ou do professor nesta semana: a mensagem pergunta o melhor dia.")
    + (j.contato ? "\nContato: " + j.contato : "")
    + "\nMensagem:\n" + j.mensagem);
  const cab = s.total + (s.total === 1 ? " jogador com aula para repor" : " jogadores com aula para repor") + " (horários de " + dataCurta(s.de) + " a " + dataCurta(s.ate) + ")"
    + (s.total > s.jogadores.length ? "; aqui estão os " + s.jogadores.length + " mais antigos" : "") + ".";
  const pe = [];
  if (s.turmasCanceladas.length) pe.push("Aulas de turma canceladas para remarcar: " + s.turmasCanceladas.map((t) => t.turma + " (" + dataCurta(t.data) + ")").join(", ") + ".");
  pe.push("Confira o horário na Agenda antes de mandar" + (s.comQuadras ? "" : " (sem quadras cadastradas, a quadra não foi conferida)") + ". Nada foi marcado nem enviado.");
  return [cab].concat(blocos).concat(pe).join("\n\n");
}

module.exports = { blocosDaSemana, horariosLivres, professorDa, sugerir, texto, mensagemPara };
