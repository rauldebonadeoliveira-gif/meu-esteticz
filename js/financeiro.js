// Financeiro: o que entrou, o que saiu e o resultado do mês.
(function () {
  const A = window.App, { esc, ic } = A;
  const h = A.hoje();
  const E = (A.finEstado = { mes: `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` });
  const CATS = ['Fixas', 'Produtos', 'Equipe', 'Marketing', 'Impostos', 'Outras'];

  A.novoLancamento = (pre = {}, depois) => {
    const edita = pre.id ? pre : null, tipo = pre.tipo || 'receita';
    A.janela({
      titulo: edita ? 'Editar lançamento' : tipo === 'receita' ? 'Novo recebimento' : 'Nova despesa',
      extra: edita ? '<button type="button" class="bt perigo" data-apagar>Excluir</button>' : '',
      corpo: `${A.campo('Descrição', `<input name="descricao" required data-nome="descrição" value="${esc(edita ? edita.descricao : '')}" placeholder="${tipo === 'receita' ? 'Toxina botulínica' : 'Aluguel, produtos, anúncios'}">`)}
        <div class="g3">${A.campo('Valor', `<input name="valor" type="number" min="0" step="0.01" required data-nome="valor" value="${edita ? edita.valor : ''}">`)}${A.campo('Data', `<input name="data" type="date" required value="${(edita ? edita.data : A.agora()).slice(0, 10)}">`)}${A.campo('Forma', `<select name="forma">${A.opcoesTexto(A.FORMAS, edita ? edita.forma : '')}</select>`)}</div>
        ${tipo === 'receita' ? A.campo('Cliente', `<input name="clienteNome" list="lista-clientes" autocomplete="off" value="${esc(pre.clienteId ? A.cliente(pre.clienteId).nome : '')}"><datalist id="lista-clientes">${A.db.clientes.map((c) => `<option value="${esc(c.nome)}">`).join('')}</datalist>`) : A.campo('Categoria', `<select name="categoria">${A.opcoesTexto(CATS, edita ? edita.categoria : '')}</select>`)}`,
      aoAbrir: (form, fechar) => { const ap = A.$('[data-apagar]', form); if (ap) ap.onclick = () => { A.db.lancamentos = A.db.lancamentos.filter((l) => l !== edita); A.salvar(); fechar(); A.redesenhar(); }; },
      aoSalvar: (f) => {
        const cli = tipo === 'receita' && f.clienteNome && f.clienteNome.trim() ? A.clientePorNome(f.clienteNome).id : '';
        const dados = { tipo, descricao: f.descricao.trim(), valor: Number(f.valor), forma: f.forma, data: f.data + 'T' + (edita ? edita.data.slice(11) : A.agora().slice(11)), clienteId: cli, categoria: tipo === 'receita' ? (edita ? edita.categoria : 'Atendimento') : f.categoria };
        if (edita) Object.assign(edita, dados); else A.db.lancamentos.push(Object.assign({ id: A.id() }, dados));
        A.salvar(); (depois || A.redesenhar)();
      },
    });
  };

  A.telas.financeiro = (el) => {
    const db = A.db, doMes = db.lancamentos.filter((l) => l.data.slice(0, 7) === E.mes).sort((a, b) => (a.data < b.data ? 1 : -1));
    const soma = (ls) => ls.reduce((t, l) => t + l.valor, 0), rec = doMes.filter((l) => l.tipo === 'receita'), desp = doMes.filter((l) => l.tipo === 'despesa');
    const [ano, mes] = E.mes.split('-').map(Number);
    const formas = A.FORMAS.map((f) => [f, soma(rec.filter((l) => l.forma === f))]).filter((x) => x[1]), maxF = Math.max(1, ...formas.map((x) => x[1]));
    const cats = CATS.map((c) => [c, soma(desp.filter((l) => l.categoria === c))]).filter((x) => x[1]), maxC = Math.max(1, ...cats.map((x) => x[1]));
    const hojeRec = soma(db.lancamentos.filter((l) => l.tipo === 'receita' && l.data.slice(0, 10) === A.dia(A.hoje())));
    el.innerHTML = A.topo('Financeiro', `<div class="lin"><button class="bt p" data-mes="-1" aria-label="Mês anterior">${ic('esq', 'p')}</button><b style="min-width:130px;text-align:center;text-transform:capitalize">${A.MESES[mes - 1]} de ${ano}</b><button class="bt p" data-mes="1" aria-label="Próximo mês">${ic('dir', 'p')}</button></div>
        <button class="bt" data-ac="despesa">${ic('mais', 'p')} Despesa</button><button class="bt pri" data-ac="receita">${ic('mais', 'p')} Recebimento</button>`)
      + `<div class="kpis"><div class="cartao kpi"><div><span>Entrou no mês</span><b>${A.brl(soma(rec))}</b></div>${ic('sobe')}</div>
        <div class="cartao kpi"><div><span>Saiu no mês</span><b>${A.brl(soma(desp))}</b></div>${ic('dinheiro')}</div>
        <div class="cartao kpi"><div><span>Resultado</span><b style="color:${soma(rec) - soma(desp) < 0 ? 'var(--vermelho)' : 'var(--verde)'}">${A.brl(soma(rec) - soma(desp))}</b></div>${ic('grafico')}</div>
        <div class="cartao kpi"><div><span>Entrou hoje</span><b>${A.brl(hojeRec)}</b></div>${ic('agenda')}</div></div>
      <div class="duas"><div class="cartao rolar">${doMes.length ? `<table class="tb"><thead><tr><th>Data</th><th>Descrição</th><th class="some">Cliente ou categoria</th><th class="some">Forma</th><th class="dir">Valor</th></tr></thead><tbody>${doMes.map((l) => `<tr data-lanc="${l.id}" style="cursor:pointer"><td>${A.fData(l.data)}</td><td>${esc(l.descricao)}</td><td class="some">${esc(l.clienteId ? A.cliente(l.clienteId).nome : l.categoria)}</td><td class="some">${esc(l.forma)}</td><td class="dir" style="color:${l.tipo === 'despesa' ? 'var(--vermelho)' : 'inherit'}">${l.tipo === 'despesa' ? '− ' : ''}${A.brl(l.valor)}</td></tr>`).join('')}</tbody></table>` : A.vazio('Nada lançado neste mês.')}</div>
        <div class="pilha"><div class="cartao pd"><h3 style="margin-bottom:8px">Como entrou</h3>${formas.map(([n, v]) => `<div class="bar"><span class="t">${n}</span>${A.barra((v / maxF) * 100, 'verde')}<span class="v">${A.brl(v)}</span></div>`).join('') || '<p class="sub">Sem recebimentos no mês.</p>'}</div>
          <div class="cartao pd"><h3 style="margin-bottom:8px">Pra onde saiu</h3>${cats.map(([n, v]) => `<div class="bar"><span class="t">${n}</span>${A.barra((v / maxC) * 100)}<span class="v">${A.brl(v)}</span></div>`).join('') || '<p class="sub">Sem despesas no mês.</p>'}</div></div></div>`;
    el.onclick = (e) => {
      const t = e.target;
      if (t.closest('[data-mes]')) { const d = new Date(ano, mes - 1 + Number(t.closest('[data-mes]').dataset.mes), 1); E.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return A.desenhar(); }
      if (t.closest('[data-ac="despesa"]')) return A.novoLancamento({ tipo: 'despesa' });
      if (t.closest('[data-ac="receita"]')) return A.novoLancamento({ tipo: 'receita' });
      const l = t.closest('[data-lanc]'); if (l) A.novoLancamento(db.lancamentos.find((x) => x.id === l.dataset.lanc));
    };
  };
})();
