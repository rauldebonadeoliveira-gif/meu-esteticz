// Orçamentos: montar, mandar no WhatsApp, aprovar (vira pacote e venda) ou reprovar com motivo.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.orcEstado = { filtro: 'aberto' });
  const ROT = { aberto: ['Aguardando', 'ambar'], aprovado: ['Aprovado', 'verde'], reprovado: ['Reprovado', 'vermelho'] };

  const textoZap = (o) => {
    const c = A.cliente(o.clienteId);
    return `Oi, ${c.nome.split(' ')[0]}! Segue seu orçamento na ${A.db.clinica.nome}:\n` + o.itens.map((i) => `• ${A.servico(i.servicoId).nome}${i.qtd > 1 ? ` (${i.qtd} sessões)` : ''}: ${A.brl(i.qtd * i.preco)}`).join('\n')
      + (o.desconto ? `\nDesconto: ${A.brl(o.desconto)}` : '') + `\nTotal: ${A.brl(A.totalOrc(o))}\nVálido até ${A.fData(o.validade)}.` + (o.obs ? `\n${o.obs}` : '');
  };

  A.novoOrcamento = (pre = {}, depois) => {
    const db = A.db, edita = pre.id ? pre : null;
    const itens = (pre.itens && pre.itens.length ? pre.itens : [{ servicoId: 'tox', qtd: 1, preco: A.servico('tox').preco }]).map((i) => Object.assign({}, i));
    const linhas = () => itens.map((i, n) => `<tr><td><select class="cx" data-i="${n}" data-k="servicoId">${A.opcoes(db.servicos.filter((s) => s.preco), i.servicoId)}</select></td>
      <td><input class="cx" type="number" min="1" data-i="${n}" data-k="qtd" value="${i.qtd}" style="width:70px"></td><td><input class="cx" type="number" min="0" step="0.01" data-i="${n}" data-k="preco" value="${i.preco}" style="width:104px"></td>
      <td class="dir" data-sub="${n}">${A.brl(i.qtd * i.preco)}</td><td><button type="button" class="ib" data-tira="${n}">${ic('x', 'p')}</button></td></tr>`).join('');
    A.janela({
      titulo: edita ? 'Orçamento' : 'Novo orçamento', largo: true, salvar: edita ? 'Salvar' : 'Criar orçamento',
      corpo: `${A.campo('Cliente', A.seletorCliente(pre.clienteId))}
        <div class="rolar"><table class="tb"><thead><tr><th>Serviço</th><th>Sessões</th><th>Preço de cada</th><th class="dir">Subtotal</th><th></th></tr></thead><tbody data-itens>${linhas()}</tbody></table></div>
        <div><button type="button" class="bt p" data-mais>${ic('mais', 'p')} Outro serviço</button></div>
        <div class="g3">${A.campo('Desconto em reais', `<input name="desconto" type="number" min="0" step="0.01" value="${edita ? edita.desconto || 0 : 0}">`)}${A.campo('Válido até', `<input name="validade" type="date" value="${(edita ? edita.validade : A.dh(A.mais(A.hoje(), 15))).slice(0, 10)}">`)}<div class="cp"><span>Total</span><b data-total style="font-size:24px"></b></div></div>
        ${A.campo('Observação pra cliente', `<input name="obs" value="${esc(edita ? edita.obs : '')}" placeholder="Condição de pagamento, o que está incluso">`)}`,
      aoAbrir: (form) => {
        const corpo = A.$('[data-itens]', form);
        const total = () => { A.$('[data-total]', form).textContent = A.brl(itens.reduce((t, i) => t + i.qtd * i.preco, 0) - (Number(form.desconto.value) || 0)); };
        const redes = () => { corpo.innerHTML = linhas(); total(); };
        A.$('[data-mais]', form).onclick = () => { const s = db.servicos.find((x) => x.preco); itens.push({ servicoId: s.id, qtd: 1, preco: s.preco }); redes(); };
        corpo.onclick = (e) => { const t = e.target.closest('[data-tira]'); if (t && itens.length > 1) { itens.splice(Number(t.dataset.tira), 1); redes(); } };
        corpo.onchange = (e) => { const n = e.target.dataset.i; if (n === undefined) return; if (e.target.dataset.k === 'servicoId') { itens[n].servicoId = e.target.value; itens[n].preco = A.servico(e.target.value).preco; redes(); } };
        corpo.oninput = (e) => { const n = e.target.dataset.i, k = e.target.dataset.k; if (n === undefined || k === 'servicoId') return; itens[n][k] = Number(e.target.value) || 0; A.$(`[data-sub="${n}"]`, corpo).textContent = A.brl(itens[n].qtd * itens[n].preco); total(); };
        form.desconto.oninput = total; total();
      },
      aoSalvar: (f) => {
        const c = A.clientePorNome(f.clienteNome);
        const dados = { clienteId: c.id, itens: itens.filter((i) => i.qtd > 0), desconto: Number(f.desconto) || 0, validade: f.validade + 'T00:00', obs: f.obs };
        let o = edita;
        if (o) Object.assign(o, dados); else { o = Object.assign({ id: A.id(), status: 'aberto', criado: A.agora() }, dados); db.orcamentos.push(o); }
        A.salvar(); A.aviso(edita ? 'Orçamento salvo' : 'Orçamento criado');
        (depois || A.redesenhar)(o);
      },
    });
  };

  function aprovar(o) {
    const db = A.db, c = A.cliente(o.clienteId), pacotes = o.itens.filter((i) => i.qtd > 1);
    A.janela({
      titulo: 'Aprovar orçamento de ' + c.nome.split(' ')[0], salvar: 'Aprovar',
      corpo: `<p class="txt">Total de <b>${A.brl(A.totalOrc(o))}</b>.${pacotes.length ? ` ${pacotes.length === 1 ? 'Um item vira pacote' : 'Os itens com mais de uma sessão viram pacotes'} com saldo de sessões na ficha dela.` : ''}</p>
        ${A.campo('Forma de pagamento', `<select name="forma"><option value="">Ainda não recebi</option>${A.opcoesTexto(A.FORMAS)}</select>`)}`,
      aoSalvar: (f) => {
        o.status = 'aprovado'; o.aprovadoEm = A.agora();
        pacotes.forEach((i) => db.pacotes.push({ id: A.id(), clienteId: c.id, servicoId: i.servicoId, nome: A.servico(i.servicoId).nome, total: i.qtd, usadas: 0, valor: i.qtd * i.preco, validade: A.dh(A.mais(A.hoje(), 365)), criado: A.agora() }));
        if (f.forma) db.lancamentos.push({ id: A.id(), tipo: 'receita', descricao: 'Orçamento: ' + o.itens.map((i) => A.servico(i.servicoId).nome).join(', '), valor: A.totalOrc(o), forma: f.forma, data: A.agora(), clienteId: c.id, categoria: pacotes.length ? 'Pacote' : 'Atendimento' });
        const l = db.leads.find((x) => x.clienteId === c.id && !['fechou', 'perdido'].includes(x.etapa));
        if (l) { l.valor = A.totalOrc(o); l.acao = null; l.semResposta = null; A.moverLead(l, 'fechou', 'Orçamento aprovado: ' + A.brl(l.valor)); }
        if (!c.classe) c.classe = 'A';
        A.salvar(); A.redesenhar(); A.aviso('Orçamento aprovado');
      },
    });
  }
  function reprovar(o) {
    A.janela({
      titulo: 'Por que não fechou?', salvar: 'Reprovar',
      corpo: A.campo('Motivo', `<select name="motivo">${A.opcoesTexto(A.MOTIVOS)}</select>`),
      aoSalvar: (f) => {
        o.status = 'reprovado'; o.motivo = f.motivo;
        const l = A.db.leads.find((x) => x.clienteId === o.clienteId && !['fechou', 'perdido'].includes(x.etapa));
        if (l) { l.motivo = f.motivo; l.acao = null; A.moverLead(l, 'perdido', 'Perdido: ' + f.motivo); }
        A.salvar(); A.redesenhar();
      },
    });
  }

  A.telas.orcamentos = (el) => {
    const db = A.db, lista = db.orcamentos.filter((o) => E.filtro === 'todos' || o.status === E.filtro).sort((a, b) => (a.criado < b.criado ? 1 : -1));
    const abertos = db.orcamentos.filter((o) => o.status === 'aberto'), fech = db.orcamentos.filter((o) => o.status !== 'aberto');
    const taxa = fech.length ? Math.round((fech.filter((o) => o.status === 'aprovado').length / fech.length) * 100) : 0;
    el.innerHTML = A.topo('Orçamentos', `<div class="seg">${[['aberto', 'Aguardando'], ['aprovado', 'Aprovados'], ['reprovado', 'Reprovados'], ['todos', 'Todos']].map(([v, n]) => `<button data-filtro="${v}" class="${E.filtro === v ? 'on' : ''}">${n}</button>`).join('')}</div><button class="bt pri" data-ac="novo">${ic('mais', 'p')} Novo orçamento</button>`)
      + `<div class="kpis"><div class="cartao kpi"><div><span>Aguardando resposta</span><b>${abertos.length}</b></div>${ic('relogio')}</div>
        <div class="cartao kpi"><div><span>Valor em aberto</span><b>${A.brl(abertos.reduce((t, o) => t + A.totalOrc(o), 0))}</b></div>${ic('doc')}</div>
        <div class="cartao kpi"><div><span>Aprovados no total</span><b>${A.brl(db.orcamentos.filter((o) => o.status === 'aprovado').reduce((t, o) => t + A.totalOrc(o), 0))}</b></div>${ic('check')}</div>
        <div class="cartao kpi"><div><span>De cada 10, fecham</span><b>${(taxa / 10).toFixed(1).replace('.', ',')}</b></div>${ic('sobe')}</div></div>
      <div class="cartao rolar">${lista.length ? `<table class="tb"><thead><tr><th>Cliente</th><th>Itens</th><th>Enviado</th><th>Situação</th><th class="dir">Total</th><th></th></tr></thead><tbody>${lista.map((o) => {
        const c = A.cliente(o.clienteId), [nome, cor] = ROT[o.status];
        return `<tr><td><a href="#/clientes/${c.id}"><b>${esc(c.nome)}</b></a></td><td>${o.itens.map((i) => esc(A.servico(i.servicoId).nome) + (i.qtd > 1 ? ` × ${i.qtd}` : '')).join(', ')}</td>
          <td>${A.ha(o.criado)}</td><td>${A.chip(nome, cor)}${o.motivo ? ` <span class="sub">${esc(o.motivo)}</span>` : ''}</td><td class="dir"><b>${A.brl(A.totalOrc(o))}</b></td>
          <td><div class="lin" style="justify-content:flex-end">${o.status === 'aberto' ? `<a class="bt p" target="_blank" rel="noopener" href="${A.zap(c.telefone, textoZap(o))}" title="Mandar no WhatsApp">${ic('zap', 'p')}</a><button class="bt p" data-ap="${o.id}">Aprovar</button><button class="bt p" data-rp="${o.id}">Reprovar</button>` : ''}<button class="ib" data-ed="${o.id}" title="Abrir">${ic('lapis', 'p')}</button></div></td></tr>`;
      }).join('')}</tbody></table>` : A.vazio('Nenhum orçamento aqui.')}</div>`;
    el.onclick = (e) => {
      const t = e.target, acha = (id) => db.orcamentos.find((o) => o.id === id);
      if (t.closest('[data-filtro]')) { E.filtro = t.closest('[data-filtro]').dataset.filtro; return A.desenhar(); }
      if (t.closest('[data-ac="novo"]')) return A.novoOrcamento({}, A.redesenhar);
      if (t.closest('[data-ap]')) return aprovar(acha(t.closest('[data-ap]').dataset.ap));
      if (t.closest('[data-rp]')) return reprovar(acha(t.closest('[data-rp]').dataset.rp));
      if (t.closest('[data-ed]')) return A.novoOrcamento(acha(t.closest('[data-ed]').dataset.ed), A.redesenhar);
    };
  };
})();
