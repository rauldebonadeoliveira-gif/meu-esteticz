// Lista de clientes, com busca e filtros. A ficha de cada uma fica em ficha.js.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.clientesEstado = { busca: '', filtro: 'todas' });

  A.novoCliente = (c, depois) => {
    A.janela({
      titulo: c ? 'Editar cadastro' : 'Nova cliente',
      corpo: `${A.campo('Nome completo', `<input name="nome" required data-nome="nome" value="${esc(c ? c.nome : '')}">`)}
        <div class="g2">${A.campo('WhatsApp', `<input name="telefone" inputmode="tel" placeholder="(21) 99999-0000" value="${esc(c ? c.telefone : '')}">`)}${A.campo('E-mail', `<input name="email" type="email" value="${esc(c ? c.email : '')}">`)}</div>
        <div class="g3">${A.campo('Nascimento', `<input name="nascimento" type="date" value="${esc(c ? c.nascimento : '')}">`)}${A.campo('De onde veio', `<select name="origem"><option value="">Não sei</option>${A.opcoesTexto(A.ORIGENS, c ? c.origem : '')}</select>`)}${A.campo('Classe', `<select name="classe"><option value="">Sem classe</option>${A.opcoesTexto(['A', 'B', 'C'], c ? c.classe : '')}</select>`)}</div>
        ${A.campo('Observação', `<textarea name="obs">${esc(c ? c.obs : '')}</textarea>`)}`,
      aoSalvar: (f) => {
        if (c) Object.assign(c, f); else { c = Object.assign({ id: A.id(), desde: A.agora() }, f); A.db.clientes.push(c); }
        A.salvar(); (depois || (() => A.ir('clientes/' + c.id)))(c);
      },
    });
  };

  A.telas.clientes = (el, resto) => {
    if (resto[0]) return A.telas.ficha(el, resto);
    const q = E.busca.toLowerCase(), h = A.hoje();
    const linhas = A.db.clientes.map((c) => {
      const u = A.ultimaVisita(c.id), r = A.retorno(c.id), p = A.proximo(c.id);
      return { c, u, p, gasto: A.gasto(c.id), venceu: r && !p && A.data(r.data) < h, parada: u ? A.diasEntre(u.inicio, h) : null };
    }).filter((x) => {
      if (q && !(x.c.nome.toLowerCase().includes(q) || A.soNumeros(x.c.telefone).includes(A.soNumeros(q) || '§'))) return false;
      if (E.filtro === 'clientes') return x.gasto > 0 || x.u;
      if (E.filtro === 'retorno') return x.venceu;
      if (E.filtro === 'inativas') return x.parada !== null && x.parada > 90 && !x.p;
      if (E.filtro === 'alerta') return A.alertas(x.c.id).length;
      return true;
    }).sort((a, b) => a.c.nome.localeCompare(b.c.nome, 'pt-BR'));

    el.innerHTML = A.topo('Clientes', `<label class="busca">${ic('busca', 'p')}<input id="cbusca" placeholder="Buscar por nome ou telefone" value="${esc(E.busca)}"></label>
        <select class="bt" id="cfiltro" aria-label="Filtro">${[['todas', 'Todas'], ['clientes', 'Já compraram'], ['retorno', 'Retorno vencido'], ['inativas', 'Paradas há mais de 90 dias'], ['alerta', 'Com alerta de saúde']].map(([v, n]) => `<option value="${v}" ${E.filtro === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button class="bt pri" data-ac="nova">${ic('mais', 'p')} Nova cliente</button>`)
      + `<div class="cartao rolar"><table class="tb"><thead><tr><th>Cliente</th><th class="some">WhatsApp</th><th class="some">De onde veio</th><th>Última visita</th><th class="some">Próximo horário</th><th class="dir">Total gasto</th></tr></thead><tbody>
        ${linhas.map((x) => `<tr data-ir="clientes/${x.c.id}"><td><div class="lin">${A.avatar(x.c.nome)}<div><b>${esc(x.c.nome)}</b>${x.c.classe ? ' ' + A.chip('Cliente ' + x.c.classe, 'coral') : ''}${A.alertas(x.c.id).length ? ' ' + A.chip('alerta', 'vermelho') : ''}</div></div></td>
          <td class="some">${esc(x.c.telefone)}</td><td class="some">${esc(x.c.origem || '')}</td>
          <td>${x.u ? A.ha(x.u.inicio) : '<span class="sub">ainda não veio</span>'}${x.venceu ? ' ' + A.chip('retorno vencido', 'ambar') : ''}</td>
          <td class="some">${x.p ? A.quando(x.p.inicio) : '<span class="sub">sem horário</span>'}</td><td class="dir">${x.gasto ? A.brl(x.gasto) : '<span class="sub">R$ 0</span>'}</td></tr>`).join('')}
        </tbody></table>${linhas.length ? '' : A.vazio('Nenhuma cliente com esse filtro.')}</div>
        <p class="sub" style="margin-top:10px">${linhas.length} de ${A.db.clientes.length} cadastros</p>`;

    el.oninput = (e) => { if (e.target.id === 'cbusca') { E.busca = e.target.value; const p = e.target.selectionStart; A.desenhar(); const n = A.$('#cbusca'); n.focus(); n.setSelectionRange(p, p); } };
    el.onchange = (e) => { if (e.target.id === 'cfiltro') { E.filtro = e.target.value; A.desenhar(); } };
    el.onclick = (e) => {
      if (e.target.closest('[data-ac="nova"]')) return A.novoCliente();
      const l = e.target.closest('[data-ir]'); if (l) A.ir(l.dataset.ir);
    };
  };
})();
