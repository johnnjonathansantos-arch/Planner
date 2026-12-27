// Planner Web — backend Google Apps Script (planilha como banco)
// Senha validada no servidor, hash com salt, token de sessão com expiração.
// Nenhum dado pessoal fica no código do site.
var ABAS = { eventos: ['id','titulo','area','data','inicio','fim','diaInteiro','local','notas','recorrencia','concluido','lembrete','excluido','recorrenciaFim'],
             trackers: ['id','titulo','area','atual','meta','notas'],
             usuarios: ['usuario','salt','hash'],
             sessoes: ['tokenHash','usuario','expira'] };

function aba_(nome) {
  var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById('1LGqzUtJy2w5jADLsTumMrifZ-6wJCe4sYQ5E7YSR8jg');
  var sh = ss.getSheetByName(nome);
  if (!sh) { sh = ss.insertSheet(nome); sh.appendRow(ABAS[nome]); }
  return sh;
}
function linhas_(nome) {
  var v = aba_(nome).getDataRange().getValues();
  var cab = v.shift();
  return v.filter(function(r){ return r[0] !== ''; }).map(function(r){
    var o = {}; cab.forEach(function(c,i){ o[c] = r[i]; }); return o;
  });
}
function gravar_(nome, itens) {
  var sh = aba_(nome); sh.clearContents(); sh.appendRow(ABAS[nome]);
  itens.forEach(function(o){ sh.appendRow(ABAS[nome].map(function(c){ return o[c] == null ? '' : o[c]; })); });
}
function hash_(texto) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto)
    .map(function(b){ return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function novoToken_() { return Utilities.getUuid() + Utilities.getUuid(); }

function login_(p) {
  var usuarios = linhas_('usuarios');
  if (!usuarios.length) { // primeiro acesso: cria o usuário
    if (!p.senha || p.senha.length < 8) throw new Error('Senha mínima de 8 caracteres.');
    var salt = Utilities.getUuid();
    gravar_('usuarios', [{ usuario: p.usuario, salt: salt, hash: hash_(salt + p.senha) }]);
    usuarios = linhas_('usuarios');
  }
  var u = usuarios.filter(function(x){ return x.usuario === p.usuario; })[0];
  if (!u || hash_(u.salt + p.senha) !== u.hash) throw new Error('Usuário ou senha inválidos.');
  var token = novoToken_();
  var sessoes = linhas_('sessoes').filter(function(s){ return new Date(s.expira) > new Date(); });
  sessoes.push({ tokenHash: hash_(token), usuario: p.usuario,
                 expira: new Date(Date.now() + 7*24*3600*1000).toISOString() });
  gravar_('sessoes', sessoes);
  return { token: token };
}
function autenticar_(token) {
  if (!token) throw new Error('Sessão inválida.');
  var s = linhas_('sessoes').filter(function(x){
    return x.tokenHash === hash_(token) && new Date(x.expira) > new Date();
  })[0];
  if (!s) throw new Error('Sessão expirada. Faça login de novo.');
  return s.usuario;
}

function doPost(e) {
  var saida;
  try {
    var p = JSON.parse(e.postData.contents);
    if (p.acao === 'login') {
      saida = { ok: true, dados: login_(p) };
    } else {
      autenticar_(p.token);
      if (p.acao === 'carregar') {
        saida = { ok: true, dados: { eventos: linhas_('eventos'), trackers: linhas_('trackers') } };
      } else if (p.acao === 'salvar') {
        gravar_('eventos', p.eventos || []);
        gravar_('trackers', p.trackers || []);
        saida = { ok: true, dados: {} };
      } else if (p.acao === 'trocarSenha') {
        var usuario = autenticar_(p.token);
        if (!p.nova || p.nova.length < 8) throw new Error('Senha mínima de 8 caracteres.');
        var usuarios = linhas_('usuarios');
        var u = usuarios.filter(function(x){ return x.usuario === usuario; })[0];
        if (!u || hash_(u.salt + p.atual) !== u.hash) throw new Error('Senha atual incorreta.');
        u.salt = Utilities.getUuid(); u.hash = hash_(u.salt + p.nova);
        gravar_('usuarios', usuarios);
        saida = { ok: true, dados: {} };
      } else if (p.acao === 'sairTodos') {
        gravar_('sessoes', []);
        saida = { ok: true, dados: {} };
      } else if (p.acao === 'sair') {
        gravar_('sessoes', linhas_('sessoes').filter(function(s){ return s.tokenHash !== hash_(p.token); }));
        saida = { ok: true, dados: {} };
      } else throw new Error('Ação desconhecida.');
    }
  } catch (err) {
    saida = { ok: false, erro: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(saida))
    .setMimeType(ContentService.MimeType.JSON);
}
