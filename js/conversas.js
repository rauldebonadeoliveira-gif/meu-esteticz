// Conversas: o histórico de cada cliente e as mensagens prontas. O envio abre o WhatsApp com o texto já escrito.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.convEstado = { sel: '' });

  A.telas.conversas = (el, resto) => {
    const db = A.db;
    if (resto[0]) E.sel = resto[0];
    const ultimas = {};
    db.mensagens.forEach((m) => { if (!ultimas[m.clienteId] || ultimas[m.clienteId].quando < m.quando) ultimas[m.clienteId] = m; });
    const lista = Object.values(ultimas).sort((a, b) => (a.quando < b.quando ? 1 : -1));
    if (!E.sel && lista.length && innerWidth > 860) E.sel = lista[0].clienteId;
    const c = E.sel ? A.cliente(E.sel) : null;
    const msgs = c ? db.mensagens.filter((m) => m.clienteId === c.id).sort((a, b) => (a.quando > b.quando ? 1 : -1)) : [];
    const lead = c ? db.leads.find((l) => l.clienteId === c.id && !['fechou', 'perdido'].includes(l.etapa)) : null;
    const prox = c ? A.proximo(c.id) : null;

    el.innerHTML = A.topo('Conversas', `<button class="bt pri" data-ac="nova">${ic('mais', 'p')} Nova conversa</button>`)
      + `<div class="nota" style="margin-bottom:12px">${ic('zap')}<span>O WhatsApp ainda não está ligado direto ao sistema. Por enquanto você registra aqui o que foi dito, e o botão de enviar abre o WhatsApp com a mensagem pronta.</span></div>
      <div class="cartao conv ${c ? 'aberta' : ''}"><div class="lista">${lista.map((m) => { const x = A.cliente(m.clienteId); return `<a href="#/conversas/${x.id}" class="${c && x.id === c.id ? 'on' : ''}">${A.avatar(x.nome)}<div class="g"><b>${esc(x.nome)}</b><span>${m.de === 'clinica' ? 'Você: ' : ''}${esc(m.texto)}</span></div>${m.de === 'cliente' ? '<em title="Esperando resposta"></em>' : ''}</a>`; }).join('') || A.vazio('Nenhuma conversa registrada.')}</div>
        <div class="fio">${c ? `<header><a class="ib" href="#/conversas" data-ac="voltar" aria-label="Voltar">${ic('esq')}</a>${A.avatar(c.nome)}<div><b>${esc(c.nome)}</b><div class="sub">${esc(c.telefone)}${lead ? ' · ' + esc((db.etapas.find((e) => e.id === lead.etapa) || {}).nome) : ''}${prox ? ' · horário ' + A.quando(prox.inicio) : ''}</div></div><span class="esp"></span>
            <button class="bt p" data-ac="agendar">${ic('agenda', 'p')} Agendar</button><a class="bt p" href="#/clientes/${c.id}">Ficha</a></header>
          <div class="fala">${msgs.map((m) => `<div class="balao ${m.de === 'clinica' ? 'eu' : ''}">${esc(m.texto)}<small>${A.fData(m.quando)} ${A.fHora(m.quando)}</small></div>`).join('') || '<span class="sub">Nenhuma mensagem ainda.</span>'}</div>
          <footer><div class="rapidas">${db.modelos.map((m) => `<button class="chip" data-modelo="${m.id}" style="border:0;cursor:pointer">${esc(m.nome)}</button>`).join('')}</div>
            <form class="escreve" data-form="msg"><input name="texto" id="ctexto" placeholder="Escreva a mensagem" autocomplete="off"><button class="bt" name="quem" value="cliente" title="Registrar o que ela respondeu">Ela disse</button><button class="bt pri" name="quem" value="clinica">${ic('zap', 'p')} Enviar</button></form></footer>` : A.vazio('Escolha uma conversa.')}</div></div>`;

    const fala = A.$('.fio .fala', el); if (fala) fala.scrollTop = fala.scrollHeight;
    el.onsubmit = (e) => {
      if (e.target.dataset.form !== 'msg') return;
      e.preventDefault();
      const texto = e.target.texto.value.trim(), de = (e.submitter && e.submitter.value) || 'clinica';
      if (!texto) return;
      db.mensagens.push({ id: A.id(), clienteId: c.id, de, texto, quando: A.agora() });
      if (lead) { lead.semResposta = de === 'clinica' ? A.agora() : null; if (lead.etapa === 'novo') A.moverLead(lead, 'conversa'); }
      A.salvar(); A.redesenhar();
      if (de === 'clinica') window.open(A.zap(c.telefone, texto), '_blank', 'noopener');
    };
    el.onclick = (e) => {
      const t = e.target;
      const m = t.closest('[data-modelo]');
      if (m) { const mod = db.modelos.find((x) => x.id === m.dataset.modelo), i = A.$('#ctexto'); i.value = A.textoModelo(mod.texto, c.id, { servico: lead ? A.servico(lead.servicoId).nome.toLowerCase() : prox ? A.servico(prox.servicoId).nome.toLowerCase() : '', quando: prox ? A.quando(prox.inicio) : '' }); return i.focus(); }
      const b = t.closest('[data-ac]'); if (!b) return;
      if (b.dataset.ac === 'voltar') { E.sel = ''; }
      if (b.dataset.ac === 'agendar') A.novoAgendamento({ clienteId: c.id, servicoId: lead ? 'av' : 'av' }, A.redesenhar);
      if (b.dataset.ac === 'nova') A.janela({
        titulo: 'Nova conversa', salvar: 'Abrir',
        corpo: `${A.campo('Cliente', A.seletorCliente())}${A.campo('WhatsApp (se for nova)', '<input name="telefone" inputmode="tel" placeholder="(21) 99999-0000">')}${A.campo('Primeira mensagem dela', '<input name="texto" placeholder="Opcional">')}`,
        aoSalvar: (f) => {
          const x = A.clientePorNome(f.clienteNome, f.telefone);
          db.mensagens.push({ id: A.id(), clienteId: x.id, de: 'cliente', texto: f.texto.trim() || 'Entrou em contato', quando: A.agora() });
          A.salvar(); E.sel = x.id; A.ir('conversas/' + x.id); A.desenhar();
        },
      });
    };
  };
})();
