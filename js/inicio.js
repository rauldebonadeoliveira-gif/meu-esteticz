// Início: o dia da clínica e a lista do que cobrar hoje.
(function () {
  const A = window.App, { esc, ic } = A;
  const demoOculto = () => { try { return localStorage.getItem('estetiz.demoOculto') === '1'; } catch (e) { return false; } };

  A.telas.inicio = (el) => {
    const db = A.db, h = A.hoje(), hoje = A.dia(h), amanha = A.dia(A.mais(h, 1)), agora = A.agora();
    const doDia = db.agendamentos.filter((a) => a.tipo === 'atendimento' && a.inicio.slice(0, 10) === hoje && a.status !== 'cancelado').sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
    const recHoje = db.lancamentos.filter((l) => l.tipo === 'receita' && l.data.slice(0, 10) === hoje).reduce((t, l) => t + l.valor, 0);
    const hora = new Date().getHours(), oi = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    const zapBtn = (c, texto) => `<a class="bt p" target="_blank" rel="noopener" href="${A.zap(c.telefone, texto)}">${ic('zap', 'p')}</a>`;

    // as filas de pendência
    const responder = db.leads.filter((l) => !['fechou', 'perdido'].includes(l.etapa) && l.etapa !== 'avaliacao' && l.acao && l.acao.quando <= amanha).sort((a, b) => (a.acao.quando > b.acao.quando ? 1 : -1));
    const orcs = db.orcamentos.filter((o) => o.status === 'aberto' && A.diasEntre(o.criado, h) >= 1).sort((a, b) => (a.criado > b.criado ? 1 : -1));
    const link = A.pelosLink(), cancelaram = A.canceladosLink(), batendo = A.batendo(), teto = A.online().ligado && link.length >= (A.online().maxPendentes || 20);
    const confirmar = db.agendamentos.filter((a) => a.tipo === 'atendimento' && a.status === 'aconfirmar' && !A.ePedido(a) && a.inicio > agora && a.inicio.slice(0, 10) <= amanha).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
    const retornos = db.clientes.map((c) => ({ c, r: A.retorno(c.id) })).filter((x) => x.r && A.data(x.r.data) <= h && !A.proximo(x.c.id)).sort((a, b) => (a.r.data > b.r.data ? 1 : -1));
    const pacotes = db.pacotes.filter((p) => p.usadas < p.total && (p.total - p.usadas <= 1 || A.diasEntre(h, p.validade) <= 30));
    const aniver = db.clientes.filter((c) => { if (!c.nascimento) return false; const n = A.data(c.nascimento), d = new Date(h.getFullYear(), n.getMonth(), n.getDate()), dif = A.diasEntre(h, d); return dif >= 0 && dif <= 7; });
    const semResp = db.leads.filter((l) => ['novo', 'conversa'].includes(l.etapa) && l.semResposta && A.diasEntre(l.semResposta, h) >= 2);

    const fila = (titulo, n, itens, vazio) => `<div class="cartao pd"><div class="lin"><h3>${titulo}</h3>${n ? A.chip(String(n), 'coral') : ''}</div>${itens || `<p class="sub" style="margin-top:8px">${vazio}</p>`}</div>`;
    const item = (titulo, sub, botoes) => `<div class="item"><div class="g"><b>${esc(titulo)}</b><span>${sub}</span></div>${botoes}</div>`;

    el.innerHTML = A.topo(db.clinica.usuario ? `${oi}, ${db.clinica.usuario}` : oi, `<span class="sub" style="font-size:15px">${A.fLonga(hoje).replace(/^./, (l) => l.toUpperCase())}</span>`)
      + (!db.clinica.demo || demoOculto() ? '' : `<div class="demo">${ic('alerta', 'p')}<span>Você está vendo a demonstração, com clientes inventadas. Nada aqui é dado de verdade.</span><button class="bt p" data-ac="zerar">Começar do zero</button><button class="ib" data-ac="some" aria-label="Fechar aviso">${ic('x', 'p')}</button></div>`)
      + `<div class="kpis"><a class="cartao kpi" href="#/agenda"><div><span>Agendados hoje</span><b>${doDia.length}</b></div>${ic('agenda')}</a>
        <a class="cartao kpi" href="#/agenda"><div><span>Falta confirmar</span><b>${confirmar.length + link.length}</b></div>${ic('relogio')}</a>
        <a class="cartao kpi" href="#/funil"><div><span>Leads pra responder</span><b>${responder.length + semResp.length}</b></div>${ic('chat')}</a>
        <a class="cartao kpi" href="#/financeiro"><div><span>Entrou hoje</span><b>${A.brl(recHoje)}</b></div>${ic('dinheiro')}</a></div>
      <div class="duas"><div class="pilha">
        ${teto ? `<div class="alerta">${ic('alerta')}<span>O link parou de aceitar pedido novo: tem ${link.length} esperando sua resposta. Aceite ou recuse pra ele voltar.</span></div>` : ''}
        ${link.length ? fila('Pedidos pelo link', link.length, link.map((a) => item(a.nomeInformado, `${esc(A.servico(a.servicoId).nome)} com ${esc(A.prof(a.profId).nome)}, ${A.quando(a.inicio)} ${A.selosPedido(a)}`,
          `<a class="bt p pri" target="_blank" rel="noopener" href="${esc(A.zapPedido(a, 'aceitar'))}" data-aceitar="${a.id}" title="Confirma o horário e abre o WhatsApp com a mensagem pronta">Aceitar e avisar</a><button class="bt p" data-ag="${a.id}">Ver</button>`)).join('')) : ''}
        ${cancelaram.length ? fila('Cancelaram pelo link', cancelaram.length, cancelaram.map((a) => { const c = A.quem(a); return item(c.nome, `${esc(A.servico(a.servicoId).nome)}, era ${A.quando(a.inicio)}${a.canceladoEm ? ` · cancelou ${A.ha(a.canceladoEm)}` : ''}`,
          `<a class="bt p" target="_blank" rel="noopener" href="${esc(A.zapPedido(a, 'cancelou'))}">${ic('zap', 'p')}</a><button class="bt p" data-visto="${a.id}">Visto</button>`); }).join('')) : ''}
        ${batendo.length ? fila('Horários batendo', batendo.length, batendo.map(([a, b]) => item(`${A.quem(a).nome.split(' ')[0]} e ${A.quem(b).nome.split(' ')[0]}`, `${esc(A.prof(a.profId).nome)}, ${A.quando(a.inicio)} e ${A.fHora(b.inicio)}`, `<button class="bt p" data-ir-dia="${a.inicio.slice(0, 10)}">Ver na agenda</button>`)).join('')) : ''}
        <div class="cartao pd"><div class="lin"><h3>Agenda de hoje</h3><span class="esp"></span><a class="bt p" href="#/agenda">Abrir a agenda</a></div>
          ${doDia.map((a) => { const c = A.quem(a), st = A.ePedido(a) ? { nome: 'Pedido pelo link', cor: 'coral' } : A.STATUS[a.status], al = A.alertas(c.id); return `<div class="item" data-ag="${a.id}" style="cursor:pointer"><b style="width:48px">${A.fHora(a.inicio)}</b><div class="g"><b>${esc(c.nome)}${al.length ? ' ' + A.chip('alerta', 'vermelho') : ''}</b><span>${esc(A.servico(a.servicoId).nome)} com ${esc(A.prof(a.profId).nome)}</span></div>${A.chip(st.nome, st.cor)}</div>`; }).join('') || '<p class="sub" style="margin-top:8px">Ninguém agendado pra hoje.</p>'}</div>
        ${fila('Confirmar horário', confirmar.length, confirmar.map((a) => { const c = A.cliente(a.clienteId); return item(c.nome, `${esc(A.servico(a.servicoId).nome)}, ${A.quando(a.inicio)}`, zapBtn(c, A.textoModelo(db.modelos[0].texto, c.id, { servico: A.servico(a.servicoId).nome.toLowerCase(), quando: A.quando(a.inicio) })) + `<button class="bt p" data-confirma="${a.id}">Confirmou</button>`); }).join(''), 'Tudo confirmado pra hoje e amanhã.')}
      </div><div class="pilha">
        ${fila('Responder hoje', responder.length + semResp.length, [...responder.map((l) => { const c = A.cliente(l.clienteId); return item(c.nome, `${esc(A.servico(l.servicoId).nome)} · ${A.quando(l.acao.quando)}`, `<button class="bt p" data-lead="${l.id}">Abrir</button>`); }), ...semResp.map((l) => { const c = A.cliente(l.clienteId); return item(c.nome, `${esc(A.servico(l.servicoId).nome)} · sem resposta ${A.ha(l.semResposta)}`, `<button class="bt p" data-lead="${l.id}">Abrir</button>`); })].join(''), 'Nenhum lead esperando você.')}
        ${fila('Orçamento sem resposta', orcs.length, orcs.map((o) => { const c = A.cliente(o.clienteId); return item(c.nome, `${A.brl(A.totalOrc(o))} · enviado ${A.ha(o.criado)}`, zapBtn(c, A.textoModelo(db.modelos[1].texto, c.id, { servico: A.servico(o.itens[0].servicoId).nome.toLowerCase() }))); }).join(''), 'Nenhum orçamento parado.')}
        ${fila('Hora do retorno', retornos.length, retornos.slice(0, 6).map((x) => item(x.c.nome, `${esc(A.servico(x.r.servicoId).nome)} · venceu ${A.ha(x.r.data)}`, zapBtn(x.c, A.textoModelo(db.modelos[2].texto, x.c.id, { servico: A.servico(x.r.servicoId).nome.toLowerCase() })) + `<button class="bt p" data-agendar="${x.c.id}" data-serv="${x.r.servicoId}">Agendar</button>`)).join(''), 'Ninguém com retorno vencido.')}
        ${pacotes.length ? fila('Pacote acabando', pacotes.length, pacotes.map((p) => { const c = A.cliente(p.clienteId); return item(c.nome, `${esc(p.nome)} · ${p.usadas} de ${p.total} sessões`, `<a class="bt p" href="#/clientes/${c.id}">Ficha</a>`); }).join('')) : ''}
        ${aniver.length ? fila('Aniversário na semana', aniver.length, aniver.map((c) => item(c.nome, `dia ${A.fData(c.nascimento.slice(0, 4) === '' ? c.nascimento : `${h.getFullYear()}-${c.nascimento.slice(5)}`)}`, zapBtn(c, A.textoModelo(db.modelos[4].texto, c.id)))).join('')) : ''}
      </div></div>`;

    el.onclick = (e) => {
      const t = e.target, achar = (id) => db.agendamentos.find((a) => a.id === id);
      // "Aceitar e avisar" é um link: o WhatsApp abre sozinho e aqui o pedido é aceito
      const ac = t.closest('[data-aceitar]'); if (ac) { const a = achar(ac.dataset.aceitar); return setTimeout(() => a && A.aceitarPedido(a), 0); }
      if (t.closest('a')) return;
      const vi = t.closest('[data-visto]'); if (vi) { A.vistoCancelamento(achar(vi.dataset.visto)); return A.redesenhar(); }
      const dd = t.closest('[data-ir-dia]'); if (dd) { A.agenda.dia = dd.dataset.irDia; A.agenda.visao = 'dia'; return A.ir('agenda'); }
      const cf = t.closest('[data-confirma]');
      if (cf) { db.agendamentos.find((a) => a.id === cf.dataset.confirma).status = 'confirmado'; A.salvar(); return A.redesenhar(); }
      const ag = t.closest('[data-ag]'); if (ag) return A.abrirAgendamento(ag.dataset.ag);
      const ld = t.closest('[data-lead]'); if (ld) { A.funil.sel = ld.dataset.lead; return A.ir('funil'); }
      const an = t.closest('[data-agendar]'); if (an) return A.novoAgendamento({ clienteId: an.dataset.agendar, servicoId: an.dataset.serv }, A.redesenhar);
      const b = t.closest('[data-ac]'); if (!b) return;
      if (b.dataset.ac === 'some') { try { localStorage.setItem('estetiz.demoOculto', '1'); } catch (x) { /* segue */ } A.redesenhar(); }
      if (b.dataset.ac === 'zerar') A.confirmar('Começar do zero', 'As clientes, a agenda e o financeiro da demonstração somem. Profissionais, serviços e mensagens prontas ficam pra você ajustar.', 'Apagar a demonstração', () => { A.zerar(); A.desenhar(); A.aviso('Pronto. O sistema está vazio, é só começar.'); });
    };
  };
})();
