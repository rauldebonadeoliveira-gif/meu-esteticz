// Ficha da cliente: linha do tempo, anamnese, prontuário com mapa de aplicação, fotos, pacotes, financeiro e documentos.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.fichaEstado = { aba: 'tempo', cmp: [] });
  const ABAS = [['tempo', 'Linha do tempo'], ['anamnese', 'Anamnese'], ['prontuario', 'Prontuário'], ['fotos', 'Fotos'], ['pacotes', 'Pacotes'], ['financeiro', 'Financeiro'], ['documentos', 'Documentos']];

  const ROSTO = `<svg viewBox="0 0 200 250" fill="none" stroke="#8A7F76" stroke-width="1.300" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M44 96c-4-52 26-80 56-80s60 28 56 80c8 0 10 12 6 24-3 9-8 12-11 11-6 40-28 68-51 68s-45-28-51-68c-3 1-8-2-11-11-4-12-2-24 6-24z"/>
    <path d="M46 92c2-44 22-58 54-58s52 14 54 58M62 60c10-18 26-26 38-26s28 8 38 26"/>
    <path d="M62 96c8-6 20-6 28-1M110 95c8-5 20-5 28 1"/>
    <path d="M66 108c6-5 16-5 22 0-6 4-16 4-22 0zM112 108c6-5 16-5 22 0-6 4-16 4-22 0z"/><circle cx="77" cy="108" r="3"/><circle cx="123" cy="108" r="3"/>
    <path d="M100 110v30c-6 3-9 7-7 10 4 3 10 3 14 0 2-3-1-7-7-10"/>
    <path d="M82 168c8-5 14-3 18-1 4-2 10-4 18 1-8 9-28 9-36 0zM84 168h32"/>
    <path d="M90 200c6 3 14 3 20 0"/><path d="M72 212c-2 16-10 28-26 34M128 212c2 16 10 28 26 34"/></svg>`;
  const regiao = (x, y) => {
    const c = Math.abs(x - 50);
    if (y < 31) return 'Frontal';
    if (y < 41 && c < 11) return 'Glabela';
    if (y < 50 && c >= 16) return 'Periorbital';
    if (y < 62 && c < 9) return 'Nasal';
    if (y < 66) return 'Malar';
    if (y < 75 && c < 15) return 'Labial';
    if (y < 86 && c < 16) return 'Mento';
    return 'Mandíbula';
  };
  const rosto = (pontos, edita) => `<div class="rosto ${edita ? 'edita' : ''}">${ROSTO}${pontos.map((p, i) => `<span class="pt" style="left:${p.x}%;top:${p.y}%">${i + 1}</span>`).join('')}</div>`;
  const tabelaPontos = (pontos) => `<div class="rolar"><table class="tb"><thead><tr><th>Ponto</th><th>Produto</th><th>Unidades</th><th>Lote</th></tr></thead><tbody>
    ${pontos.map((p, i) => `<tr><td>${i + 1} · ${esc(p.regiao)}</td><td>${esc(p.produto)}</td><td>${esc(p.unidades)} U</td><td>${esc(p.lote || '')}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td></td><td><b>${pontos.reduce((t, p) => t + (Number(p.unidades) || 0), 0)} U</b></td><td></td></tr></tbody></table></div>`;

  const idade = (c) => { if (!c.nascimento) return ''; const n = A.data(c.nascimento), h = A.hoje(); let i = h.getFullYear() - n.getFullYear(); if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) i--; return i + ' anos'; };

  A.telas.ficha = (el, resto) => {
    const db = A.db, c = db.clientes.find((x) => x.id === resto[0]);
    if (!c) { el.innerHTML = A.topo('Clientes') + A.vazio('Essa cliente não existe mais.', '<a class="bt" href="#/clientes">Voltar pra lista</a>'); return; }
    if (E.cliente !== c.id) { E.cliente = c.id; E.aba = 'tempo'; E.cmp = []; }
    const al = A.alertas(c.id), u = A.ultimaVisita(c.id), r = A.retorno(c.id), prox = A.proximo(c.id), dc = A.data(c.desde);
    const pacs = db.pacotes.filter((p) => p.clienteId === c.id), fotos = db.fotos.filter((f) => f.clienteId === c.id).sort((a, b) => (a.data > b.data ? 1 : -1));
    const docs = db.documentos.filter((x) => x.clienteId === c.id).sort((a, b) => (a.assinadoEm < b.assinadoEm ? 1 : -1));
    const pront = db.prontuario.filter((p) => p.clienteId === c.id).sort((a, b) => (a.data < b.data ? 1 : -1));
    const lancs = db.lancamentos.filter((l) => l.clienteId === c.id).sort((a, b) => (a.data < b.data ? 1 : -1));

    const cPacotes = (lista) => lista.map((p) => `<div class="item" style="display:block"><div class="lin"><b>${esc(p.nome)}</b><span class="esp"></span><span class="sub">vence em ${A.fDataAno(p.validade)}</span></div>
        <div style="margin:8px 0 6px">${A.barra((p.usadas / p.total) * 100)}</div><div class="lin"><span>${p.usadas} de ${p.total} sessões</span><span class="esp"></span>${p.usadas < p.total ? `<button class="bt p" data-baixa="${p.id}">Dar baixa em 1 sessão</button>` : A.chip('concluído', 'verde')}</div></div>`).join('');
    const cDocs = (lista) => lista.map((x) => `<div class="item"><span class="chip vermelho">PDF</span><div class="g"><b>${esc(x.titulo)}</b><span>${A.fDataAno(x.assinadoEm)}</span></div>${A.chip('Assinado', 'verde')}<button class="ib" data-doc="${x.id}" title="Abrir">${ic('dir', 'p')}</button></div>`).join('');
    const antesDepois = () => {
      if (fotos.length < 2) return `<p class="sub">Com duas fotos da mesma região o comparador aparece aqui.</p><button class="bt" data-aba="fotos" style="margin-top:10px">${ic('camera', 'p')} Adicionar fotos</button>`;
      const a = E.cmp.length === 2 ? fotos.find((f) => f.id === E.cmp[0]) : fotos[0], d = E.cmp.length === 2 ? fotos.find((f) => f.id === E.cmp[1]) : fotos[fotos.length - 1];
      return `<div class="compara" data-compara><img data-foto="${d.id}" alt="Depois"><img class="antes" data-foto="${a.id}" alt="Antes"><i class="guia"></i><span class="e">Antes · ${A.fData(a.data)}</span><span class="d">Depois · ${A.fData(d.data)}</span></div>`;
    };

    let corpo = '';
    if (E.aba === 'tempo') {
      const ult = pront.find((p) => p.pontos && p.pontos.length);
      corpo = `<div class="duas"><div class="pilha">
          ${ult ? `<div class="cartao pd"><h3 style="margin-bottom:12px">Mapa de aplicação · ${A.fData(ult.data)}</h3><div class="mapa">${rosto(ult.pontos)}${tabelaPontos(ult.pontos)}</div></div>` : ''}
          <div class="cartao pd"><h3 style="margin-bottom:12px">Antes e depois</h3>${antesDepois()}</div></div>
        <div class="pilha">
          <div class="cartao pd"><div class="lin"><h3>Pacotes</h3><span class="esp"></span><button class="ib" data-aba="pacotes">${ic('dir', 'p')}</button></div>${cPacotes(pacs.filter((p) => p.usadas < p.total)) || '<p class="sub" style="margin-top:8px">Nenhum pacote em andamento.</p>'}</div>
          <div class="cartao pd"><h3 style="margin-bottom:6px">Linha do tempo</h3><div class="tl">${A.linhaDoTempo(c.id).slice(0, 12).map((e) => `<div class="e"><i>${ic(e.i, 'p')}</i><div><b>${A.fData(e.q)}</b>${esc(e.t)}</div></div>`).join('') || '<p class="sub">Ainda sem histórico.</p>'}</div></div>
          <div class="cartao pd"><div class="lin"><h3>Documentos</h3><span class="esp"></span><button class="ib" data-aba="documentos">${ic('dir', 'p')}</button></div>${cDocs(docs.slice(0, 3)) || '<p class="sub" style="margin-top:8px">Nenhum documento assinado.</p>'}</div>
        </div></div>`;
    }
    if (E.aba === 'anamnese') {
      const an = db.anamneses[c.id] || { r: {}, queixa: '' };
      corpo = `<form class="cartao pd" data-form="anamnese"><div class="lin" style="margin-bottom:6px"><h3>Anamnese</h3><span class="esp"></span><span class="sub">${an.atualizado ? 'atualizada em ' + A.fDataAno(an.atualizado) : 'ainda não preenchida'}</span></div>
        ${A.campo('O que mais incomoda hoje', `<input name="queixa" value="${esc(an.queixa || '')}" placeholder="Queixa principal, nas palavras dela">`)}
        <div style="margin-top:10px">${A.ANAMNESE.map((q) => { const v = an.r[q.id] || {}; return `<div class="perg"><span>${esc(q.p)}${q.alerta ? '' : ''}</span>
          <span class="simnao"><label><input type="radio" name="${q.id}" value="s" ${v.s ? 'checked' : ''}>Sim</label><label><input type="radio" name="${q.id}" value="n" ${v.s ? '' : 'checked'}>Não</label></span>
          ${q.qual ? `<input type="text" class="cx" name="${q.id}_t" placeholder="${esc(q.qual)}" value="${esc(v.t || '')}">` : ''}</div>`; }).join('')}</div>
        <div class="lin" style="margin-top:14px"><span class="sub">O que for marcado como sim e for risco vira alerta vermelho na ficha, na agenda e no funil.</span><span class="esp"></span><button class="bt pri">Salvar anamnese</button></div></form>`;
    }
    if (E.aba === 'prontuario') {
      corpo = `<div class="lin" style="margin-bottom:12px"><span class="sub">Evolução registrada não se apaga nem se edita. Se errou, registre uma nova corrigindo.</span><span class="esp"></span><button class="bt pri" data-ac="evolucao">${ic('mais', 'p')} Nova evolução</button></div>
        <div class="pilha">${pront.map((p) => `<div class="cartao pd"><div class="lin" style="flex-wrap:wrap;margin-bottom:10px"><h3>${A.fDataAno(p.data)} às ${A.fHora(p.data)}</h3>${A.chip(A.servico(p.servicoId).nome)}<span class="sub">por ${esc(A.prof(p.profId).nome)}</span></div>
          <p class="txt">${esc(p.texto)}</p>${p.pontos && p.pontos.length ? `<div class="mapa" style="margin-top:14px">${rosto(p.pontos)}${tabelaPontos(p.pontos)}</div>` : ''}</div>`).join('') || `<div class="cartao">${A.vazio('Nenhuma evolução registrada ainda.')}</div>`}</div>`;
    }
    if (E.aba === 'fotos') {
      corpo = `<div class="lin" style="margin-bottom:12px;flex-wrap:wrap"><span class="sub">Toque em duas fotos pra comparar o antes e o depois.</span><span class="esp"></span>
          <label class="bt pri">${ic('camera', 'p')} Adicionar foto<input type="file" accept="image/*" data-enviar hidden></label></div>
        ${E.cmp.length === 2 ? `<div class="cartao pd" style="margin-bottom:14px;max-width:720px">${antesDepois()}</div>` : ''}
        ${fotos.length ? `<div class="fotos">${fotos.map((f) => `<div class="foto ${E.cmp.includes(f.id) ? 'sel' : ''}" data-escolher="${f.id}"><img data-foto="${f.id}" alt=""><span>${A.fData(f.data)}${f.rotulo ? ' · ' + esc(f.rotulo) : ''}</span></div>`).join('')}</div>` : `<div class="cartao">${A.vazio('Nenhuma foto ainda. As fotos ficam guardadas só neste aparelho.')}</div>`}`;
    }
    if (E.aba === 'pacotes') {
      corpo = `<div class="lin" style="margin-bottom:12px"><span class="esp"></span><button class="bt pri" data-ac="pacote">${ic('mais', 'p')} Vender pacote</button></div>
        <div class="cartao pd">${cPacotes(pacs) || A.vazio('Nenhum pacote vendido pra ela.')}</div>`;
    }
    if (E.aba === 'financeiro') {
      corpo = `<div class="lin" style="margin-bottom:12px"><b>Total gasto: ${A.brl(A.gasto(c.id))}</b><span class="esp"></span><button class="bt pri" data-ac="receber">${ic('mais', 'p')} Novo recebimento</button></div>
        <div class="cartao rolar">${lancs.length ? `<table class="tb"><thead><tr><th>Data</th><th>O quê</th><th>Forma</th><th class="dir">Valor</th></tr></thead><tbody>${lancs.map((l) => `<tr><td>${A.fDataAno(l.data)}</td><td>${esc(l.descricao)}</td><td>${esc(l.forma)}</td><td class="dir">${A.brl(l.valor)}</td></tr>`).join('')}</tbody></table>` : A.vazio('Nenhum recebimento dela ainda.')}</div>`;
    }
    if (E.aba === 'documentos') {
      corpo = `<div class="lin" style="margin-bottom:12px"><span class="esp"></span><button class="bt pri" data-ac="termo">${ic('mais', 'p')} Novo termo pra assinar</button></div>
        <div class="cartao pd">${cDocs(docs) || A.vazio('Nenhum documento assinado.')}</div>`;
    }

    el.innerHTML = `<a class="sub lin" href="#/clientes" style="margin-bottom:10px">${ic('esq', 'p')} Clientes</a>
      <div class="cartao fcab"><div class="l1">${A.avatar(c.nome, 'g')}<div><h1>${esc(c.nome)}</h1>
          <div class="sub" style="font-size:14.500px;margin:4px 0 8px">${[idade(c), esc(c.telefone), `cliente desde ${A.MESES[dc.getMonth()]} de ${dc.getFullYear()}`].filter(Boolean).join(' · ')}</div>
          <div class="lin">${c.origem ? A.chip(c.origem) : ''}${c.classe ? A.chip('Cliente ' + c.classe, 'coral') : ''}</div></div>
        <div class="nums"><div><span>Total gasto</span><b>${A.brl(A.gasto(c.id))}</b></div><div><span>Última visita</span><b>${u ? A.ha(u.inicio) : 'nunca veio'}</b></div><div><span>${prox ? 'Próximo horário' : 'Próximo retorno'}</span><b>${prox ? A.fData(prox.inicio) : r ? A.fData(r.data) : 'a definir'}</b></div></div>
        <div class="acoes"><button class="bt pri" data-ac="agendar">${ic('agenda', 'p')} Agendar</button><a class="bt cor" target="_blank" rel="noopener" href="${A.zap(c.telefone)}">${ic('zap', 'p')} WhatsApp</a><button class="bt cor" data-ac="orcamento">${ic('doc', 'p')} Novo orçamento</button><button class="ib" data-ac="editar" title="Editar cadastro">${ic('lapis')}</button></div></div>
        ${al.length ? `<div class="alerta">${ic('alerta')}<span>Atenção: ${esc(al.join(' · '))}</span></div>` : ''}
        <div class="abas">${ABAS.map(([k, n]) => `<button data-aba="${k}" class="${E.aba === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div style="margin-top:14px">${corpo}</div>`;

    // as fotos chegam depois que a tela desenha (do banco, na conta, ou do navegador, na demonstração)
    A.$$('img[data-foto]', el).forEach((img) => A.fotoLer(img.dataset.foto).then((u2) => { if (u2) img.src = u2; }));
    const cmp = A.$('[data-compara]', el);
    if (cmp) {
      const arrasta = (e) => { const b = cmp.getBoundingClientRect(); cmp.style.setProperty('--p', Math.max(0, Math.min(100, ((e.clientX - b.left) / b.width) * 100)) + '%'); };
      cmp.onpointerdown = (e) => { cmp.setPointerCapture(e.pointerId); arrasta(e); cmp.onpointermove = arrasta; };
      cmp.onpointerup = () => { cmp.onpointermove = null; };
    }

    el.onsubmit = (e) => {
      if (e.target.dataset.form !== 'anamnese') return;
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries()), r2 = {};
      A.ANAMNESE.forEach((q) => { if (f[q.id] === 's') r2[q.id] = { s: true, t: (f[q.id + '_t'] || '').trim() }; });
      db.anamneses[c.id] = { atualizado: A.agora(), r: r2, queixa: f.queixa };
      A.salvar(); A.redesenhar(); A.aviso('Anamnese salva');
    };
    el.onchange = (e) => { if (e.target.matches('[data-enviar]') && e.target.files[0]) novaFoto(c, e.target.files[0]); };
    el.onclick = (e) => {
      const t = e.target;
      const aba = t.closest('[data-aba]'); if (aba) { E.aba = aba.dataset.aba; return A.desenhar(); }
      const esc2 = t.closest('[data-escolher]');
      if (esc2) { const id = esc2.dataset.escolher; E.cmp = E.cmp.includes(id) ? E.cmp.filter((x) => x !== id) : [...E.cmp, id].slice(-2); return A.redesenhar(); }
      const bx = t.closest('[data-baixa]');
      if (bx) { const p = db.pacotes.find((x) => x.id === bx.dataset.baixa); return A.confirmar('Dar baixa em 1 sessão', `Vai ficar ${p.usadas + 1} de ${p.total} em ${p.nome}.`, 'Dar baixa', () => { p.usadas += 1; A.salvar(); A.redesenhar(); }); }
      const dc2 = t.closest('[data-doc]'); if (dc2) return verDoc(db.documentos.find((x) => x.id === dc2.dataset.doc), c);
      const b = t.closest('[data-ac]'); if (!b) return;
      const ac = b.dataset.ac;
      if (ac === 'agendar') A.novoAgendamento({ clienteId: c.id, servicoId: r ? r.servicoId : 'av' }, A.redesenhar);
      if (ac === 'orcamento') A.novoOrcamento({ clienteId: c.id, itens: [] }, A.redesenhar);
      if (ac === 'editar') A.novoCliente(c, A.redesenhar);
      if (ac === 'evolucao') novaEvolucao(c);
      if (ac === 'pacote') novoPacote(c);
      if (ac === 'receber') A.novoLancamento({ tipo: 'receita', clienteId: c.id }, A.redesenhar);
      if (ac === 'termo') novoTermo(c);
    };
  };

  /* evolução com mapa de aplicação: clicar no rosto cria o ponto */
  function novaEvolucao(c) {
    const db = A.db, pontos = [];
    const ultimo = A.ultimaVisita(c.id);
    const linhas = () => pontos.map((p, i) => `<tr><td>${i + 1}</td><td><input class="cx" data-p="${i}" data-k="regiao" value="${esc(p.regiao)}" style="min-width:112px"></td><td><input class="cx" data-p="${i}" data-k="produto" value="${esc(p.produto)}" style="min-width:104px"></td>
      <td><input class="cx" type="number" min="0" step="0.5" data-p="${i}" data-k="unidades" value="${esc(p.unidades)}" style="width:76px"></td><td><input class="cx" data-p="${i}" data-k="lote" value="${esc(p.lote)}" style="width:96px"></td><td><button type="button" class="ib" data-tira="${i}">${ic('x', 'p')}</button></td></tr>`).join('');
    const mapa = () => `<div class="mapa" style="align-items:start">${rosto(pontos, true)}<div>${pontos.length ? `<div class="rolar"><table class="tb"><thead><tr><th>Nº</th><th>Região</th><th>Produto</th><th>Unid.</th><th>Lote</th><th></th></tr></thead><tbody>${linhas()}</tbody></table></div><p style="margin-top:8px"><b>Total: <span data-total>${pontos.reduce((t, p) => t + (Number(p.unidades) || 0), 0)}</span> U</b></p>` : '<p class="sub">Toque no rosto onde aplicou. Cada toque vira um ponto com produto, unidades e lote.</p>'}</div></div>`;
    A.janela({
      titulo: 'Nova evolução · ' + c.nome.split(' ')[0], largo: true, salvar: 'Registrar evolução',
      corpo: `<div class="g2">${A.campo('Serviço', `<select name="servicoId">${A.opcoes(db.servicos, ultimo ? ultimo.servicoId : 'tox')}</select>`)}${A.campo('Profissional', `<select name="profId">${A.opcoes(db.profissionais, ultimo ? ultimo.profId : '')}</select>`)}</div>
        ${A.campo('O que foi feito', '<textarea name="texto" required data-nome="o que foi feito" placeholder="Procedimento, parâmetros, intercorrência, orientação dada"></textarea>')}
        <div><span class="sub" style="font-weight:500;color:#5c524a">Mapa de aplicação (opcional)</span><div data-mapa style="margin-top:8px">${mapa()}</div></div>`,
      aoAbrir: (form) => {
        const caixa = A.$('[data-mapa]', form), redes = () => { caixa.innerHTML = mapa(); };
        caixa.onclick = (e) => {
          const tira = e.target.closest('[data-tira]');
          if (tira) { pontos.splice(Number(tira.dataset.tira), 1); return redes(); }
          const r = e.target.closest('.rosto'); if (!r) return;
          const b = r.getBoundingClientRect(), x = Math.round(((e.clientX - b.left) / b.width) * 100), y = Math.round(((e.clientY - b.top) / b.height) * 100);
          const ant = pontos[pontos.length - 1];
          pontos.push({ x, y, regiao: regiao(x, y), produto: ant ? ant.produto : 'Toxina', unidades: ant ? ant.unidades : 4, lote: ant ? ant.lote : '' });
          redes();
        };
        caixa.oninput = (e) => {
          const i = e.target.dataset.p; if (i === undefined) return;
          pontos[i][e.target.dataset.k] = e.target.dataset.k === 'unidades' ? Number(e.target.value) : e.target.value;
          const t = A.$('[data-total]', caixa); if (t) t.textContent = pontos.reduce((s, p) => s + (Number(p.unidades) || 0), 0);
        };
      },
      aoSalvar: (f) => {
        db.prontuario.push({ id: A.id(), clienteId: c.id, data: A.agora(), profId: f.profId, servicoId: f.servicoId, texto: f.texto.trim(), pontos });
        A.salvar(); A.redesenhar(); A.aviso('Evolução registrada');
      },
    });
  }

  // reduz a foto antes de guardar, pra não lotar o aparelho
  function novaFoto(c, arquivo) {
    const leitor = new FileReader();
    leitor.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280, k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const url = cv.toDataURL('image/jpeg', 0.8);
        A.janela({
          titulo: 'Guardar foto', salvar: 'Guardar',
          corpo: `<img src="${url}" alt="" style="max-width:100%;max-height:260px;border-radius:8px;justify-self:center">
            <div class="g2">${A.campo('Data da foto', `<input name="data" type="date" required value="${A.dia(A.hoje())}">`)}${A.campo('Legenda', '<input name="rotulo" placeholder="Frontal, perfil, antes">')}</div>
            <label class="lin"><input type="checkbox" name="imagem"> Ela autorizou o uso da imagem em divulgação</label>`,
          aoSalvar: (f) => {
            const id = A.id();
            A.aviso('Guardando a foto…');
            A.fotoSalvar(id, url).then(() => { A.db.fotos.push({ id, clienteId: c.id, data: f.data + 'T12:00', rotulo: f.rotulo, divulgar: !!f.imagem }); A.salvar(); A.redesenhar(); A.aviso('Foto guardada'); })
              .catch(() => A.aviso(A.modo === 'nuvem' ? 'Sem conexão. A foto não subiu, tente de novo.' : 'Não deu pra guardar a foto neste navegador'));
          },
        });
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  }

  function novoPacote(c) {
    const db = A.db;
    A.janela({
      titulo: 'Vender pacote', salvar: 'Vender',
      corpo: `<div class="g2">${A.campo('Serviço', `<select name="servicoId">${A.opcoes(db.servicos.filter((s) => s.preco), 'las')}</select>`)}${A.campo('Nome do pacote', '<input name="nome" placeholder="Depilação a laser · pernas">')}</div>
        <div class="g3">${A.campo('Sessões', '<input name="total" type="number" min="1" value="10" required data-nome="sessões">')}${A.campo('Valor total', '<input name="valor" type="number" min="0" step="0.01" required data-nome="valor">')}${A.campo('Vale até', `<input name="validade" type="date" value="${A.dia(A.mais(A.hoje(), 365))}">`)}</div>
        ${A.campo('Forma de pagamento', `<select name="forma"><option value="">Ainda não recebi</option>${A.opcoesTexto(A.FORMAS)}</select>`)}`,
      aoAbrir: (form) => { const calc = () => { if (!form.valor.dataset.mexeu) form.valor.value = A.servico(form.servicoId.value).preco * (Number(form.total.value) || 1); }; form.servicoId.onchange = form.total.oninput = calc; form.valor.oninput = () => { form.valor.dataset.mexeu = 1; }; calc(); },
      aoSalvar: (f) => {
        const s = A.servico(f.servicoId);
        db.pacotes.push({ id: A.id(), clienteId: c.id, servicoId: f.servicoId, nome: f.nome.trim() || s.nome, total: Number(f.total), usadas: 0, valor: Number(f.valor), validade: f.validade + 'T00:00', criado: A.agora() });
        if (f.forma) db.lancamentos.push({ id: A.id(), tipo: 'receita', descricao: 'Pacote: ' + (f.nome.trim() || s.nome), valor: Number(f.valor), forma: f.forma, data: A.agora(), clienteId: c.id, categoria: 'Pacote' });
        A.salvar(); A.redesenhar(); A.aviso('Pacote vendido');
      },
    });
  }

  /* termo assinado na tela: guarda o texto, a assinatura e a hora */
  const TERMOS = {
    consentimento: (c, s) => `Eu, ${c.nome}, declaro que fui informada de forma clara sobre o procedimento de ${s.nome}, seus benefícios, riscos, cuidados antes e depois e alternativas. Tive a oportunidade de tirar minhas dúvidas e autorizo a realização do procedimento na ${A.db.clinica.nome}. Declaro que as informações de saúde que prestei na anamnese são verdadeiras.`,
    imagem: (c) => `Eu, ${c.nome}, autorizo a ${A.db.clinica.nome} a registrar fotos e vídeos do meu tratamento. O uso dessas imagens fica restrito ao meu prontuário, a não ser que eu marque a opção de divulgação. Posso retirar esta autorização a qualquer momento.`,
    pacote: (c, s) => `Eu, ${c.nome}, contrato com a ${A.db.clinica.nome} o pacote de ${s.nome}. Estou ciente da quantidade de sessões, do valor, do prazo de validade e de que sessões não usadas dentro do prazo não são reembolsadas.`,
  };
  function novoTermo(c) {
    const db = A.db; let desenhou = false;
    A.janela({
      titulo: 'Termo pra assinar', largo: true, salvar: 'Salvar assinado',
      corpo: `<div class="g2">${A.campo('Modelo', '<select name="modelo"><option value="consentimento">Termo de consentimento</option><option value="imagem">Uso de imagem</option><option value="pacote">Contrato de pacote</option></select>')}${A.campo('Serviço', `<select name="servicoId">${A.opcoes(db.servicos.filter((s) => s.preco), 'tox')}</select>`)}</div>
        ${A.campo('Texto', '<textarea name="texto" required data-nome="texto" style="min-height:130px"></textarea>')}
        <div><div class="lin"><span class="sub" style="font-weight:500;color:#5c524a">Assinatura da cliente (com o dedo ou a caneta)</span><span class="esp"></span><button type="button" class="bt p" data-limpar>Limpar</button></div><canvas class="assina" style="margin-top:6px"></canvas></div>`,
      aoAbrir: (form) => {
        const texto = () => { form.texto.value = TERMOS[form.modelo.value](c, A.servico(form.servicoId.value)); };
        form.modelo.onchange = form.servicoId.onchange = texto; texto();
        const cv = A.$('canvas', form), cx = cv.getContext('2d');
        const acerta = () => { const b = cv.getBoundingClientRect(); cv.width = b.width * 2; cv.height = b.height * 2; cx.scale(2, 2); cx.lineWidth = 2; cx.lineCap = 'round'; cx.strokeStyle = '#2B211C'; };
        setTimeout(acerta, 30);
        const pos = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
        cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); cx.beginPath(); cx.moveTo(...pos(e)); desenhou = true; cv.onpointermove = (m) => { cx.lineTo(...pos(m)); cx.stroke(); }; };
        cv.onpointerup = () => { cv.onpointermove = null; };
        A.$('[data-limpar]', form).onclick = () => { cx.clearRect(0, 0, cv.width, cv.height); desenhou = false; };
      },
      aoSalvar: (f, form) => {
        if (!desenhou) { A.aviso('Falta a assinatura'); return false; }
        const nomes = { consentimento: 'Termo de consentimento · ' + A.servico(f.servicoId).nome, imagem: 'Termo de uso de imagem', pacote: 'Contrato de pacote · ' + A.servico(f.servicoId).nome };
        db.documentos.push({ id: A.id(), clienteId: c.id, titulo: nomes[f.modelo], texto: f.texto, assinatura: A.$('canvas', form).toDataURL('image/png'), assinadoEm: A.agora() });
        A.salvar(); A.redesenhar(); A.aviso('Documento assinado e guardado');
      },
    });
  }
  function verDoc(x, c) {
    A.janela({
      titulo: x.titulo, largo: true, salvar: 'Imprimir',
      corpo: `<p class="txt">${esc(x.texto || 'Documento assinado em papel e arquivado. O texto não foi digitalizado.')}</p>
        ${x.assinatura ? `<img src="${esc(x.assinatura)}" alt="Assinatura" style="max-width:320px;border-bottom:1px solid var(--fio2)">` : ''}
        <p class="sub">${esc(c.nome)} · assinado em ${A.fDataAno(x.assinadoEm)} às ${A.fHora(x.assinadoEm)}</p>`,
      aoSalvar: () => {
        const j = window.open('', '_blank');
        if (!j) { A.aviso('O navegador bloqueou a janela de impressão'); return false; }
        j.document.write(`<title>${esc(x.titulo)}</title><body style="font-family:Georgia,serif;max-width:680px;margin:40px auto;line-height:1.6"><h2>${esc(x.titulo)}</h2><p>${esc(x.texto)}</p>${x.assinatura ? `<img src="${esc(x.assinatura)}" style="max-width:300px;border-bottom:1px solid #999">` : ''}<p>${esc(c.nome)}<br>Assinado em ${A.fDataAno(x.assinadoEm)} às ${A.fHora(x.assinadoEm)}</p></body>`);
        j.document.close(); j.print();
      },
    });
  }
})();
