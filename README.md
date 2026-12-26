# Planner Web

Réplica web do espaço Planner, no mesmo desenho seguro do Controle de Despesas:
site vazio no GitHub Pages, dados numa planilha Google, senha validada no servidor.

## Como configurar
1. Crie uma planilha Google nova (ex.: "Planner Web — dados").
2. Extensões → Apps Script: cole o conteúdo de `apps-script.gs`.
3. Implantar → Nova implantação → App da Web:
   - Executar como: **você**
   - Quem pode acessar: **Qualquer pessoa** (a senha é quem protege)
4. Copie a URL da implantação.
5. Abra o site, cole a URL, escolha usuário e senha (mín. 8) — o primeiro
   acesso cria seu usuário. Guarde a senha: ela não fica no código.

## Segurança
- Nenhum compromisso, senha ou URL fica no repositório.
- Senha guardada só como hash com salt na planilha; sessão expira em 7 dias.
- Quem abrir o link sem senha vê apenas a tela de login.
