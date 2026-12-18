// Pedidos de horário que chegam pelo link de agendamento: aceitar (ligando a uma ficha), recusar, avisar e dar baixa em cancelamento.
// O banco só guarda o pedido com o nome e o WhatsApp que a pessoa escreveu. Quem decide de quem é a ficha é a recepção, aqui.
(function () {
  const A = window.App, { esc, ic } = A;
  const CANAL = { instagram: 'Instagram', google: 'Google', anuncio: 'Anúncio', whatsapp: 'WhatsApp', indicacao: 'Indicação' };
  const primeiro = (nome) => String(nome || '').trim().split(/\s+/)[0].slice(0, 20);
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const mesmoNome = (a, b) => semAcento(primeiro(a)) === semAcento(primeiro(b));

  // mensagens prontas pro WhatsApp. É o mesmo botão de sempre: abre a conversa com o texto escrito, quem envia é a recepção.
  const FALAS = {
    aceitar: (a) => `Oi, ${primeiro(a.nomeInformado)}! Aqui é da ${A.db.clinica.nome}. Recebemos seu pedido pelo link e está confirmado: ${A.servico(a.servicoId).nome}, ${A.quando(a.inicio)}, com ${A.prof(a.profId).nome}. Qualquer coisa é só chamar.`,
    recusar: (a) => `Oi, ${primeiro(a.nomeInformado)}! Aqui é da ${A.db.clinica.nome}. Não vamos conseguir te atender ${A.quando(a.inicio)}. Quer que eu veja outro horário pra você?`,
    perguntar: (a) => `Oi! Aqui é da ${A.db.clinica.nome}. Recebemos pelo link um pedido de ${A.servico(a.servicoId).nome.toLowerCase()} ${A.quando(a.inicio)} neste número. Foi você?`,
    cancelou: (a) => `Oi, ${primeiro(A.quem(a).nome)}! Vi que você cancelou o horário de ${A.quando(a.inicio)}. Quer que eu veja outro dia pra você?`,
  };
  A.zapPedido = (a, tipo) => A.zap(A.quem(a).telefone, FALAS[tipo](a));

  // o que a recepção precisa saber antes de aceitar
  A.selosPedido = (a) => {
    const fichas = A.fichasDoTelefone(a.telefoneInformado), s = A.servico(a.servicoId);
    const jaVeio = fichas.some((c) => A.atendimentos(c.id).some((x) => x.status === 'finalizado'));
    return (fichas.length ? '' : A.chip('primeira vez', 'azul')) + (s.link === 'clientes' && !jaVeio ? A.chip('serviço só pra quem já veio', 'ambar') : '')
      + (fichas.length && !fichas.some((c) => mesmoNome(c.nome, a.nomeInformado)) ? A.chip('nome diferente da ficha', 'ambar') : '') + (CANAL[a.canal] ? A.chip('veio do ' + CANAL[a.canal]) : '');
  };

  // aceitar: liga o pedido a uma ficha (ou cria), confirma o horário e anda com o lead
  A.aceitarPedido = (a, depois) => {
    const db = A.db, s = A.servico(a.servicoId), fichas = A.fichasDoTelefone(a.telefoneInformado);
    const fim = (c, nova) => {
      Object.assign(a, { clienteId: c.id, status: 'confirmado', aceitoEm: A.agora() });
      let lead = db.leads.find((l) => l.clienteId === c.id && !['fechou', 'perdido'].includes(l.etapa));
      if (!lead && nova) {
        lead = { id: A.id(), clienteId: c.id, servicoId: a.servicoId, valor: s.preco || 0, origem: c.origem, etapa: 'novo', temperatura: 'quente', criado: A.agora(), movido: A.agora(), acao: null, semResposta: null, motivo: '', historico: [{ quando: A.agora(), texto: 'Lead criado, veio pelo link de agendamento' }] };
        db.leads.push(lead);
      }
      if (lead) {
        lead.acao = { texto: s.nome, quando: a.inicio }; lead.semResposta = null;
        const texto = `Marcou pelo link: ${s.nome}, ${A.quando(a.inicio)}`;
        if (['novo', 'conversa'].includes(lead.etapa)) A.moverLead(lead, 'avaliacao', texto); else lead.historico.push({ quando: A.agora(), texto });
      }
      A.salvar(); A.aviso(`Confirmado: ${primeiro(c.nome)}, ${A.quando(a.inicio)}`); (depois || A.redesenhar)();
    };
    const nova = () => {
      const c = { id: A.id(), nome: a.nomeInformado, telefone: a.telefoneInformado, email: '', nascimento: '', origem: CANAL[a.canal] || 'Agendamento online', classe: '', desde: A.agora(), obs: '', aceite: { texto: a.aceite || '', quando: a.criadoEm || A.agora() } };
      db.clientes.push(c); fim(c, true);
    };
    if (!fichas.length) return nova();
    if (fichas.length === 1 && mesmoNome(fichas[0].nome, a.nomeInformado)) return fim(fichas[0], false);
    // o WhatsApp bate com ficha de outro nome, ou com mais de uma: quem decide é a recepção
    A.janela({
      titulo: 'De quem é este pedido?', salvar: false,
      corpo: `<p class="txt">No link a pessoa escreveu <b>${esc(a.nomeInformado)}</b>, WhatsApp ${esc(a.telefoneInformado)}. Esse número já está no cadastro:</p>
        ${fichas.map((c) => `<button type="button" class="bt" data-ficha="${esc(c.id)}">Usar a ficha de ${esc(c.nome)}</button>`).join('')}
        <button type="button" class="bt" data-ficha="">É outra pessoa, criar ficha nova</button>`,
      aoAbrir: (form, fechar) => { form.onclick = (e) => { const b = e.target.closest('[data-ficha]'); if (!b) return; fechar(); if (b.dataset.ficha) fim(A.cliente(b.dataset.ficha), false); else nova(); }; },
    });
  };
  // recusar: o horário volta a ficar livre e a página dela mostra que a clínica cancelou
  A.recusarPedido = (a, depois) => { Object.assign(a, { status: 'cancelado', canceladoPor: 'clinica', canceladoEm: A.agora() }); A.salvar(); A.aviso('Pedido recusado. O horário voltou a ficar livre.'); (depois || A.redesenhar)(); };
  // a recepção viu o cancelamento: sai da fila e o lead volta pra conversa, sem a data vencida
  A.vistoCancelamento = (a) => {
    a.cancelVisto = A.agora();
    const lead = a.clienteId && A.db.leads.find((l) => l.clienteId === a.clienteId && l.acao && l.acao.quando === a.inicio && !['fechou', 'perdido'].includes(l.etapa));
    if (lead) { lead.acao = null; if (lead.etapa === 'avaliacao') A.moverLead(lead, 'conversa', 'Cancelou pelo link o horário de ' + A.quando(a.inicio)); else lead.historico.push({ quando: A.agora(), texto: 'Cancelou pelo link o horário de ' + A.quando(a.inicio) }); }
    A.salvar();
  };

  // janela do pedido: o que ela escreveu e as saídas (aceitar, perguntar, mudar a hora, recusar)
  A.abrirPedido = (a) => {
    const s = A.servico(a.servicoId), fichas = A.fichasDoTelefone(a.telefoneInformado);
    A.janela({
      titulo: 'Pedido pelo link', salvar: false,
      corpo: `<div><b style="font-size:17px">${esc(a.nomeInformado)}</b><br><span class="sub">WhatsApp ${esc(a.telefoneInformado)}, número ainda não conferido</span></div>
        <div class="lin" style="flex-wrap:wrap">${A.selosPedido(a)}</div>
        <div><b>${esc(s.nome)}</b> com ${esc(A.prof(a.profId).nome)}<br><span class="sub">${A.fLonga(a.inicio)}, das ${A.fHora(a.inicio)} às ${A.fHora(A.fim(a))}${a.criadoEm ? ` · pediu dia ${A.fData(a.criadoEm)} às ${A.fHora(a.criadoEm)}` : ''}</span></div>
        ${a.obs ? `<div class="nota">${ic('chat', 'p')}<span>${esc(a.obs)}</span></div>` : ''}
        ${fichas.length ? `<p class="sub">Esse WhatsApp já está na ficha de ${fichas.map((c) => esc(c.nome)).join(' e de ')}.</p>` : ''}
        <a class="bt pri" target="_blank" rel="noopener" href="${esc(A.zapPedido(a, 'aceitar'))}" data-ped="aceitar">${ic('zap', 'p')} Aceitar e avisar no WhatsApp</a>
        <div class="g2"><button type="button" class="bt" data-ped="so-aceitar">Aceitar sem avisar</button><a class="bt" target="_blank" rel="noopener" href="${esc(A.zapPedido(a, 'perguntar'))}">Perguntar se foi ela</a></div>
        <div class="g2"><button type="button" class="bt" data-ped="mudar">${ic('lapis', 'p')} Mudar o horário</button><a class="bt perigo" target="_blank" rel="noopener" href="${esc(A.zapPedido(a, 'recusar'))}" data-ped="recusar">Recusar e avisar</a></div>`,
      aoAbrir: (form, fechar) => {
        form.onclick = (e) => {
          const b = e.target.closest('[data-ped]'); if (!b) return;
          const ac = b.dataset.ped;
          // o link do WhatsApp abre sozinho; a janela fecha logo depois pra não atrapalhar a abertura
          setTimeout(() => {
            fechar();
            if (ac === 'aceitar' || ac === 'so-aceitar') A.aceitarPedido(a);
            if (ac === 'recusar') A.recusarPedido(a);
            if (ac === 'mudar') A.novoAgendamento(a, A.redesenhar);
          }, 0);
        };
      },
    });
  };
})();
