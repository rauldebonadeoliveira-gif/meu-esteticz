// Peças de interface que todas as telas usam: ícones, janela, aviso, formulário e a troca de tela.
(function () {
  const A = window.App;
  A.$ = (s, el) => (el || document).querySelector(s);
  A.$$ = (s, el) => [...(el || document).querySelectorAll(s)];
  A.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const I = {
    casa: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    funil: '<path d="M3 4h18l-7 8.5V20l-4-2v-5.5z"/>',
    chat: '<path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.6-5A8.5 8.5 0 1 1 21 12z"/>',
    agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    dinheiro: '<circle cx="12" cy="12" r="9"/><path d="M15 9.2c-.5-1-1.6-1.7-3-1.7-1.9 0-3 1-3 2.3 0 3 6 1.5 6 4.5 0 1.300-1.200 2.300-3 2.300-1.500 0-2.700-.700-3.200-1.800M12 5.500v2M12 16.500v2"/>',
    grafico: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    engrenagem: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.700 1.700 0 0 0 .3 1.900l.1.100a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-2.900 1.200V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-2.900-1.200l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0-1.200-2.900H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.200-2.900l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 2.900-1.200V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 2.900 1.200l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0 1.200 2.900H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.500-3.500"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    fone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    zap: '<path d="M20.500 12a8.500 8.500 0 0 1-12.700 7.400L3.500 20.500l1.200-4.200A8.500 8.500 0 1 1 20.500 12z"/><path d="M9 8.500c0 3.500 3 6.500 6.500 6.500l1-1.500-2-1-1 .8a4 4 0 0 1-2.300-2.300l.8-1-1-2z"/>',
    esq: '<path d="m15 5-7 7 7 7"/>',
    dir: '<path d="m9 5 7 7-7 7"/>',
    alerta: '<path d="M12 3 2.500 20h19z"/><path d="M12 10v4.500M12 17.300v.2"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    lapis: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
    camera: '<path d="M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
    seringa: '<path d="m17 3 4 4M19 5l-3 3M15.500 6.500l2 2L8 18l-3.500 1.500L6 16zM10 10l3 3M3 21l2-2"/>',
    pacote: '<path d="M3 8 12 3l9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    ficha: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    sobe: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    sair: '<path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    baixar: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  };
  A.ic = (n, c) => `<svg class="ic ${c || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  A.avatar = (nome, c) => `<span class="av ${c || ''}">${A.esc(A.iniciais(nome))}</span>`;
  A.chip = (t, c) => `<span class="chip ${c || ''}">${A.esc(t)}</span>`;
  A.bolinha = (temp) => `<i class="temp ${temp}" title="${temp === 'quente' ? 'Quente' : temp === 'morno' ? 'Morno' : 'Frio'}"></i>`;

  /* aviso rápido no pé da tela */
  let tAviso;
  A.aviso = (texto, tempo) => {
    const el = A.$('#aviso');
    el.textContent = texto; el.hidden = false;
    clearTimeout(tAviso); tAviso = setTimeout(() => { el.hidden = true; }, tempo || 2600);
  };
  // chegou coisa do banco: avisa na hora o que a recepção precisa saber (só o que acabou de acontecer)
  A.aoReceber = (lista) => {
    const agorinha = (q) => !!q && Math.abs(A.data(A.agora()) - A.data(q)) < 20 * 6e4;
    const falas = [];
    lista.forEach((n) => {
      if (n.colecao !== 'agendamentos' || !n.dados || n.dados.origem !== 'online') return;
      const nome = A.quem(n.dados).nome.split(' ')[0];
      if (n.tipo === 'novo' && agorinha(n.dados.criadoEm)) falas.push(`${nome} pediu horário pelo link: ${A.servico(n.dados.servicoId).nome}, ${A.quando(n.dados.inicio)}`);
      if (n.tipo === 'mudou' && n.dados.status === 'cancelado' && n.antes.status !== 'cancelado' && n.dados.canceladoPor === 'cliente' && agorinha(n.dados.canceladoEm)) falas.push(`${nome} cancelou pelo link o horário de ${A.quando(n.dados.inicio)}`);
    });
    if (falas.length) A.aviso(falas.length === 1 ? falas[0] : `${falas.length} novidades pelo link. Veja no Início.`, 8000);
  };

  /* janela (modal). corpo é HTML; aoSalvar recebe os campos do formulário e devolve false pra não fechar */
  const depoisDaEspera = () => { if (A.telaPendente && A.$('#janela').hidden && !A.arrastando) A.redesenharSuave(); };
  A.janela = ({ titulo, corpo, salvar, aoSalvar, aoAbrir, largo, extra }) => {
    const fundo = A.$('#janela');
    fundo.innerHTML = `<form class="jan ${largo ? 'largo' : ''}" novalidate>
      <header><h3>${A.esc(titulo)}</h3><button type="button" class="ib" data-fechar aria-label="Fechar">${A.ic('x')}</button></header>
      <div class="jc">${corpo}</div>
      <footer>${extra || ''}<span class="esp"></span><button type="button" class="bt" data-fechar>Cancelar</button>${salvar === false ? '' : `<button class="bt pri">${A.esc(salvar || 'Salvar')}</button>`}</footer>
    </form>`;
    fundo.hidden = false;
    const fechar = () => { fundo.hidden = true; fundo.innerHTML = ''; if (A.telaPendente) setTimeout(depoisDaEspera, 80); };
    const form = A.$('form', fundo);
    fundo.onclick = (e) => { if (e.target === fundo || e.target.closest('[data-fechar]')) fechar(); };
    form.onsubmit = (e) => {
      e.preventDefault();
      const campos = Object.fromEntries(new FormData(form).entries());
      const falta = A.$$('[required]', form).find((c) => !String(c.value).trim());
      if (falta) { falta.focus(); A.aviso('Falta preencher: ' + (falta.dataset.nome || falta.name)); return; }
      if (!aoSalvar || aoSalvar(campos, form) !== false) fechar();
    };
    if (aoAbrir) aoAbrir(form, fechar);
    const primeiro = A.$('input:not([type=hidden]),select,textarea', form);
    if (primeiro && innerWidth > 860) primeiro.focus();
    return fechar;
  };
  A.confirmar = (titulo, texto, botao, fazer) => A.janela({ titulo, corpo: `<p class="txt">${A.esc(texto)}</p>`, salvar: botao, aoSalvar: () => { fazer(); } });

  /* campos de formulário */
  A.campo = (rotulo, html, c) => `<label class="cp ${c || ''}"><span>${A.esc(rotulo)}</span>${html}</label>`;
  A.opcoes = (lista, atual, vazio) => (vazio ? `<option value="">${A.esc(vazio)}</option>` : '') + lista.map((o) => `<option value="${A.esc(o.id)}" ${o.id === atual ? 'selected' : ''}>${A.esc(o.nome)}</option>`).join('');
  A.opcoesTexto = (lista, atual) => lista.map((o) => `<option ${o === atual ? 'selected' : ''}>${A.esc(o)}</option>`).join('');
  A.seletorCliente = (atual, nomeSolto) => `<input name="clienteNome" list="lista-clientes" required data-nome="cliente" autocomplete="off" placeholder="Nome da cliente" value="${A.esc(atual ? A.cliente(atual).nome : nomeSolto || '')}">
    <datalist id="lista-clientes">${A.db.clientes.map((c) => `<option value="${A.esc(c.nome)}">`).join('')}</datalist>`;
  // acha a cliente pelo nome digitado ou cria uma nova
  A.clientePorNome = (nome, telefone, origem) => {
    nome = String(nome).trim();
    let c = A.db.clientes.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    if (!c) {
      c = { id: A.id(), nome, telefone: telefone || '', email: '', nascimento: '', origem: origem || '', classe: '', desde: A.agora(), obs: '' };
      A.db.clientes.push(c);
    } else if (telefone && !c.telefone) c.telefone = telefone;
    return c;
  };

  /* troca de tela pelo endereço (#/funil, #/clientes/c8) */
  const MENU = [
    ['inicio', 'Início', 'casa'], ['funil', 'Funil', 'funil'], ['conversas', 'Conversas', 'chat'], ['agenda', 'Agenda', 'agenda'],
    ['clientes', 'Clientes', 'pessoas'], ['orcamentos', 'Orçamentos', 'doc'], ['financeiro', 'Financeiro', 'dinheiro'], ['relatorios', 'Relatórios', 'grafico'],
  ];
  A.telas = {};
  A.ir = (rota) => { location.hash = '#/' + rota; };
  A.pendentesConversa = () => {
    const ultimas = {};
    A.db.mensagens.forEach((m) => { if (!ultimas[m.clienteId] || ultimas[m.clienteId].quando < m.quando) ultimas[m.clienteId] = m; });
    return Object.values(ultimas).filter((m) => m.de === 'cliente').length;
  };
  A.menu = () => {
    const atual = (location.hash.replace('#/', '') || 'inicio').split('/')[0];
    const n = A.pendentesConversa(), conta = A.modo === 'nuvem', link = A.pelosLink().length + A.canceladosLink().length;
    A.$('#lado').innerHTML = `<div class="marca"><b>estetiz</b><span>${A.esc(A.db.clinica.nome)}</span></div>
      <nav>${MENU.map(([r, nome, ic]) => `<a href="#/${r}" class="${r === atual ? 'on' : ''}">${A.ic(ic)}<span>${nome}</span>${r === 'conversas' && n ? `<em>${n}</em>` : ''}${r === 'agenda' && link ? `<em title="Pedidos e cancelamentos pelo link que ninguém viu ainda">${link}</em>` : ''}</a>`).join('')}</nav>
      <div class="pe"><a href="#/config" class="${atual === 'config' ? 'on' : ''}">${A.ic('engrenagem')}<span>Configurações</span></a>
      <div class="eu">${A.avatar(A.db.clinica.usuario || A.nuvem.email)}<div class="quem"><span>${A.esc(A.db.clinica.usuario || A.nuvem.email || 'Minha conta')}</span><small data-estado></small></div>
        <button class="ib" data-sair title="${conta ? 'Sair da conta' : 'Entrar na minha conta'}" aria-label="${conta ? 'Sair da conta' : 'Entrar na minha conta'}">${A.ic('sair', 'p')}</button></div></div>`;
    A.pintarEstado();
  };
  // o que está acontecendo com os dados: aparece no menu, nas configurações e num aviso fixo quando pede atenção
  A.textoEstado = () => {
    const n = A.nuvem;
    if (A.modo !== 'nuvem') return 'Demonstração, sem conta';
    if (n.estado === 'pendente') return n.pendentes ? `Sem conexão. ${n.pendentes} ${n.pendentes === 1 ? 'alteração esperando' : 'alterações esperando'}` : 'Sem conexão com o banco';
    return { carregando: 'Abrindo…', salvando: 'Salvando…', salvo: 'Tudo salvo' }[n.estado] || '';
  };
  A.pintarEstado = () => {
    if (!A.db) return;
    const conta = A.modo === 'nuvem', texto = A.textoEstado(), fixo = A.$('#estado');
    A.$$('[data-estado]').forEach((el) => { el.textContent = texto; el.dataset.estado = conta ? A.nuvem.estado : 'demo'; });
    fixo.hidden = conta && A.nuvem.estado !== 'pendente';
    fixo.className = conta ? 'e-pendente' : 'e-demo';
    fixo.innerHTML = conta ? A.esc(texto) : 'Demonstração: nada aqui vai pra sua conta. <u>Entrar</u>';
    document.body.classList.toggle('com-faixa', !fixo.hidden);
  };
  A.sair = async () => {
    if (A.modo !== 'nuvem') { try { localStorage.removeItem('estetiz.modo'); } catch (e) { /* segue */ } return location.reload(); }
    for (let i = 0; i < 20 && A.nuvem.estado === 'salvando'; i += 1) await new Promise((ok) => setTimeout(ok, 150));
    const preso = A.nuvem.estado !== 'salvo';
    A.confirmar(preso ? 'Tem alteração que ainda não foi pro banco' : 'Sair da conta',
      preso ? 'Se sair agora, o que ainda não subiu se perde neste aparelho. Melhor esperar a conexão voltar.' : 'Os dados continuam guardados no banco. É só entrar de novo com o mesmo e-mail e senha.',
      preso ? 'Sair mesmo assim' : 'Sair', () => { A.nuvem.sair().then(() => location.reload()); });
  };
  A.desenhar = () => {
    if (!A.db) return;
    A.telaPendente = false;
    const [nome, ...resto] = (location.hash.replace('#/', '') || 'inicio').split('/');
    const tela = A.telas[nome] || A.telas.inicio;
    A.menu();
    const el = A.$('#tela');
    el.className = 'tela t-' + nome;
    el.onclick = el.oninput = el.onchange = el.onsubmit = el.ondragstart = el.ondragover = el.ondrop = el.ondragend = el.ondragleave = null;
    tela(el, resto);
    A.pintarEstado();
    document.title = 'estetiz · ' + A.db.clinica.nome;
  };
  A.redesenhar = () => { const y = A.$('#tela').scrollTop; A.desenhar(); A.$('#tela').scrollTop = y; };
  // redesenho pedido pela sincronização (mudou em outro aparelho): espera janela e arrasto terminarem,
  // não mexe em formulário aberto e devolve o cursor, o rascunho da mensagem e a rolagem
  const ROLAM = ['.quadro', '.col', '.grade', '.painel', '.lista', '.fala', '.rolar'];
  A.redesenharSuave = () => {
    if (!A.db) return;
    const tela = A.$('#tela');
    if (!A.$('#janela').hidden || A.arrastando || A.$('form[data-form="anamnese"],form[data-form="clinica"],form[data-form="online"],form[data-form="endereco"]', tela)) { A.telaPendente = true; return A.menu(); }
    const campos = () => A.$$('input,textarea,select', tela).filter((c) => c.type !== 'file');
    const chave = (c, i) => [i, c.tagName, c.type, c.name, c.id].join(':');
    const antes = campos().map((c, i) => {
      let p = null;
      try { p = c.selectionStart; } catch (e) { /* campo sem cursor */ }
      return { k: chave(c, i), v: c.value, foco: document.activeElement === c, rascunho: !!c.closest('.escreve'), p };
    });
    const rolagem = ROLAM.map((q) => A.$$(q, tela).map((x) => [x.scrollLeft, x.scrollTop]));
    A.redesenhar();
    campos().forEach((c, i) => {
      const a = antes[i];
      if (!a || a.k !== chave(c, i) || !(a.foco || a.rascunho)) return;
      if (c.value !== a.v) c.value = a.v;
      if (!a.foco) return;
      c.focus();
      try { if (a.p != null) c.setSelectionRange(a.p, a.p); } catch (e) { /* campo sem cursor */ }
    });
    ROLAM.forEach((q, i) => A.$$(q, tela).forEach((x, j) => { const r = rolagem[i][j]; if (r) { x.scrollLeft = r[0]; x.scrollTop = r[1]; } }));
  };

  // cabeçalho padrão de cada tela
  A.topo = (titulo, direita) => `<header class="topo"><h1>${A.esc(titulo)}</h1><div class="acoes">${direita || ''}</div></header>`;
  A.vazio = (texto, botao) => `<div class="vazio"><p>${A.esc(texto)}</p>${botao || ''}</div>`;
  A.barra = (pct, c) => `<div class="barra ${c || ''}"><i style="width:${Math.max(0, Math.min(100, pct)).toFixed(0)}%"></i></div>`;

  window.addEventListener('hashchange', () => { if (!A.db) return; A.desenhar(); A.$('#tela').scrollTop = 0; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !A.$('#janela').hidden) A.$('#janela').click(); });
  document.addEventListener('dragstart', () => { A.arrastando = true; }, true);
  const soltou = () => { A.arrastando = false; if (A.telaPendente) setTimeout(depoisDaEspera, 80); };
  document.addEventListener('dragend', soltou, true);
  document.addEventListener('drop', soltou, true);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-sair]')) A.sair();
    if (e.target.closest('#estado.e-demo')) A.sair();
  });

  /* entrada: com conta, os dados vêm do banco; sem conta, abre a demonstração guardada neste navegador */
  const mostrar = (qual) => { ['abrindo', 'entrar'].forEach((k) => { A.$('#' + k).hidden = qual !== k; }); A.$('.app').hidden = qual !== 'app'; };
  const erroEntrar = (e) => {
    const m = String((e && (e.code || e.message)) || '');
    if (/invalid_credentials|invalid login/i.test(m)) return 'E-mail ou senha não conferem.';
    if (e && (e.semClinica || e.semConfig)) return e.message;
    if (e && e.status === 429) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
    if (A.nuvem.semRede(e)) return 'Sem conexão com o banco. Confira a internet e tente de novo.';
    return 'Não deu pra entrar agora. Tente de novo em instantes.';
  };
  async function abrirConta() {
    mostrar('abrindo');
    try { await A.nuvem.abrir(); } catch (e) {
      console.error('estetiz: não abriu a conta', e);
      if (!A.nuvem.semRede(e)) await A.nuvem.sair(true); // conta sem clínica ou sessão vencida: sai, mas guarda o que ainda não subiu
      A.modo = 'demo'; A.db = null;
      mostrar('entrar'); A.$('#entrar .erro').textContent = erroEntrar(e);
      return;
    }
    mostrar('app'); A.desenhar();
  }
  function abrirDemo() { A.carregarDemo(); mostrar('app'); A.desenhar(); }
  document.addEventListener('DOMContentLoaded', async () => {
    // guarda as telas no aparelho pra abrir sem internet (só funciona servido por http, não com duplo clique no arquivo)
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(() => null);
    const form = A.$('#entrar form'), erro = A.$('.erro', form), botao = A.$('button.pri', form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (botao.disabled) return;
      erro.textContent = ''; botao.disabled = true; botao.textContent = 'Entrando…';
      try { await A.nuvem.entrar(form.email.value, form.senha.value); form.senha.value = ''; await abrirConta(); } catch (x) { erro.textContent = erroEntrar(x); }
      botao.disabled = false; botao.textContent = 'Entrar';
    };
    A.$('[data-ver]', form).onclick = (e) => { const v = form.senha.type === 'password'; form.senha.type = v ? 'text' : 'password'; e.currentTarget.textContent = v ? 'esconder' : 'mostrar'; };
    A.$('[data-demo]', form).onclick = () => { try { localStorage.setItem('estetiz.modo', 'demo'); } catch (x) { /* segue */ } abrirDemo(); };
    let demo = false;
    try { demo = localStorage.getItem('estetiz.modo') === 'demo'; } catch (x) { /* segue */ }
    if (demo) return abrirDemo();
    let sessao = null;
    try { sessao = await A.nuvem.sessao(); } catch (x) { /* sem sessão guardada */ }
    if (sessao) return abrirConta();
    mostrar('entrar');
    if (innerWidth > 860) form.email.focus();
  });
})();
