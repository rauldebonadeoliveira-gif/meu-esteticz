// Página pública de agendamento: a cliente da clínica escolhe serviço, profissional, dia e hora e pede o horário.
// Não usa biblioteca. Fala com o banco só pelas funções est_pub_* (banco/002_agendamento_online.sql), com a chave
// pública de navegador. As horas são sempre a hora de parede da clínica, sem converter fuso.
// Todo texto que vem do banco passa por esc() antes de virar tela.
(function () {
  // endereço do banco e chave pública: vêm das variáveis do Vercel, por /api/config (ver api/config.js)
  const CFG = window.ESTETIZ_CONFIG || {};
  const BANCO = CFG.url || '', CHAVE = CFG.chave || '';
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pagina = $('#pagina');
  const params = new URLSearchParams(location.search);
  const atalho = location.pathname.match(/^[/]a[/]([a-z0-9-]+)[/]?$/i); // no ar o link é /a/nome-da-clinica
  let slug = (atalho ? atalho[1] : params.get('c') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const canal = (params.get('o') || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20); // de onde ela veio: instagram, whatsapp, google, anuncio
  const CODIGO = /^[0-9a-f]{32}$/;
  const doEndereco = ((location.hash.match(/r=([0-9a-f]{32})/) || [])[1]) || '';
  // estado da página
  const E = { passo: 'abrindo', clinica: null, servico: null, prof: '', dia: '', hora: '', dias: [], ate: '', erro: '', ocupada: false, falhouDias: false, fundo: 0,
    reserva: null, codigo: '', recem: false, cancelando: false, meus: [], mudou: '' };

  const I = {
    certo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    lugar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>',
    volta: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
  };

  /* ---------- datas, dinheiro e telefone ---------- */
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dois = (n) => String(n).padStart(2, '0');
  const data = (dia) => { const [y, m, d] = dia.split('-').map(Number); return new Date(y, m - 1, d); };
  const texto = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  const maisDias = (dia, n) => { const d = data(dia); d.setDate(d.getDate() + n); return texto(d); };
  const diaLongo = (dia) => { const d = data(dia); return `${SEM[d.getDay()]}, ${d.getDate()} de ${MES[d.getMonth()]}`; };
  const quando = (inicio) => `${diaLongo(inicio.slice(0, 10))} às ${inicio.slice(11, 16)}`;
  const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const dinheiro = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const tempo = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? dois(min % 60) : ''}`);
  const digitos = (t) => { let d = String(t || '').replace(/[^0-9]/g, '').replace(/^0+/, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); return d.slice(0, 11); };
  const mascara = (t) => {
    const d = digitos(t);
    if (d.length <= 2) return d;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  };
  const novoCodigo = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

  /* ---------- o que fica guardado neste aparelho ---------- */
  const loja = (tipo) => ({
    ler: (k, padrao) => { try { const t = window[tipo].getItem(k); return t ? JSON.parse(t) : padrao; } catch (e) { return padrao; } },
    por: (k, v) => { try { if (v == null) window[tipo].removeItem(k); else window[tipo].setItem(k, JSON.stringify(v)); } catch (e) { /* navegador sem armazenamento */ } },
  });
  const fixo = loja('localStorage'), sessao = loja('sessionStorage');
  // códigos dos horários que ela pediu por aqui (até 5): é o que deixa ver e cancelar depois
  const meus = () => fixo.ler('estetiz.meus.' + slug, []).filter((x) => x && CODIGO.test(x.c));
  const guardar = (c, i) => fixo.por('estetiz.meus.' + slug, [{ c, i }].concat(meus().filter((x) => x.c !== c)).slice(0, 5));
  const esquecer = (c) => fixo.por('estetiz.meus.' + slug, meus().filter((x) => x.c !== c));
  // rascunho: o que ela já escolheu e digitou, pra não perder se voltar um passo ou trocar de aplicativo
  const rascunho = (novo) => { const r = Object.assign(sessao.ler('estetiz.rascunho.' + slug, {}), novo || {}); if (novo) sessao.por('estetiz.rascunho.' + slug, r); return r; };

  /* ---------- banco ---------- */
  // toda chamada tem limite de tempo: com a rede travada, a tela nunca fica presa em "Marcando…"
  async function rpc(nome, args, limite) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), limite || 15000);
    try {
      if (!BANCO || !CHAVE) { const e = new Error('sem configuração'); e.banco = true; throw e; }
      const r = await fetch(`${BANCO}/rest/v1/rpc/${nome}`, { method: 'POST', headers: { apikey: CHAVE, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: ctl.signal });
      if (!r.ok) { const e = new Error('banco ' + r.status); e.banco = true; throw e; }
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const MOTIVOS = {
    ocupado: 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.',
    repetido: 'Você já tem um pedido nesse horário. Se não achar seu pedido aqui, chame a clínica.',
    limite: 'Não deu pra marcar por aqui agora. Chame a clínica no WhatsApp.',
    invalido: 'Confira seu nome e sobrenome e seu WhatsApp com DDD.',
    fechado: 'A clínica não está marcando pelo link agora.',
  };

  /* ---------- endereços e botões pra falar com a clínica ---------- */
  const base = () => (atalho ? `/a/${slug}` : `${location.pathname}?c=${slug}`);
  const linkDoHorario = (c) => `${location.origin}${base()}#r=${c}`;
  // WhatsApp só com celular (11 dígitos). Com fixo, o botão vira ligação.
  const falar = (c, fala, rotulo, principal) => {
    const w = digitos(c.whatsapp), tel = digitos(c.telefone);
    if (w.length === 11) return `<a class="bt ${principal ? 'pri' : ''}" href="https://wa.me/55${w}?text=${encodeURIComponent(fala)}" target="_blank" rel="noopener noreferrer">${rotulo || 'Chamar a clínica no WhatsApp'}</a>`;
    if (tel.length >= 10) return `<a class="bt" href="tel:+55${tel}">Ligar pra clínica</a>`;
    return '';
  };
  const mapa = (c) => (c.endereco ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.endereco)}` : '');
  const cal = (inicio, min) => {
    const [y, m, d] = inicio.slice(0, 10).split('-').map(Number), [h, mi] = inicio.slice(11, 16).split(':').map(Number);
    const t = (x) => `${x.getFullYear()}${dois(x.getMonth() + 1)}${dois(x.getDate())}T${dois(x.getHours())}${dois(x.getMinutes())}00`;
    return [t(new Date(y, m - 1, d, h, mi)), t(new Date(y, m - 1, d, h, mi + min))];
  };
  // um botão de agenda só, o que funciona no aparelho dela: no iPhone o arquivo de calendário, no resto o Google Agenda
  const agenda = (r, c, fuso) => {
    const [ini, fim] = cal(r.inicio, r.duracao), titulo = `${r.servico} na ${c.nome}`;
    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return `<a class="bt" href="/api/ics?i=${ini}&f=${fim}&t=${encodeURIComponent(titulo)}${c.endereco ? '&l=' + encodeURIComponent(c.endereco) : ''}">Adicionar à minha agenda</a>`;
    return `<a class="bt" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${ini}/${fim}${fuso ? '&ctz=' + encodeURIComponent(fuso) : ''}${c.endereco ? '&location=' + encodeURIComponent(c.endereco) : ''}" target="_blank" rel="noopener noreferrer">Adicionar ao Google Agenda</a>`;
  };

  /* ---------- telas ---------- */
  const ORDEM = ['servico', 'prof', 'hora', 'dados'];
  const profsDo = (s) => E.clinica.profissionais.filter((p) => s.profs.includes(p.id));
  const nomeProf = () => (E.prof ? (E.clinica.profissionais.find((p) => p.id === E.prof) || {}).nome : '');
  const cabeca = (nome) => `<header class="topo"><small>Agendamento online</small><h1>${esc(nome || 'Agendar horário')}</h1></header>`;
  const topo = (c, passo) => `<header class="topo"><small>Agendamento online</small><h1>${esc(c.nome || 'Agendar horário')}</h1>
    <div class="passos" aria-hidden="true">${ORDEM.map((p, i) => `<i class="${i <= ORDEM.indexOf(passo) ? 'feito' : ''}"></i>`).join('')}</div></header>`;
  // o título de cada passo diz em que passo ela está, pra quem usa leitor de tela
  const titulo = (passo, t) => `<h2 tabindex="-1"><span class="vh">Passo ${ORDEM.indexOf(passo) + 1} de ${ORDEM.length}. </span>${t}</h2>`;
  const erro = () => (E.erro ? `<p class="erro" role="alert">${esc(E.erro)}</p>` : '');
  const volta = () => `<button class="volta" data-voltar>${I.volta} Voltar</button>`;
  const resumo = () => `<div class="resumo"><b>${esc(E.servico.nome)}</b><span>${E.dia && E.hora ? `${diaLongo(E.dia)} às ${E.hora}` : tempo(E.servico.duracao)}${nomeProf() ? ` · com ${esc(nomeProf())}` : ''}</span></div>`;

  // link que não existe, link desligado e queda de rede têm cada um a sua tela, sempre com uma saída
  function telaFora() {
    const c = E.clinica;
    if (E.erro) return `${cabeca(c && c.nome)}<section class="cartao"><h2 tabindex="-1">Não deu pra abrir</h2><p>${esc(E.erro)}</p><button class="bt pri" data-recarregar>Tentar de novo</button>${c ? falar(c, 'Oi! Tentei marcar um horário pelo link e não consegui.') : ''}</section>`;
    if (!c) return `${cabeca('')}<section class="cartao"><h2 tabindex="-1">Esse link não existe</h2><p>Confira com a clínica o endereço certo do agendamento.</p></section>`;
    return `${cabeca(c.nome)}<section class="cartao"><h2 tabindex="-1">Sem agendamento pelo link agora</h2><p>${esc(c.nome || 'A clínica')} não está marcando por aqui no momento. Fale direto com ela pra pedir seu horário.</p>${falar(c, 'Oi! Quero marcar um horário.', '', true)}</section>`;
  }

  function telaServico() {
    const c = E.clinica;
    return `${topo(c, 'servico')}
      ${E.meus.map((m) => `<button class="aviso" data-ver="${m.codigo}">Você tem um horário pedido: <b>${esc(m.servico)}, ${quando(m.inicio)}</b>. Toque pra ver.</button>`).join('')}
      <section class="cartao">${titulo('servico', 'O que você quer fazer?')}${erro()}
      <div class="lista">${c.servicos.map((s) => `<button class="op" data-servico="${esc(s.id)}"><b>${esc(s.nome)}</b><span>${s.descricao ? esc(s.descricao) + ' · ' : ''}${tempo(s.duracao)}${s.soClientes ? ' · pra quem já é cliente' : ''}</span>${s.preco ? `<em>${dinheiro(s.preco)}</em>` : ''}</button>`).join('')}</div></section>`;
  }
  function telaProf() {
    return `${topo(E.clinica, 'prof')}<section class="cartao">${volta()}${titulo('prof', 'Com quem?')}${resumo()}
      <div class="lista"><button class="op" data-prof=""><b>Tanto faz</b><span>Mostra todos os horários livres</span></button>
      ${profsDo(E.servico).map((p) => `<button class="op" data-prof="${esc(p.id)}"><b>${esc(p.nome)}</b>${p.area ? `<span>${esc(p.area)}</span>` : ''}</button>`).join('')}</div></section>`;
  }
  function telaHora() {
    const c = E.clinica, fim = maisDias(c.hoje, c.janelaDias), temMais = E.ate && E.ate < fim;
    const doDia = (E.dias.find((d) => d.dia === E.dia) || { horas: [] }).horas;
    const grupos = [['Manhã', doDia.filter((h) => h < '12:00')], ['Tarde', doDia.filter((h) => h >= '12:00' && h < '18:00')], ['Noite', doDia.filter((h) => h >= '18:00')]].filter((g) => g[1].length);
    const algum = E.dias.some((d) => d.horas.length);
    const fala = `Oi! Tentei marcar ${E.servico.nome} pelo link e não achei horário. Vocês têm alguma vaga?`;
    let corpo = '';
    if (E.ocupada) corpo = '<p class="estado">Procurando horários…</p>';
    else if (E.falhouDias) corpo = `<p class="erro" role="alert">Não deu pra buscar os horários.</p><button class="bt pri" data-de-novo>Tentar de novo</button>${falar(c, fala)}`;
    else if (!algum && !temMais) corpo = `<p class="estado">Não tem horário livre nos próximos ${c.janelaDias} dias pra esse serviço.</p>${falar(c, fala, '', true)}`;
    else {
      corpo = `<div class="dias" role="group" aria-label="Dia">${E.dias.map((d) => { const x = data(d.dia); return `<button data-dia="${d.dia}" class="${d.dia === E.dia ? 'on' : ''}" ${d.horas.length ? '' : 'disabled'} aria-label="${diaLongo(d.dia)}${d.horas.length ? '' : d.feriado ? ', feriado' : ', sem horário'}"><small>${d.dia === c.hoje ? 'hoje' : SEM[x.getDay()].slice(0, 3)}</small><b>${x.getDate()}</b><span>${d.feriado ? 'feriado' : MES[x.getMonth()].slice(0, 3)}</span></button>`; }).join('')}${temMais ? '<button class="mais" data-mais>Mais dias</button>' : ''}</div>
        ${E.dia ? `<p class="estado">${maiuscula(diaLongo(E.dia))}</p>` : ''}
        ${grupos.map(([nome, hs]) => `<div class="periodo"><span>${nome}</span><div class="horas">${hs.map((h) => `<button data-hora="${h}">${h}</button>`).join('')}</div></div>`).join('') || `<p class="estado">${algum ? 'Escolha um dia com horário livre.' : 'Nenhum horário livre nesses dias. Toque em Mais dias.'}</p>`}`;
    }
    return `${topo(c, 'hora')}<section class="cartao">${volta()}${titulo('hora', 'Quando?')}${resumo()}${erro()}${corpo}</section>`;
  }
  function telaDados() {
    const eu = Object.assign({}, fixo.ler('estetiz.eu', {}), rascunho());
    return `${topo(E.clinica, 'dados')}<form class="cartao" data-form="dados" novalidate>${volta()}${titulo('dados', 'Seus dados')}${resumo()}${erro()}
      <label class="cp"><span>Nome e sobrenome</span><input name="nome" autocomplete="name" maxlength="80" required value="${esc(eu.nome || '')}"></label>
      <label class="cp"><span>WhatsApp com DDD</span><input name="telefone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="(21) 99999-0000" required value="${esc(mascara(eu.telefone || ''))}"></label>
      <label class="cp"><span>Quer avisar alguma coisa? (opcional)</span><textarea name="obs" maxlength="200" placeholder="É minha primeira vez. Prefiro de manhã.">${esc(eu.obs || '')}</textarea></label>
      <input class="so-robo" name="pagina_da_empresa" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="bt pri" ${E.ocupada ? 'disabled' : ''}>Pedir este horário</button>
      <p class="miudo">A clínica recebe seu nome, seu WhatsApp e o que você escrever aqui, e usa só pra falar com você sobre este horário. Não escreva dados de saúde: isso você conversa lá.</p></form>`;
  }

  // "meu horário": aparece logo depois de pedir e sempre que ela volta com o código
  function telaReserva() {
    const r = E.reserva, c = r.clinica, ativo = ['aconfirmar', 'confirmado'].includes(r.status) && !r.passou, link = linkDoHorario(E.codigo);
    const tit = r.status === 'removido' ? 'A clínica tirou este horário da agenda' : r.status === 'cancelado' ? (r.canceladoPor === 'cliente' ? 'Você cancelou este horário' : 'A clínica cancelou este horário')
      : !ativo ? 'Este horário já passou' : r.status === 'confirmado' ? 'Horário confirmado' : E.recem ? 'Pedido enviado' : 'Seu pedido de horário';
    const linha = !ativo ? (r.status === 'cancelado' || r.status === 'removido' ? 'Chame a clínica ou marque outro horário.' : '') : r.status === 'confirmado' ? 'A clínica confirmou. É só chegar na hora.' : 'O horário está reservado pra você. A clínica confirma pelo WhatsApp.';
    const fala = ativo ? `Oi! ${E.recem ? 'Acabei de pedir' : 'Pedi'} um horário pelo link: ${r.servico}, ${quando(r.inicio)}. Meu link pra ver ou cancelar: ${link}` : 'Oi! Quero marcar um horário.';
    return `${cabeca(c.nome)}
      <section class="cartao"><div class="certo ${ativo ? '' : 'x'}">${ativo ? I.certo : I.x}</div><h2 tabindex="-1">${tit}</h2>${linha ? `<p class="estado">${linha}</p>` : ''}${erro()}
        ${E.mudou && ativo ? `<p class="aviso">A clínica mudou seu horário. Era ${esc(quando(E.mudou))}, agora é ${esc(quando(r.inicio))}.</p>` : ''}
        ${r.inicio ? `<div class="resumo"><b>${esc(r.servico)}</b><span>${maiuscula(quando(r.inicio))}</span><span>${tempo(r.duracao)}${r.profissional ? ` · com ${esc(r.profissional)}` : ''}</span></div>` : ''}
        ${ativo && r.aviso ? `<p class="aviso">${esc(r.aviso)}</p>` : ''}
        ${ativo && c.endereco ? `<div class="linha">${I.lugar}<a href="${esc(mapa(c))}" target="_blank" rel="noopener noreferrer">${esc(c.endereco)}</a></div>` : ''}
        ${falar(c, fala, ativo && r.status === 'aconfirmar' ? 'Avisar a clínica no WhatsApp' : '', ativo && r.status === 'aconfirmar')}
        ${ativo ? agenda(r, c, r.fuso) : ''}
        ${ativo ? `<button class="bt" data-guardar>Guardar o link do meu horário</button><p class="miudo">Quem tiver esse link pode ver e cancelar este horário.</p>` : ''}
        ${ativo && r.podeCancelar ? (E.cancelando ? `<p class="estado">Cancelar mesmo este horário?</p><button class="bt perigo" data-cancelar="sim" ${E.ocupada ? 'disabled' : ''}>${E.ocupada ? 'Cancelando…' : 'Sim, cancelar'}</button><button class="bt" data-cancelar="nao">Não, manter</button>` : '<button class="bt perigo" data-cancelar="perguntar">Cancelar horário</button>') : ''}
        ${ativo ? `<p class="miudo">${r.podeCancelar ? 'Pra mudar o dia ou a hora, chame a clínica.' : 'Pra cancelar ou mudar agora, chame a clínica.'}</p>` : ''}
        ${!ativo && r.slug ? '<button class="bt pri" data-novo>Marcar um horário</button>' : ''}
        ${ativo && r.slug ? '<button class="outro" data-novo>Marcar outro horário</button>' : ''}</section>`;
  }

  /* ---------- andar entre as telas ---------- */
  const TELAS = { abrindo: () => '<p class="carrega">Abrindo…</p>', fora: telaFora, servico: telaServico, prof: telaProf, hora: telaHora, dados: telaDados, reserva: telaReserva };
  function desenhar(foco) {
    pagina.innerHTML = TELAS[E.passo]() + (E.passo === 'abrindo' ? '' : '<p class="rodape">Agenda online pelo estetiz</p>');
    const nome = (E.clinica && E.clinica.nome) || (E.reserva && E.reserva.clinica.nome);
    document.title = nome ? `Agendar · ${nome}` : 'Agendar horário';
    if (foco) { const h = $('h2', pagina); if (h) h.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  }
  // cada passo novo entra no histórico, pra o voltar do celular voltar um passo e não sair da página
  function ir(passo) { E.passo = passo; E.erro = ''; E.fundo += 1; history.pushState({ passo }, ''); desenhar(true); }
  let aposVoltar = null;
  window.addEventListener('popstate', (e) => {
    if (aposVoltar) { const f = aposVoltar; aposVoltar = null; return f(); }
    if (E.passo === 'reserva') return; // a tela do horário é o fim da linha: o próximo voltar sai da página
    const p = e.state && e.state.passo;
    E.fundo = Math.max(0, E.fundo - 1);
    E.passo = !p || !E.clinica || (p !== 'servico' && !E.servico) || (p === 'dados' && !E.hora) ? 'servico' : p;
    E.erro = ''; desenhar(true);
  });
  // mostra a tela do horário e some com os passos do histórico, pra um voltar só sair da página
  function mostrarReserva() {
    const pronto = () => { history.replaceState({ passo: 'reserva', c: E.codigo }, '', base()); E.passo = 'reserva'; E.erro = ''; E.fundo = 0; desenhar(true); };
    if (E.fundo > 0) { aposVoltar = pronto; history.go(-E.fundo); setTimeout(() => { if (aposVoltar === pronto) { aposVoltar = null; pronto(); } }, 600); } else pronto();
  }

  async function carregarDias(inicio) {
    const c = E.clinica, fim = maisDias(c.hoje, c.janelaDias);
    E.ocupada = true; E.falhouDias = false; desenhar();
    try {
      const r = await rpc('est_pub_horarios', { p_slug: slug, p_servico: E.servico.id, p_prof: E.prof, p_dia: inicio, p_dias: 14 });
      if (!r) { E.ocupada = false; E.clinica = Object.assign({}, c, { ligado: false }); E.passo = 'fora'; return desenhar(true); }
      const novos = r.dias.filter((d) => d.dia <= fim && !E.dias.some((x) => x.dia === d.dia));
      E.dias = E.dias.concat(novos);
      E.ate = E.dias.length ? E.dias[E.dias.length - 1].dia : fim;
      if (!E.dia || !(E.dias.find((d) => d.dia === E.dia) || { horas: [] }).horas.length) { const livre = E.dias.find((d) => d.horas.length); E.dia = livre ? livre.dia : ''; }
      // lote sem nenhum horário e ainda tem dia pela frente: busca o próximo sozinho
      if (!E.dia && novos.length && E.ate < fim) return carregarDias(maisDias(E.ate, 1));
    } catch (e) { E.falhouDias = true; }
    E.ocupada = false; desenhar();
    const escolhido = $('.dias button.on', pagina);
    if (escolhido && escolhido.scrollIntoView) escolhido.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /* ---------- ações ---------- */
  function escolherServico(id) {
    const s = E.clinica.servicos.find((x) => x.id === id); if (!s) return;
    Object.assign(E, { servico: s, prof: '', dia: '', hora: '', dias: [], ate: '' });
    rascunho({ servico: s.id, prof: '', dia: '', hora: '' });
    if (profsDo(s).length > 1) return ir('prof');
    ir('hora'); carregarDias(E.clinica.hoje);
  }
  // mostra o erro sem redesenhar a tela, pra ela não perder o que já digitou
  function erroNoLugar(form, texto, campo) {
    let p = $('.erro', form);
    if (!p) { p = document.createElement('p'); p.className = 'erro'; p.setAttribute('role', 'alert'); form.insertBefore(p, $('.cp', form)); }
    p.textContent = texto;
    if (campo) campo.focus();
  }
  // pedido gravado: guarda o código, monta a tela com a própria resposta e esquece o rascunho
  function pedidoFeito(r, nome, fone) {
    guardar(r.codigo, r.inicio);
    fixo.por('estetiz.pendente.' + slug, null);
    if (nome) fixo.por('estetiz.eu', { nome, telefone: fone });
    sessao.por('estetiz.rascunho.' + slug, null);
    const c = E.clinica;
    E.codigo = r.codigo; E.recem = true; E.mudou = ''; E.ocupada = false;
    E.reserva = { status: 'aconfirmar', aceito: false, passou: false, podeCancelar: true, canceladoPor: '', inicio: r.inicio, duracao: r.duracao, servico: r.servico, profissional: r.profissional,
      slug, aviso: c.aviso, fuso: c.fuso, cancelaAteHoras: c.cancelaAteHoras, clinica: { nome: c.nome, telefone: c.telefone, whatsapp: c.whatsapp, endereco: c.endereco } };
    mostrarReserva();
  }
  async function confirmar(form) {
    if (E.ocupada) return;
    const nome = form.nome.value.trim().replace(/\s+/g, ' '), fone = digitos(form.telefone.value), botao = $('button.pri', form);
    if (nome.length < 2) return erroNoLugar(form, 'Escreva seu nome e sobrenome.', form.nome);
    if (fone.length < 10) return erroNoLugar(form, 'Escreva seu WhatsApp com DDD.', form.telefone);
    E.ocupada = true; botao.disabled = true; botao.textContent = 'Enviando…';
    // o código nasce aqui e fica guardado antes do envio: se a resposta se perder, a página consegue achar o pedido
    const pend = fixo.ler('estetiz.pendente.' + slug, null), chave = [E.servico.id, E.prof, E.dia, E.hora, fone].join('|');
    const codigo = pend && pend.k === chave && CODIGO.test(pend.c) ? pend.c : novoCodigo();
    fixo.por('estetiz.pendente.' + slug, { c: codigo, k: chave });
    const args = { p_slug: slug, p_servico: E.servico.id, p_prof: E.prof, p_inicio: `${E.dia}T${E.hora}`, p_nome: nome, p_telefone: fone, p_obs: form.obs.value, p_armadilha: form.pagina_da_empresa.value, p_origem: canal, p_codigo: codigo };
    let r = null;
    for (let vez = 0; vez < 3 && !r; vez += 1) {
      try {
        r = await rpc('est_pub_agendar', args);
        if (r && r.motivo === 'tente') { r = null; await new Promise((ok) => setTimeout(ok, 700)); } // muita gente no mesmo dia: repete sozinho
      } catch (e) {
        // sem resposta não quer dizer que não gravou: confere pelo código antes de dizer que falhou
        try { const ja = await rpc('est_pub_reserva', { p_codigo: codigo }, 8000); if (ja && ja.inicio) r = { ok: true, codigo, inicio: ja.inicio, duracao: ja.duracao, servico: ja.servico, profissional: ja.profissional }; else r = { ok: false, rede: !e.banco, banco: !!e.banco }; } catch (x) { r = { ok: false, rede: true }; }
      }
    }
    E.ocupada = false;
    if (r && r.ok) return pedidoFeito(r, nome, fone);
    botao.disabled = false; botao.textContent = 'Pedir este horário';
    if (r && r.motivo === 'ocupado') {
      fixo.por('estetiz.pendente.' + slug, null);
      Object.assign(E, { hora: '', dias: [], dia: '', ate: '', passo: 'hora' }); E.fundo = Math.max(0, E.fundo - 1);
      aposVoltar = async () => { await carregarDias(E.clinica.hoje); E.erro = MOTIVOS.ocupado; desenhar(true); };
      return history.back();
    }
    if (r && r.motivo === 'fechado') { E.clinica = Object.assign({}, E.clinica, { ligado: false }); E.passo = 'fora'; return desenhar(true); }
    const c = E.clinica, w = digitos(c.whatsapp);
    erroNoLugar(form, !r ? 'Muita gente pedindo horário agora. Toque de novo em instantes.' : r.rede ? 'Sem conexão agora. Confira a internet e toque de novo: seu pedido não se repete.' : r.banco || !MOTIVOS[r.motivo] ? 'Não deu pra marcar agora. Tente de novo ou chame a clínica.' : MOTIVOS[r.motivo]);
    if (r && r.motivo === 'limite' && w.length === 11 && !$('[data-zap]', form)) botao.insertAdjacentHTML('afterend', `<a class="bt" data-zap href="https://wa.me/55${w}?text=${encodeURIComponent('Oi! Quero marcar ' + E.servico.nome + ', ' + diaLongo(E.dia) + ' às ' + E.hora + '.')}" target="_blank" rel="noopener noreferrer">Chamar a clínica no WhatsApp</a>`);
  }
  async function cancelar() {
    E.ocupada = true; desenhar();
    let r = null;
    try { r = await rpc('est_pub_cancelar', { p_codigo: E.codigo }); } catch (e) { r = { ok: false, rede: true }; }
    E.ocupada = false; E.cancelando = false;
    if (r && r.ok) { esquecer(E.codigo); E.recem = false; return abrirReserva(E.codigo); }
    E.erro = r && r.rede ? 'Sem conexão agora. Confira a internet e tente de novo.' : r && r.motivo === 'tarde' ? 'Já passou do prazo pra cancelar por aqui. Chame a clínica.' : 'Não deu pra cancelar agora. Tente de novo ou chame a clínica.';
    desenhar();
  }
  // abre um horário pelo código (veio no endereço ou está guardado neste aparelho)
  async function abrirReserva(codigo) {
    try {
      const r = await rpc('est_pub_reserva', { p_codigo: codigo });
      if (!r) { esquecer(codigo); return false; }
      if (r.slug) slug = r.slug;
      const antes = meus().find((x) => x.c === codigo);
      E.mudou = antes && antes.i && r.inicio && antes.i !== r.inicio ? antes.i : '';
      const vivo = ['aconfirmar', 'confirmado'].includes(r.status) && !r.passou;
      if (vivo) guardar(codigo, r.inicio); else esquecer(codigo);
      E.reserva = r; E.codigo = codigo; E.cancelando = false;
      mostrarReserva();
      return true;
    } catch (e) { E.passo = 'fora'; E.erro = 'Sem conexão agora. Confira a internet e tente de novo.'; desenhar(true); return true; }
  }
  // horários que ela já pediu por aqui e continuam de pé: viram a faixa do topo
  async function carregarMeus() {
    const pend = fixo.ler('estetiz.pendente.' + slug, null), lista = meus().map((x) => x.c);
    if (pend && CODIGO.test(pend.c) && !lista.includes(pend.c)) lista.unshift(pend.c); // pedido cuja resposta se perdeu
    const vivos = [];
    for (const c of lista.slice(0, 5)) {
      try {
        const r = await rpc('est_pub_reserva', { p_codigo: c }, 8000);
        if (r && ['aconfirmar', 'confirmado'].includes(r.status) && !r.passou) { guardar(c, (meus().find((x) => x.c === c) || {}).i || r.inicio); vivos.push({ codigo: c, servico: r.servico, inicio: r.inicio }); } else esquecer(c);
      } catch (e) { /* sem internet agora: só não mostra o lembrete */ }
    }
    if (pend) fixo.por('estetiz.pendente.' + slug, null);
    E.meus = vivos.sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
  }
  async function abrir() {
    // o código que veio no endereço sai da barra na hora, pra não ir junto se ela compartilhar a página
    if (doEndereco) { history.replaceState(null, '', location.pathname + location.search); if (await abrirReserva(doEndereco)) return; }
    // recarregou a página em cima da tela do horário: continua nela
    else if (history.state && CODIGO.test(history.state.c || '') && await abrirReserva(history.state.c)) return;
    if (!slug) { E.passo = 'fora'; return desenhar(true); }
    try {
      const c = await rpc('est_pub_clinica', { p_slug: slug });
      E.clinica = c;
      if (!c || !c.ligado || !c.servicos.length) { E.passo = 'fora'; return desenhar(true); }
      await carregarMeus();
      history.replaceState({ passo: 'servico' }, '');
      E.passo = 'servico';
      // retoma o que ela já tinha escolhido, se o aplicativo recarregou a página no meio
      const r = rascunho(), s = c.servicos.find((x) => x.id === r.servico);
      if (s) { E.servico = s; E.prof = s.profs.includes(r.prof) ? r.prof : ''; }
      desenhar();
    } catch (e) { E.passo = 'fora'; E.erro = e.banco ? 'O agendamento está fora do ar agora. Tente de novo daqui a pouco.' : 'Sem conexão agora. Confira a internet e tente de novo.'; desenhar(true); }
  }

  pagina.addEventListener('click', (e) => {
    const t = e.target, pega = (s) => t.closest(s);
    if (pega('[data-recarregar]')) return location.reload();
    if (pega('[data-novo]')) { history.replaceState(null, '', base()); return location.reload(); }
    if (pega('[data-voltar]')) return history.back();
    if (pega('[data-de-novo]')) return carregarDias(E.dias.length ? maisDias(E.ate, 1) : E.clinica.hoje);
    const v = pega('[data-ver]'); if (v) return abrirReserva(v.dataset.ver);
    if (pega('[data-guardar]')) {
      const link = linkDoHorario(E.codigo), dados = { title: 'Meu horário', text: `Meu horário na ${E.reserva.clinica.nome}`, url: link };
      const copia = () => (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject(new Error('sem área de transferência'))).then(() => { t.textContent = 'Link copiado'; }, () => { prompt('Copie o link do seu horário:', link); });
      return navigator.share ? navigator.share(dados).catch(copia) : copia();
    }
    const c = pega('[data-cancelar]');
    if (c) { if (c.dataset.cancelar === 'sim') return cancelar(); E.cancelando = c.dataset.cancelar === 'perguntar'; return desenhar(); }
    const s = pega('[data-servico]'); if (s) return escolherServico(s.dataset.servico);
    const p = pega('[data-prof]'); if (p) { Object.assign(E, { prof: p.dataset.prof, dia: '', hora: '', dias: [], ate: '' }); rascunho({ prof: E.prof }); ir('hora'); return carregarDias(E.clinica.hoje); }
    const d = pega('[data-dia]'); if (d && !d.disabled) { E.dia = d.dataset.dia; E.erro = ''; return desenhar(); }
    if (pega('[data-mais]')) return carregarDias(maisDias(E.ate, 1));
    const h = pega('[data-hora]'); if (h) { E.hora = h.dataset.hora; return ir('dados'); }
  });
  pagina.addEventListener('submit', (e) => { if (e.target.dataset.form === 'dados') { e.preventDefault(); confirmar(e.target); } });
  pagina.addEventListener('input', (e) => {
    const c = e.target;
    if (c.name === 'telefone') { const fim = c.selectionStart === c.value.length; c.value = mascara(c.value); if (fim) c.setSelectionRange(c.value.length, c.value.length); }
    if (['nome', 'telefone', 'obs'].includes(c.name)) rascunho({ [c.name]: c.name === 'telefone' ? digitos(c.value) : c.value });
  });
  // o link do horário aberto na mesma aba só troca o final do endereço: recarrega pra ele valer
  window.addEventListener('hashchange', () => { if (/r=[0-9a-f]{32}/.test(location.hash)) location.reload(); });
  abrir();
})();
