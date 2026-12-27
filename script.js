'use strict';
const AREAS = { todas:'Todas', saude:'Saúde', trabalho:'Trabalho', cursos:'Cursos', pessoal:'Pessoal', passeios:'Passeios' };
const CORES = { saude:'#2e9e6b', trabalho:'#3a7bd5', cursos:'#b87333', pessoal:'#c1272d', passeios:'#8e44ad' };
let eventos = [], trackers = [], visao = 'semana', areaAtual = 'todas', editando = null, diaSelecionado = null, mesCal = new Date();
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
  const btn = $('entrar');
  btn.disabled = true; btn.textContent = 'Entrando…';
  $('erro').textContent = 'Carregando seus compromissos…';
  try {
    if ($('url').value.trim()) localStorage.setItem('plannerUrl', $('url').value.trim());
    if (!urlSalva()) throw new Error('Cole a URL do Apps Script na primeira vez.');
    const d = await api({ acao:'login', usuario: $('usuario').value.trim(), senha: $('senha').value });
    sessionStorage.setItem('plannerToken', d.token);
    await carregar();
  } catch (e) { $('erro').textContent = e.message; }
  btn.disabled = false; btn.textContent = 'Entrar';
};
$('sair').onclick = async () => {
  try { await api({ acao:'sair', token: token() }); } catch (e) {}
  sessionStorage.removeItem('plannerToken'); location.reload();
};
if (urlSalva()) $('url').style.display = 'none';

document.querySelectorAll('#visoes button[data-visao], #gavetaMais button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#visoes button').forEach(x => x.classList.remove('ativo'));
  b.classList.add('ativo'); visao = b.dataset.visao; diaSelecionado = null; render();
  $('lista').classList.remove('troca'); void $('lista').offsetWidth; $('lista').classList.add('troca');
  $('gavetaMais').classList.add('oculto');
});
$('areasBtn').onclick = () => $('gaveta').classList.toggle('oculto');
$('fecharGaveta').onclick = () => $('gaveta').classList.add('oculto');

function montarAreas() {
  $('areas').innerHTML = Object.entries(AREAS).map(([k,v]) =>
    `<button data-area="${k}" class="${k===areaAtual?'ativo':''}">${v}</button>`).join('');
  document.querySelectorAll('#areas button').forEach(b => b.onclick = () => {
    areaAtual = b.dataset.area; montarAreas(); render(); $('gaveta').classList.add('oculto');
  });
}
window.recuperar = async id => { const e = eventos.find(x => String(x.id) === String(id));
  if (e) { e.excluido = false; montarAreas(); render(); await salvarTudo(); } };
window.apagarDeVez = async id => { if (!confirm('Apagar de vez? Não tem volta.')) return;
  eventos = eventos.filter(x => String(x.id) !== String(id));
  montarAreas(); render(); await salvarTudo(); };
window.mexerTracker = async (i, delta) => {
  trackers[i].atual = Math.max(0, Number(trackers[i].atual || 0) + delta);
  montarAreas(); await salvarTudo();
};
window.novoTracker = async () => {
  const titulo = prompt('Nome do acompanhamento:'); if (!titulo) return;
  const meta = Number(prompt('Meta (número):', '10')) || 0;
  trackers.push({ id: Date.now(), titulo, area:'pessoal', atual:0, meta, notas:'' });
  montarAreas(); await salvarTudo();
};

function iso(d) { return d.toISOString().slice(0,10); }
function expandir(de, ate) {
  const saida = [];
  for (const ev of eventos) {
    if (String(ev.excluido) === 'true') continue;
    if (areaAtual !== 'todas' && ev.area !== areaAtual) continue;
    const termo = ($('busca')?.value || '').toLowerCase();
    if (termo && !ev.titulo.toLowerCase().includes(termo)) continue;
    let d = new Date(ev.data + 'T12:00:00');
    for (let i = 0; i < 400 && d <= ate && (!ev.recorrenciaFim || iso(d) <= ev.recorrenciaFim); i++) {
      if (d >= de) saida.push({ ...ev, ocorrencia: iso(d) });
      if (ev.recorrencia === 'daily') d.setDate(d.getDate()+1);
      else if (ev.recorrencia === 'weekdays') { do { d.setDate(d.getDate()+1); } while (d.getDay() === 0 || d.getDay() === 6); }
      else if (ev.recorrencia === 'biweekly') d.setDate(d.getDate()+14);
      else if (ev.recorrencia === 'weekly') d.setDate(d.getDate()+7);
      else if (ev.recorrencia === 'monthly') d.setMonth(d.getMonth()+1);
      else break;
    }
  }
  return saida.sort((a,b) => (a.ocorrencia + (a.inicio||'')).localeCompare(b.ocorrencia + (b.inicio||'')));
}
function render() {
  if (visao === 'acompanhamentos') {
    $('lista').innerHTML = '<h3 class="dia">Acompanhamentos</h3>' + (trackers.map((t,i) => {
      const pct = t.meta ? Math.min(100, Math.round(100 * t.atual / t.meta)) : 0;
      return `<div class="tracker grande"><b>${t.titulo}</b> — ${t.atual}/${t.meta}
        <div class="barra"><i style="width:${pct}%"></i></div>
        <button onclick="mexerTracker(${i},-1)">−</button> <button onclick="mexerTracker(${i},1)">+</button>
        <div class="meta">${t.notas||''}</div></div>`; }).join('')
      || '<p>Nenhum acompanhamento.</p>')
      + '<button onclick="novoTracker()">+ Acompanhamento</button>';
    montarCalendario(); return;
  }
  if (visao === 'resumo') {
    const hoje = new Date(); hoje.setHours(12,0,0,0);
    const fimSemana = new Date(hoje); fimSemana.setDate(fimSemana.getDate()+6);
    const semana = expandir(hoje, fimSemana);
    const feitos = semana.filter(e => String(e.concluido) === 'true').length;
    const proximo = semana.find(e => String(e.concluido) !== 'true');
    $('lista').innerHTML = `<h3 class="dia">Resumo da semana</h3>
      <div class="resumoGrid">
        <div class="tracker grande"><b>${semana.length}</b><div class="meta">compromissos nos próximos 7 dias</div></div>
        <div class="tracker grande"><b>${feitos}</b><div class="meta">concluídos</div></div>
        <div class="tracker grande"><b>${semana.length - feitos}</b><div class="meta">pendentes</div></div>
      </div>
      ${proximo ? `<div class="evento" style="border-left-color:${CORES[proximo.area]||'#c1272d'}"><span><b>Próximo: ${proximo.titulo}</b><div class="meta">${proximo.ocorrencia}${proximo.inicio?' às '+proximo.inicio:''}</div></span></div>` : '<p>Nada pendente. 🎉</p>'}`;
    montarCalendario(); return;
  }
  if (visao === 'configuracoes') {
    $('lista').innerHTML = `<h3 class="dia">Configurações</h3>
      <div class="tracker grande"><b>Trocar senha</b>
        <input id="senhaAtual" type="password" placeholder="Senha atual">
        <input id="senhaNova" type="password" placeholder="Nova senha (mín. 8)">
        <button onclick="trocarSenha()">Trocar senha</button><p id="configMsg" class="meta"></p></div>
      <div class="tracker grande"><b>Servidor</b>
        <input id="novaUrl" placeholder="Nova URL do Apps Script">
        <button onclick="trocarUrl()">Trocar URL e recarregar</button></div>
      <div class="tracker grande"><b>Aparência</b>
        <button onclick="alternarTema()">Alternar tema claro/escuro</button></div>
      <div class="tracker grande"><b>Notificações</b>
        <button onclick="pedirNotificacao()">Permitir notificações de lembrete</button>
        <p class="meta">Funcionam com o site aberto ou instalado como aplicativo.</p></div>
      <div class="tracker grande"><b>Sessões</b>
        <button class="perigo" onclick="sairTodos()">Sair de todos os aparelhos</button></div>`;
    montarCalendario(); return;
  }
  if (visao === 'lixeira') {
    const excluidos = eventos.filter(e => String(e.excluido) === 'true');
    $('lista').innerHTML = '<h3 class="dia">Lixeira</h3>' + (excluidos.map(e =>
      `<div class="evento"><span style="flex:1"><b>${e.titulo}</b><div class="meta">${e.data} · ${AREAS[e.area]||e.area}</div></span>
       <button onclick="recuperar('${e.id}')">Recuperar</button>
       <button class="perigo" onclick="apagarDeVez('${e.id}')">Apagar de vez</button></div>`).join('')
      || '<p>Lixeira vazia.</p>');
    montarCalendario();
    return;
  }
  const hoje = new Date(); hoje.setHours(12,0,0,0);
  let de = new Date(hoje), ate = new Date(hoje);
  if (diaSelecionado) { de = new Date(diaSelecionado + 'T12:00:00'); ate = new Date(de); }
  else if (visao === 'semana') ate.setDate(ate.getDate()+6);
  else if (visao === 'mes') ate.setDate(ate.getDate()+29);
  const lista = expandir(de, ate);
  let html = '', diaAtual = '';
  for (const ev of lista) {
    if (ev.ocorrencia !== diaAtual) {
      diaAtual = ev.ocorrencia;
      html += `<h3 class="dia">${new Date(diaAtual+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})}</h3>`;
    }
    const feito = String(ev.concluido) === 'true';
    html += `<div draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${ev.id}')" style="animation-delay:${(lista.indexOf(ev)%12)*45}ms;border-left-color:${CORES[ev.area]||'#c1272d'}" class="evento ${feito?'feito':''}" onclick="abrirEditor('${ev.id}')">
      <input type="checkbox" ${feito?'checked':''} onclick="event.stopPropagation();concluir('${ev.id}',this.checked)">
      <span class="hora">${String(ev.diaInteiro)==='true' ? 'Dia todo' : (ev.inicio||'')}</span>
      <span style="flex:1"><b>${ev.titulo}</b><div class="meta">${AREAS[ev.area]||ev.area}${ev.local?' · '+ev.local:''}</div></span><button class="lixo" title="Adiar 1 dia" onclick="event.stopPropagation();adiar('${ev.id}',1)">⏭</button><button class="lixo" title="Duplicar" onclick="event.stopPropagation();duplicar('${ev.id}')">⧉</button><button class="lixo" title="Excluir" onclick="event.stopPropagation();excluirEvento('${ev.id}')">🗑</button></div>`;
  }
  $('lista').innerHTML = html || '<p>Nada por aqui neste período.</p>';
  $('lista').classList.toggle('colunas', visao === 'semana' && !diaSelecionado);
  montarCalendario();
}
window.excluirEvento = async id => { const e = eventos.find(x => String(x.id) === String(id));
  if (e) { e.excluido = true; montarAreas(); render(); await salvarTudo(); } };
function montarCalendario() {
  const ano = mesCal.getFullYear(), mes = mesCal.getMonth();
  const primeiro = new Date(ano, mes, 1), ultimo = new Date(ano, mes + 1, 0);
  const comEvento = new Set(expandir(primeiro, ultimo).map(e => e.ocorrencia));
  let html = `<div class="calTopo"><button onclick="mudarMes(-1)">‹</button><b>${primeiro.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</b><button onclick="mudarMes(1)">›</button></div><div class="calGrade">`;
  ['D','S','T','Q','Q','S','S'].forEach(d => html += `<span class="calCab">${d}</span>`);
  for (let i = 0; i < primeiro.getDay(); i++) html += '<span></span>';
  for (let d = 1; d <= ultimo.getDate(); d++) {
    const data = iso(new Date(ano, mes, d, 12));
    const hoje = data === iso(new Date());
    html += `<button class="calDia ${hoje?'hoje':''} ${data===diaSelecionado?'sel':''}" ondragover="event.preventDefault()" ondrop="soltarNoDia(event,'${data}')" onclick="selecionarDia('${data}')">${d}${comEvento.has(data)?'<i></i>':''}</button>`;
  }
  html += '</div>';
  if (diaSelecionado) html += '<button id="limparDia" onclick="selecionarDia(null)">Mostrar período todo</button>';
  $('calendario').innerHTML = html;
}
window.mudarMes = delta => { mesCal.setMonth(mesCal.getMonth() + delta); montarCalendario(); };
window.selecionarDia = data => { diaSelecionado = data; render(); };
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
  $('fLembrete').value = editando?.lembrete ?? '';
  $('fRecorrenciaFim').value = editando?.recorrenciaFim || '';
  $('excluir').style.display = editando ? '' : 'none';
  $('editor').showModal();
};
$('novo').onclick = () => abrirEditor(null);
$('excluir').onclick = async () => {
  if (editando) editando.excluido = true;
  $('editor').close(); montarAreas(); render(); await salvarTudo();
};
$('editor').addEventListener('close', async () => {
  if ($('editor').returnValue !== 'salvar') return;
  const dados = { id: editando?.id || Date.now(), titulo: $('fTitulo').value.trim(),
    area: $('fArea').value, data: $('fData').value, inicio: $('fInicio').value,
    fim: $('fFim').value, diaInteiro: $('fDiaInteiro').checked, local: $('fLocal').value,
    notas: $('fNotas').value, recorrencia: $('fRecorrencia').value, recorrenciaFim: $('fRecorrenciaFim').value,
    concluido: editando?.concluido || false, lembrete: $('fLembrete').value, excluido: editando?.excluido || false };
  if (editando) Object.assign(editando, dados); else eventos.push(dados);
  render(); await salvarTudo();
});
if (token() && urlSalva()) carregar().catch(() => sessionStorage.removeItem('plannerToken'));

window.duplicar = async id => { const e = eventos.find(x => String(x.id) === String(id));
  if (e) { eventos.push({ ...e, id: Date.now(), titulo: e.titulo + ' (cópia)', concluido: false, excluido: false });
    render(); await salvarTudo(); } };
window.soltarNoDia = async (ev, data) => { ev.preventDefault();
  const e = eventos.find(x => String(x.id) === ev.dataTransfer.getData('text/plain'));
  if (e) { e.data = data; render(); await salvarTudo(); } };
$('busca').oninput = () => render();
$('exportar').onclick = () => {
  const blob = new Blob([JSON.stringify({ eventos, trackers }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'planner-backup.json'; a.click(); };
$('importar').onchange = async e => {
  const arquivo = e.target.files[0]; if (!arquivo) return;
  if (!confirm('Importar substitui os dados atuais. Continuar?')) return;
  const dados = JSON.parse(await arquivo.text());
  eventos = dados.eventos || []; trackers = dados.trackers || [];
  montarAreas(); render(); await salvarTudo(); };
// Lembretes na tela enquanto o site estiver aberto
const avisados = new Set();
setInterval(() => {
  const agora = new Date();
  for (const ev of expandir(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()),
                             new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1))) {
    if (!ev.inicio || String(ev.concluido) === 'true') continue;
    const quando = new Date(ev.ocorrencia + 'T' + ev.inicio + ':00');
    const minutos = (quando - agora) / 60000;
    const chave = ev.id + ev.ocorrencia;
    if (minutos <= Number(ev.lembrete || 0) && minutos > -1 && !avisados.has(chave)) {
      avisados.add(chave);
      const aviso = document.createElement('div'); aviso.className = 'aviso';
      aviso.textContent = '🔔 ' + ev.titulo + ' às ' + ev.inicio;
      document.body.appendChild(aviso);
      if ('Notification' in window && Notification.permission === 'granted') new Notification('Planner', { body: ev.titulo + ' às ' + ev.inicio });
      setTimeout(() => aviso.remove(), 12000);
    }
  }
}, 30000);

window.trocarSenha = async () => {
  try { await api({ acao:'trocarSenha', token: token(),
      atual: $('senhaAtual').value, nova: $('senhaNova').value });
    $('configMsg').textContent = 'Senha trocada. ✅';
  } catch (e) { $('configMsg').textContent = e.message; } };
window.trocarUrl = () => { const u = $('novaUrl').value.trim(); if (!u) return;
  localStorage.setItem('plannerUrl', u); sessionStorage.removeItem('plannerToken'); location.reload(); };
window.sairTodos = async () => { if (!confirm('Sair de todos os aparelhos?')) return;
  try { await api({ acao:'sairTodos', token: token() }); } catch (e) {}
  sessionStorage.removeItem('plannerToken'); location.reload(); };

$('maisBtn').onclick = () => $('gavetaMais').classList.toggle('oculto');
$('configBtn').onclick = () => { visao = 'configuracoes'; diaSelecionado = null;
  document.querySelectorAll('#visoes button').forEach(x => x.classList.remove('ativo'));
  $('gaveta').classList.add('oculto'); render(); };

window.adiar = async (id, dias) => { const e = eventos.find(x => String(x.id) === String(id));
  if (e) { const d = new Date(e.data + 'T12:00:00'); d.setDate(d.getDate() + dias);
    e.data = iso(d); render(); await salvarTudo(); } };
window.irPara = v => { document.querySelector(`#visoes button[data-visao="${v}"]`)?.click();
  window.scrollTo({ top: 0, behavior: 'smooth' }); };
window.alternarTema = () => { const claro = document.body.classList.toggle('claro');
  localStorage.setItem('plannerTema', claro ? 'claro' : 'escuro'); };
if (localStorage.getItem('plannerTema') === 'claro') document.body.classList.add('claro');
window.pedirNotificacao = async () => { if ('Notification' in window) await Notification.requestPermission(); };
// calendário recolhível no celular: tocar no título alterna
document.addEventListener('click', e => {
  if (window.innerWidth <= 760 && e.target.closest('.calTopo b'))
    $('calendario').classList.toggle('recolhido');
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
