'use strict';
const AREAS = { todas:'Todas', saude:'Saúde', trabalho:'Trabalho', cursos:'Cursos', pessoal:'Pessoal', passeios:'Passeios' };
let eventos = [], trackers = [], visao = 'semana', areaAtual = 'todas', editando = null;
const $ = id => document.getElementById(id);
const urlSalva = () => localStorage.getItem('plannerUrl') || '';
const token = () => sessionStorage.getItem('plannerToken') || '';

async function api(corpo) {
  const r = await fetch(urlSalva(), { method:'POST', headers:{'Content-Type':'text/plain'},
    body: JSON.stringify(corpo) });
  const d = await r.json();
  if (!d.ok) throw new Error(d.erro || 'Erro no servidor.');
  return d.dados;
}
async function carregar() {
  const d = await api({ acao:'carregar', token: token() });
  eventos = d.eventos || []; trackers = d.trackers || [];
  $('login').classList.add('oculto'); $('app').classList.remove('oculto');
  montarAreas(); render();
}
async function salvarTudo() { await api({ acao:'salvar', token: token(), eventos, trackers }); }

$('entrar').onclick = async () => {
  try {
    if ($('url').value.trim()) localStorage.setItem('plannerUrl', $('url').value.trim());
    if (!urlSalva()) throw new Error('Cole a URL do Apps Script na primeira vez.');
    const d = await api({ acao:'login', usuario: $('usuario').value.trim(), senha: $('senha').value });
    sessionStorage.setItem('plannerToken', d.token);
    await carregar();
  } catch (e) { $('erro').textContent = e.message; }
};
$('sair').onclick = async () => {
  try { await api({ acao:'sair', token: token() }); } catch (e) {}
  sessionStorage.removeItem('plannerToken'); location.reload();
};
if (urlSalva()) $('url').placeholder = 'URL do Apps Script (já salva neste aparelho)';

document.querySelectorAll('#visoes button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#visoes button').forEach(x => x.classList.remove('ativo'));
  b.classList.add('ativo'); visao = b.dataset.visao; render();
});
$('areasBtn').onclick = () => $('gaveta').classList.toggle('oculto');
$('fecharGaveta').onclick = () => $('gaveta').classList.add('oculto');

function montarAreas() {
  $('areas').innerHTML = Object.entries(AREAS).map(([k,v]) =>
    `<button data-area="${k}" class="${k===areaAtual?'ativo':''}">${v}</button>`).join('');
  document.querySelectorAll('#areas button').forEach(b => b.onclick = () => {
    areaAtual = b.dataset.area; montarAreas(); render(); $('gaveta').classList.add('oculto');
  });
  $('trackers').innerHTML = trackers.map((t,i) => {
    const pct = t.meta ? Math.min(100, Math.round(100 * t.atual / t.meta)) : 0;
    return `<div class="tracker"><b>${t.titulo}</b> — ${t.atual}/${t.meta}
      <div class="barra"><i style="width:${pct}%"></i></div>
      <button onclick="mexerTracker(${i},-1)">−</button> <button onclick="mexerTracker(${i},1)">+</button></div>`;
  }).join('') || '<p>Nenhum acompanhamento.</p>';
}
window.mexerTracker = async (i, delta) => {
  trackers[i].atual = Math.max(0, Number(trackers[i].atual || 0) + delta);
  montarAreas(); await salvarTudo();
};
$('novoTracker').onclick = async () => {
  const titulo = prompt('Nome do acompanhamento:'); if (!titulo) return;
  const meta = Number(prompt('Meta (número):', '10')) || 0;
  trackers.push({ id: Date.now(), titulo, area:'pessoal', atual:0, meta, notas:'' });
  montarAreas(); await salvarTudo();
};

function iso(d) { return d.toISOString().slice(0,10); }
function expandir(de, ate) {
  const saida = [];
  for (const ev of eventos) {
    if (areaAtual !== 'todas' && ev.area !== areaAtual) continue;
    let d = new Date(ev.data + 'T12:00:00');
    for (let i = 0; i < 400 && d <= ate; i++) {
      if (d >= de) saida.push({ ...ev, ocorrencia: iso(d) });
      if (ev.recorrencia === 'daily') d.setDate(d.getDate()+1);
      else if (ev.recorrencia === 'weekly') d.setDate(d.getDate()+7);
      else if (ev.recorrencia === 'monthly') d.setMonth(d.getMonth()+1);
      else break;
    }
  }
  return saida.sort((a,b) => (a.ocorrencia + (a.inicio||'')).localeCompare(b.ocorrencia + (b.inicio||'')));
}
function render() {
  const hoje = new Date(); hoje.setHours(12,0,0,0);
  let de = new Date(hoje), ate = new Date(hoje);
  if (visao === 'semana') ate.setDate(ate.getDate()+6);
  if (visao === 'mes') ate.setDate(ate.getDate()+29);
  const lista = expandir(de, ate);
  let html = '', diaAtual = '';
  for (const ev of lista) {
    if (ev.ocorrencia !== diaAtual) {
      diaAtual = ev.ocorrencia;
      html += `<h3 class="dia">${new Date(diaAtual+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})}</h3>`;
    }
    const feito = String(ev.concluido) === 'true';
    html += `<div style="animation-delay:${(lista.indexOf(ev)%12)*45}ms" class="evento ${feito?'feito':''}" onclick="abrirEditor('${ev.id}')">
      <input type="checkbox" ${feito?'checked':''} onclick="event.stopPropagation();concluir('${ev.id}',this.checked)">
      <span class="hora">${String(ev.diaInteiro)==='true' ? 'Dia todo' : (ev.inicio||'')}</span>
      <span><b>${ev.titulo}</b><div class="meta">${AREAS[ev.area]||ev.area}${ev.local?' · '+ev.local:''}</div></span></div>`;
  }
  $('lista').innerHTML = html || '<p>Nada por aqui neste período.</p>';
}
window.concluir = async (id, feito) => {
  const ev = eventos.find(e => String(e.id) === String(id));
  if (ev) { ev.concluido = feito; render(); await salvarTudo(); }
};
window.abrirEditor = id => {
  editando = eventos.find(e => String(e.id) === String(id)) || null;
  $('editorTitulo').textContent = editando ? 'Editar compromisso' : 'Novo compromisso';
  $('fTitulo').value = editando?.titulo || '';
  $('fArea').value = editando?.area || 'pessoal';
  $('fData').value = editando?.data || iso(new Date());
  $('fDiaInteiro').checked = String(editando?.diaInteiro) === 'true';
  $('fInicio').value = editando?.inicio || ''; $('fFim').value = editando?.fim || '';
  $('fLocal').value = editando?.local || ''; $('fNotas').value = editando?.notas || '';
  $('fRecorrencia').value = editando?.recorrencia || 'none';
  $('excluir').style.display = editando ? '' : 'none';
  $('editor').showModal();
};
$('novo').onclick = () => abrirEditor(null);
$('excluir').onclick = async () => {
  eventos = eventos.filter(e => e !== editando);
  $('editor').close(); render(); await salvarTudo();
};
$('editor').addEventListener('close', async () => {
  if ($('editor').returnValue !== 'salvar') return;
  const dados = { id: editando?.id || Date.now(), titulo: $('fTitulo').value.trim(),
    area: $('fArea').value, data: $('fData').value, inicio: $('fInicio').value,
    fim: $('fFim').value, diaInteiro: $('fDiaInteiro').checked, local: $('fLocal').value,
    notas: $('fNotas').value, recorrencia: $('fRecorrencia').value,
    concluido: editando?.concluido || false, lembrete: '' };
  if (editando) Object.assign(editando, dados); else eventos.push(dados);
  render(); await salvarTudo();
});
if (token() && urlSalva()) carregar().catch(() => sessionStorage.removeItem('plannerToken'));
