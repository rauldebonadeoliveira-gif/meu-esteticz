// Funil de vendas: do primeiro contato até fechar. Colunas de arrastar e, ao lado, a conversa e o próximo passo.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.funil = { sel: '', busca: '', periodo: '30', perdidos: false });

  const noPeriodo = (quando) => {
    if (!quando || E.periodo === 'tudo') return true;
    const d = A.data(quando), h = A.hoje();
    return A.diasEntre(d, h) <= Number(E.periodo);
  };
  const linhaAcao = (l) => {
    if (l.etapa === 'fechou') return `<div class="a">Fechado em ${A.fData(l.fechadoEm || l.movido)}</div>`;
    if (l.etapa === 'perdido') return `<div class="a">${esc(l.motivo || 'Perdido')}</div>`;
    if (l.acao) return `<div class="a">${l.etapa === 'avaliacao' ? 'Avaliação' : 'Próxima ação'}: <b>${A.quando(l.acao.quando)}</b></div>`;
    if (l.semResposta) return `<div class="a espera">${l.etapa === 'orcamento' ? 'aguardando resposta' : 'sem resposta'} ${A.ha(l.semResposta)}</div>`;
    return '<div class="a">sem próxima ação</div>';
  };
  const cartao = (l) => {
    const c = A.cliente(l.clienteId);
    return `<button class="lead ${l.id === E.sel ? 'sel' : ''}" draggable="true" data-lead="${l.id}">
      <div class="n"><span>${esc(c.nome)}</span>${A.bolinha(l.temperatura)}</div>
      <div class="s">${esc(A.servico(l.servicoId).nome)}</div>
      <div>${A.brl(l.valor)}</div>
      <div>${A.chip(l.origem)}</div>${linhaAcao(l)}</button>`;
  };

  function painel(l) {
    const c = A.cliente(l.clienteId), s = A.servico(l.servicoId);
    const msgs = A.db.mensagens.filter((m) => m.clienteId === c.id).sort((a, b) => (a.quando > b.quando ? 1 : -1)).slice(-6);
    const orc = A.db.orcamentos.filter((o) => o.clienteId === c.id && o.status === 'aberto').sort((a, b) => (a.criado < b.criado ? 1 : -1))[0];
    const al = A.alertas(c.id);
    const fechado = ['fechou', 'perdido'].includes(l.etapa);
    return `<aside class="cartao painel">
      <div class="lin"><h2>${esc(c.nome)}</h2><span class="esp"></span>
        <button class="ib" data-ac="editar" title="Editar">${ic('lapis')}</button><button class="ib" data-ac="fechar-painel" title="Fechar">${ic('x')}</button></div>
      <div class="fone">${ic('fone', 'p')} ${esc(c.telefone || 'sem telefone')}</div>
      <div class="lin" style="flex-wrap:wrap">${A.chip(l.origem)}<button class="chip ${l.temperatura === 'quente' ? 'verde' : l.temperatura === 'morno' ? 'ambar' : ''}" data-ac="temp" title="Trocar a temperatura" style="border:0">${A.bolinha(l.temperatura)} ${l.temperatura === 'quente' ? 'Quente' : l.temperatura === 'morno' ? 'Morno' : 'Frio'}</button>
        <select class="bt p" data-mover aria-label="Etapa">${A.db.etapas.map((e) => `<option value="${e.id}" ${e.id === l.etapa ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}<option value="perdido" ${l.etapa === 'perdido' ? 'selected' : ''}>Perdido</option></select></div>
      <div>Interesse: ${esc(s.nome)} · <b>${A.brl(l.valor)}</b></div>
      ${al.length ? `<div class="alerta">${ic('alerta')}<span>Atenção: ${esc(al.join(' · '))}</span></div>` : ''}
      <div style="border-top:1px solid var(--fio);padding-top:12px" class="pilha">
        <div class="lin"><b>Conversa no WhatsApp</b><span class="esp"></span><a class="bt p" target="_blank" rel="noopener" href="${A.zap(c.telefone)}">${ic('zap', 'p')} Abrir</a></div>
        <div class="fala">${msgs.map((m) => `<div class="balao ${m.de === 'clinica' ? 'eu' : ''}">${esc(m.texto)}<small>${A.fData(m.quando)} ${A.fHora(m.quando)}</small></div>`).join('') || '<span class="sub">Nenhuma mensagem registrada.</span>'}</div>
        <form class="escreve" data-form="msg"><input name="texto" placeholder="Registrar mensagem" autocomplete="off"><select name="de" class="bt p" aria-label="Quem falou"><option value="clinica">eu</option><option value="cliente">ela</option></select><button class="bt p pri">ok</button></form>
      </div>
      <div class="nota">${ic('doc')}<span>${orc ? `Orçamento de ${A.brl(A.totalOrc(orc))} enviado ${A.ha(orc.criado)} · aguardando resposta` : l.acao ? `${esc(l.acao.texto)}: ${A.quando(l.acao.quando)}` : 'Sem orçamento em aberto'}</span></div>
      ${fechado ? '' : `<button class="bt pri cheio" data-ac="agendar">Agendar avaliação</button>
      <div class="g2"><button class="bt cor" data-ac="lembrete">Enviar lembrete</button><button class="bt" data-ac="orcamento">${orc ? 'Ver orçamento' : 'Criar orçamento'}</button></div>
      <div class="g2"><button class="bt" data-ac="ganhou">Fechou</button><button class="bt perigo" data-ac="perdeu">Perdeu</button></div>`}
      <a class="bt cheio" href="#/clientes/${c.id}">Ver a ficha completa</a>
      <details><summary class="sub" style="cursor:pointer">Histórico do lead</summary><div class="pilha" style="gap:6px;margin-top:8px">${[...l.historico].reverse().map((h) => `<div class="sub">${A.fData(h.quando)} · ${esc(h.texto)}</div>`).join('')}</div></details>
    </aside>`;
  }

  A.telas.funil = (el) => {
    const db = A.db, q = E.busca.toLowerCase();
    const bate = (l) => { const c = A.cliente(l.clienteId); return !q || c.nome.toLowerCase().includes(q) || A.soNumeros(c.telefone).includes(A.soNumeros(q) || '§'); };
    const daEtapa = (id) => db.leads.filter((l) => l.etapa === id && bate(l) && (!['fechou', 'perdido'].includes(id) || noPeriodo(l.movido))).sort((a, b) => (a.movido < b.movido ? 1 : -1));
    const h = A.hoje();
    const soma = (ls) => ls.reduce((t, l) => t + l.valor, 0);
    const fechados = db.leads.filter((l) => l.etapa === 'fechou' && noPeriodo(l.fechadoEm));
    // compara com o período de mesmo tamanho logo antes
    const n = Number(E.periodo), anteriores = db.leads.filter((l) => l.etapa === 'fechou' && l.fechadoEm && A.diasEntre(l.fechadoEm, h) > n && A.diasEntre(l.fechadoEm, h) <= n * 2);
    const delta = n && soma(anteriores) ? Math.round((soma(fechados) / soma(anteriores) - 1) * 100) : null;
    const colunas = db.etapas.map((e) => ({ e, ls: daEtapa(e.id) }));
    if (E.perdidos) colunas.push({ e: { id: 'perdido', nome: 'Perdidos' }, ls: daEtapa('perdido') });
    const sel = db.leads.find((l) => l.id === E.sel);

    el.innerHTML = A.topo('Funil de vendas', `<label class="busca">${ic('busca', 'p')}<input id="fbusca" placeholder="Buscar cliente ou telefone" value="${esc(E.busca)}"></label>
        <select class="bt" id="fper" aria-label="Período"><option value="30" ${E.periodo === '30' ? 'selected' : ''}>Últimos 30 dias</option><option value="90" ${E.periodo === '90' ? 'selected' : ''}>Últimos 90 dias</option><option value="tudo" ${E.periodo === 'tudo' ? 'selected' : ''}>Tudo</option></select>
        <button class="bt ${E.perdidos ? 'cor' : ''}" data-ac="perdidos">Perdidos</button>
        <button class="bt pri" data-ac="novo">${ic('mais', 'p')} Novo lead</button>`)
      + `<div class="kpis">
        <div class="cartao kpi"><div><span>Leads novos</span><b>${db.leads.filter((l) => noPeriodo(l.criado)).length}</b></div>${ic('pessoa')}</div>
        <div class="cartao kpi"><div><span>Avaliações marcadas</span><b>${db.leads.filter((l) => l.etapa === 'avaliacao').length}</b></div>${ic('agenda')}</div>
        <div class="cartao kpi"><div><span>Orçamentos em aberto</span><b>${A.brl(soma(db.leads.filter((l) => l.etapa === 'orcamento')))}</b></div>${ic('doc')}</div>
        <div class="cartao kpi"><div><span>Fechado ${E.periodo === 'tudo' ? 'no total' : 'em ' + E.periodo + ' dias'}</span><b>${A.brl(soma(fechados))}</b></div>${delta === null ? ic('sobe') : `<small class="${delta < 0 ? 'cai' : ''}">${delta > 0 ? '+' : ''}${delta}%</small>`}</div>
      </div>
      <div class="funil ${sel ? '' : 'sem'}"><div class="quadro">${colunas.map(({ e, ls }) => `<section class="col" data-etapa="${e.id}">
          <header><b>${esc(e.nome)}</b><span>${ls.length}${['orcamento', 'fechou'].includes(e.id) && ls.length ? ' · ' + A.brl(soma(ls)) : ''}</span></header>
          ${ls.map(cartao).join('') || '<span class="sub" style="padding:6px">Nada aqui.</span>'}</section>`).join('')}</div>${sel ? painel(sel) : ''}</div>`;

    el.oninput = (e) => { if (e.target.id === 'fbusca') { E.busca = e.target.value; const p = e.target.selectionStart; A.desenhar(); const n = A.$('#fbusca'); n.focus(); n.setSelectionRange(p, p); } };
    el.onchange = (e) => {
      if (e.target.id === 'fper') { E.periodo = e.target.value; A.desenhar(); }
      if (e.target.matches('[data-mover]') && sel) mudarEtapa(sel, e.target.value);
    };
    el.onsubmit = (e) => {
      if (e.target.dataset.form !== 'msg' || !sel) return;
      e.preventDefault();
      const f = new FormData(e.target), texto = String(f.get('texto')).trim();
      if (!texto) return;
      A.db.mensagens.push({ id: A.id(), clienteId: sel.clienteId, de: f.get('de'), texto, quando: A.agora() });
      sel.semResposta = f.get('de') === 'clinica' ? A.agora() : null;
      if (sel.etapa === 'novo') A.moverLead(sel, 'conversa');
      A.salvar(); A.redesenhar();
    };
    el.onclick = (e) => {
      const cart = e.target.closest('[data-lead]');
      if (cart) { E.sel = cart.dataset.lead === E.sel ? '' : cart.dataset.lead; return A.redesenhar(); }
      const b = e.target.closest('[data-ac]');
      if (!b) return;
      const ac = b.dataset.ac;
      if (ac === 'novo') return A.novoLead();
      if (ac === 'perdidos') { E.perdidos = !E.perdidos; return A.desenhar(); }
      if (!sel) return;
      const c = A.cliente(sel.clienteId), s = A.servico(sel.servicoId);
      if (ac === 'fechar-painel') { E.sel = ''; A.redesenhar(); }
      if (ac === 'temp') { sel.temperatura = { frio: 'morno', morno: 'quente', quente: 'frio' }[sel.temperatura]; A.salvar(); A.redesenhar(); }
      if (ac === 'editar') A.novoLead(sel);
      if (ac === 'agendar') A.novoAgendamento({ clienteId: c.id, servicoId: 'av' }, (ag) => {
        sel.acao = { texto: 'Avaliação', quando: ag.inicio }; sel.semResposta = null;
        if (['novo', 'conversa'].includes(sel.etapa)) A.moverLead(sel, 'avaliacao', 'Avaliação marcada para ' + A.quando(ag.inicio));
        A.salvar(); A.redesenhar();
      });
      if (ac === 'lembrete') {
        const texto = A.textoModelo(A.db.modelos[1].texto, c.id, { servico: s.nome.toLowerCase() });
        A.db.mensagens.push({ id: A.id(), clienteId: c.id, de: 'clinica', texto, quando: A.agora() });
        sel.semResposta = A.agora(); sel.historico.push({ quando: A.agora(), texto: 'Lembrete enviado' });
        A.salvar(); A.redesenhar(); window.open(A.zap(c.telefone, texto), '_blank', 'noopener');
      }
      if (ac === 'orcamento') {
        const aberto = A.db.orcamentos.find((o) => o.clienteId === c.id && o.status === 'aberto');
        A.novoOrcamento(aberto || { clienteId: c.id, itens: [{ servicoId: s.id, qtd: 1, preco: sel.valor }] }, () => {
          if (['novo', 'conversa', 'avaliacao'].includes(sel.etapa)) A.moverLead(sel, 'orcamento', 'Orçamento enviado');
          sel.acao = null; sel.semResposta = A.agora(); A.salvar(); A.redesenhar();
        });
      }
      if (ac === 'ganhou') mudarEtapa(sel, 'fechou');
      if (ac === 'perdeu') mudarEtapa(sel, 'perdido');
    };

    // arrastar o cartão de uma coluna pra outra
    el.ondragstart = (e) => { const c = e.target.closest('[data-lead]'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.lead); e.dataTransfer.effectAllowed = 'move'; c.classList.add('arrastando'); };
    el.ondragend = () => A.$$('.arrastando,.alvo', el).forEach((x) => x.classList.remove('arrastando', 'alvo'));
    el.ondragover = (e) => { const col = e.target.closest('.col'); if (!col) return; e.preventDefault(); A.$$('.col.alvo', el).forEach((x) => x !== col && x.classList.remove('alvo')); col.classList.add('alvo'); };
    el.ondrop = (e) => {
      const col = e.target.closest('.col'); if (!col) return;
      e.preventDefault();
      const l = A.db.leads.find((x) => x.id === e.dataTransfer.getData('text/plain'));
      if (l) mudarEtapa(l, col.dataset.etapa);
    };
  };

  // fechar e perder pedem um dado a mais antes de mover
  function mudarEtapa(l, etapa) {
    if (l.etapa === etapa) return A.redesenhar();
    const c = A.cliente(l.clienteId);
    if (etapa === 'fechou') {
      return A.janela({
        titulo: 'Fechou com ' + c.nome.split(' ')[0], salvar: 'Registrar a venda',
        corpo: `<div class="g2">${A.campo('Valor recebido', `<input name="valor" type="number" min="0" step="0.01" required data-nome="valor" value="${l.valor}">`)}
          ${A.campo('Forma de pagamento', `<select name="forma">${A.opcoesTexto(A.FORMAS)}</select>`)}</div>
          <p class="sub">A venda entra no financeiro de hoje e a cliente passa a aparecer como cliente A.</p>`,
        aoSalvar: (f) => {
          l.valor = Number(f.valor); l.acao = null; l.semResposta = null;
          A.moverLead(l, 'fechou', 'Fechou por ' + A.brl(l.valor));
          A.db.lancamentos.push({ id: A.id(), tipo: 'receita', descricao: A.servico(l.servicoId).nome, valor: l.valor, forma: f.forma, data: A.agora(), clienteId: c.id, categoria: 'Atendimento' });
          if (!c.classe) c.classe = 'A';
          const o = A.db.orcamentos.find((x) => x.clienteId === c.id && x.status === 'aberto'); if (o) o.status = 'aprovado';
          A.salvar(); A.redesenhar(); A.aviso('Venda registrada');
        },
      });
    }
    if (etapa === 'perdido') {
      return A.janela({
        titulo: 'Por que não fechou?', salvar: 'Marcar como perdido',
        corpo: A.campo('Motivo', `<select name="motivo">${A.opcoesTexto(A.MOTIVOS)}</select>`) + '<p class="sub">O motivo aparece no relatório, pra você ver onde o funil vaza.</p>',
        aoSalvar: (f) => {
          l.motivo = f.motivo; l.acao = null;
          A.moverLead(l, 'perdido', 'Perdido: ' + f.motivo);
          const o = A.db.orcamentos.find((x) => x.clienteId === c.id && x.status === 'aberto'); if (o) { o.status = 'reprovado'; o.motivo = f.motivo; }
          A.salvar(); A.redesenhar();
        },
      });
    }
    A.moverLead(l, etapa); A.redesenhar();
  }

  A.novoLead = (l) => {
    const c = l ? A.cliente(l.clienteId) : null;
    A.janela({
      titulo: l ? 'Editar lead' : 'Novo lead',
      extra: l ? '<button type="button" class="bt perigo" data-apagar>Excluir</button>' : '',
      corpo: `<div class="g2">${A.campo('Nome', l ? `<input name="clienteNome" required data-nome="nome" value="${esc(c.nome)}">` : A.seletorCliente())}
        ${A.campo('WhatsApp', `<input name="telefone" inputmode="tel" placeholder="(21) 99999-0000" value="${esc(c ? c.telefone : '')}">`)}</div>
        <div class="g2">${A.campo('Interesse', `<select name="servicoId">${A.opcoes(A.db.servicos.filter((s) => s.preco), l ? l.servicoId : '')}</select>`)}
        ${A.campo('Valor estimado', `<input name="valor" type="number" min="0" step="0.01" value="${l ? l.valor : ''}" placeholder="preço do serviço">`)}</div>
        <div class="g2">${A.campo('De onde veio', `<select name="origem">${A.opcoesTexto(A.ORIGENS, l ? l.origem : '')}</select>`)}
        ${A.campo('Temperatura', `<select name="temperatura"><option value="quente" ${l && l.temperatura === 'quente' ? 'selected' : ''}>Quente</option><option value="morno" ${!l || l.temperatura === 'morno' ? 'selected' : ''}>Morno</option><option value="frio" ${l && l.temperatura === 'frio' ? 'selected' : ''}>Frio</option></select>`)}</div>`,
      aoAbrir: (form, fechar) => {
        const ap = A.$('[data-apagar]', form);
        if (ap) ap.onclick = () => { A.db.leads = A.db.leads.filter((x) => x.id !== l.id); E.sel = ''; A.salvar(); fechar(); A.redesenhar(); };
      },
      aoSalvar: (f) => {
        const valor = Number(f.valor) || A.servico(f.servicoId).preco;
        if (l) {
          c.nome = f.clienteNome.trim(); c.telefone = f.telefone;
          Object.assign(l, { servicoId: f.servicoId, valor, origem: f.origem, temperatura: f.temperatura });
        } else {
          const cli = A.clientePorNome(f.clienteNome, f.telefone, f.origem);
          const novo = { id: A.id(), clienteId: cli.id, servicoId: f.servicoId, valor, origem: f.origem, etapa: 'novo', temperatura: f.temperatura, criado: A.agora(), movido: A.agora(), acao: null, semResposta: null, motivo: '', historico: [{ quando: A.agora(), texto: 'Lead criado, veio por ' + f.origem }] };
          A.db.leads.push(novo); E.sel = novo.id;
        }
        A.salvar(); A.redesenhar();
      },
    });
  };
})();
