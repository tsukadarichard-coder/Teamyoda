/* Relatório de aulas › Turmas, o resumo de cada aluno e o período "Desde o marco" (18/12/2026), na tela real em React/Babel locais
   (defina CDN_DIR). No painel (verTudo) a conta de professor vê a academia toda. Rode: node tests/smoke-relatorio-turmas.js
   Com CAP_DIR=<pasta> tira fotos. */
const fs=require("fs"),path=require("path"),http=require("http");const {chromium}=require("/opt/node22/lib/node_modules/playwright");
const assert=require("assert");
const CDN=process.env.CDN_DIR||"/tmp/claude-0/-home-user-Teamyoda/f36f7b1a-5380-5cd8-93be-4b9b8aa1980b/scratchpad/cdn";
if(!fs.existsSync(CDN)){console.log("smoke-relatorio-turmas: pulado (sem React/Babel locais; defina CDN_DIR)");process.exit(0);}
const raiz=path.join(__dirname,"..","..","mty");
const html=fs.readFileSync(path.join(raiz,"index.html"),"utf8");
const ms=[...html.matchAll(/<script type="text\/babel"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join("\n");
const corte=ms.indexOf('ReactDOM.createRoot(document.getElementById("root")).render(<App />);');
const corpo=ms.slice(0,corte)+`
async function listaProfessores(){return [{uid:"p1",nome:"Paula"},{uid:"p2",nome:"Rui"}];}
const DIA=86400000, iso=(ms)=>new Date(ms).toISOString().slice(0,10), agora=Date.now();
const HOJE=iso(agora), D=(n)=>iso(agora-n*DIA);
QLAulasMes.definirMarco(D(20));
function Host(){
 const b=novoAluno();
 const al=(id,nome,extra)=>({...b,id,nome,cadastroConcluido:true,...extra});
 const [alunos,setAlunos]=useState([al("a1","Ana Souza"),al("a2","Bia Lima"),al("a3","Caio Reis")]);
 const [turmas,setTurmas]=useState([{id:"t1",nome:"Turma Terça",membros:["a1","a2"],professorUid:"p1",professorNome:"Paula",horarios:[]},
   {id:"t2",nome:"Caio e Ana",dupla:true,membros:["a3","a1"],professorUid:"p2",professorNome:"Rui",horarios:[]}]);
 const oc=(o)=>novaOcorrencia({origemTipo:"turma",origemId:"t1",horaInicio:"17:00",horaFim:"18:00",professorUid:"p1",professorNome:"Paula",...o});
 const [ocorrencias,setOcorrencias]=useState([
  oc({id:"o1",data:D(14),status:"realizada",presencas:{a1:"presente",a2:"falta"}}),
  oc({id:"o2",data:D(7),status:"realizada",presencas:{a1:"falta",a2:"presente"}}),
  oc({id:"o3",data:D(12),origemTipo:"individual",origemId:"a2",tipo:"reposicao",status:"realizada",presencas:{a2:"presente"},repoeAulaId:"o1"}),
  oc({id:"o4",data:D(5),origemId:"t2",professorUid:"p2",professorNome:"Rui",status:"realizada",presencas:{a3:"falta",a1:"presente"}}),
 ]);
 return <div style={{padding:12,maxWidth:560}}>
  <TelaFechamentoMes ocorrencias={ocorrencias} setOcorrencias={setOcorrencias} alunos={alunos} setAlunos={setAlunos} turmas={turmas} setTurmas={setTurmas} quadras={[]} reservas={[]} bloqueiosAula={[]} regrasReposicao={regrasReposicaoPadrao()} papelAtual="professor" uidAtual="p9" identidade={{nome:"Team Yoda"}} verTudo irParaAluno={(id)=>{window.__aberto=id;}} irParaReposicoes={()=>{window.__repo=1;}} />
 </div>;}
ReactDOM.createRoot(document.getElementById("root")).render(<Host />);`;
const pagina=`<!doctype html><meta charset=utf-8><div id=root></div><script src=/r.js></script><script src=/d.js></script><script src=/p.js></script><script src=/c.js></script><script src=/b.js></script>
<script>window.MTY={evento(){},id:()=>"x",map(){},tokenSeguro(){return ""}};</script>
<script src=/scout/graficos.js></script><script src=/scout/ao-vivo.js></script><script src=/scout/relatorio-jogos.js></script><script src=/scout/movimento-motor.js></script><script src=/scout/evidencias.js></script><script src=/scout/movimento.js></script><script src=/scout/video-segmentador.js></script><script src=/scout/video-jogo.js></script>
<script src=/plano-equipe.js></script><script src=/equipe-rendimento.js></script><script src=/aulas-mes.js></script>
<script type="text/babel">${corpo}</script>`;
const m={"/r.js":CDN+"/react-18.3.1/package/umd/react.development.js","/d.js":CDN+"/react-dom-18.3.1/package/umd/react-dom.development.js","/p.js":CDN+"/prop-types-15.8.1/package/prop-types.min.js","/c.js":CDN+"/recharts-2.15.4/package/umd/Recharts.js","/b.js":CDN+"/babel-standalone-7.29.9/package/babel.min.js"};
const srv=http.createServer((q,r)=>{const u=q.url.split("?")[0];if(u==="/"){r.writeHead(200,{"content-type":"text/html; charset=utf-8"});return r.end(pagina)}if(m[u]){r.writeHead(200,{"content-type":"text/javascript"});return r.end(fs.readFileSync(m[u]))}const f=path.join(raiz,decodeURIComponent(u));if(f.startsWith(raiz)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{"content-type":"text/javascript"});return r.end(fs.readFileSync(f))}r.writeHead(404);r.end()}).listen(0);
const CAP=process.env.CAP_DIR;
(async()=>{const b=await chromium.launch({args:["--no-sandbox"]}),p=await b.newPage({viewport:{width:390,height:900}});
const erros=[];p.on("pageerror",e=>erros.push(e.message));p.on("console",x=>{if(x.type()==="error"&&!/Failed to load|BABEL|key/.test(x.text()))erros.push("c:"+x.text().slice(0,200))});
try{
await p.goto("http://localhost:"+srv.address().port+"/");
await p.waitForSelector("[data-fechamento-mes]",{timeout:120000});
await p.click('[data-periodo="desde"]');
let rot=await p.textContent("[data-rotulo-periodo]");
assert(/até hoje/.test(rot),"período desde o marco: "+rot);
assert.strictEqual(await p.locator('[aria-label="Período anterior"]').count(),0,"sem setas no período desde o marco");
await p.click('[data-vista="turmas"]');
await p.waitForSelector("[data-linha-turma]");
assert.strictEqual(await p.locator("[data-linha-turma]").count(),2,"duas turmas (a conta de professor no painel vê a academia toda)");
const t1=p.locator('[data-linha-turma="t1"]');
let tx=await t1.innerText();
assert(/Aulas dadas\s*2/.test(tx)&&/Repostas\s*1/.test(tx)&&/A repor agora\s*1/.test(tx),"números da Turma Terça: "+tx);
if(CAP)await p.screenshot({path:CAP+"/turmas.png",fullPage:true});
await t1.locator("button").first().click();
await p.waitForSelector('[data-turma-aluno="a2"]');
assert.strictEqual(await t1.locator('[data-perdida-situacao="reposta"]').count(),1,"falta da Bia reposta");
assert.strictEqual(await t1.locator('[data-perdida-situacao="aRepor"]').count(),1,"falta da Ana a repor");
if(CAP)await p.screenshot({path:CAP+"/turma-aberta.png",fullPage:true});
await t1.locator('[data-turma-aluno="a1"] button',{hasText:"Abrir ficha"}).click();
assert.strictEqual(await p.evaluate(()=>window.__aberto),"a1","Abrir ficha leva ao aluno");
await p.fill('input[placeholder="Buscar turma ou aluno"]',"caio");
assert.strictEqual(await p.locator("[data-linha-turma]").count(),1,"busca pelo aluno acha a dupla");
await p.click('[data-vista="alunos"]');
await p.waitForSelector("[data-resumo-aluno]");
const ana=await p.locator('[data-linha-aluno="a1"]').innerText();
assert(/Feitas\s*2/.test(ana)&&/A repor\s*1/.test(ana),"resumo da Ana: "+ana);
if(CAP)await p.screenshot({path:CAP+"/alunos.png",fullPage:true});
assert.deepStrictEqual(erros,[],erros.join("\n"));
console.log("smoke-relatorio-turmas: ok");
}catch(e){console.error(e.message);process.exitCode=1}finally{await b.close();srv.close();}
})();
