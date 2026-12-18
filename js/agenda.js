// Agenda: grade do dia por profissional ou por sala, semana e mês, com arrastar, status e lista de espera.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.agenda = { dia: A.dia(A.hoje()), visao: 'dia', eixo: 'prof' });
  const ALT = 40; // altura de 30 minutos, em pixels
  const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const doDia = (dia) => A.db.agendamentos.filter((a) => a.inicio.slice(0, 10) === dia && a.status !== 'cancelado');
  const geral = (a) => a.tipo === 'bloqueio' && !a.profId; // bloqueio pra todo mundo: feriado, clínica fechada

  // quem bate horário com quem: devolve a faixa (lado a lado) de cada bloco
  function faixas(lista) {
    const ord = lista.map((a) => Object.assign({}, a)).sort((a, b) => (a.inicio > b.inicio ? 1 : -1)); // cópias, pra não gravar a faixa no banco
    const fins = [];
    ord.forEach((a) => {
      const ini = A.data(a.inicio).getTime();
      let f = fins.findIndex((t) => t <= ini);
      if (f < 0) { f = fins.length; fins.push(0); }
      fins[f] = A.fim(a).getTime(); a._f = f;
    });
    ord.forEach((a) => {
      const ini = A.data(a.inicio).getTime(), fim = A.fim(a).getTime();
      a._n = 1 + Math.max(...ord.filter((b) => A.data(b.inicio).getTime() < fim && A.fim(b).getTime() > ini).map((b) => b._f));
    });
    return ord;
  }
  const bloco = (a, abre) => {
    const ini = A.data(a.inicio), topo = ((ini.getHours() * 60 + ini.getMinutes() - abre) / 30) * ALT, alt = Math.max(22, (a.duracao / 30) * ALT - 3);
    const esq = (a._f / a._n) * 100, larg = 100 / a._n;
    const pos = `top:${topo}px;height:${alt}px;left:calc(${esq}% + 3px);width:calc(${larg}% - 6px)`;
    if (a.tipo === 'bloqueio') return `<button class="ev bloq" data-ag="${a.id}" style="${pos}"><b>${A.fHora(a.inicio)} · ${esc(a.titulo || 'Bloqueado')}</b></button>`;
    const st = A.STATUS[a.status] || A.STATUS.aconfirmar;
    const ped = A.ePedido(a);
    return `<button class="ev ${ped ? 'ped' : st.cor}" draggable="true" data-ag="${a.id}" style="${pos}"><b>${A.fHora(a.inicio)} · ${esc(A.quem(a).nome)}</b><span>${ped ? 'Pedido pelo link · ' : a.origem === 'online' ? 'Pelo link · ' : ''}${esc(A.servico(a.servicoId).nome)}${a.obs ? ', ' + esc(a.obs) : ''}</span>${alt > 60 ? (ped ? A.chip('falta aceitar', 'coral') : A.chip(st.nome, st.cor)) : ''}</button>`;
  };

  function grade(colunas, abre, fecha) {
    const linhas = Math.ceil((fecha - abre) / 30);
    const agora = new Date(), mAgora = agora.getHours() * 60 + agora.getMinutes();
    const tpl = `grid-template-columns:64px repeat(${colunas.length},minmax(150px,1fr))`;
    return `<div class="cartao grade"><div class="gcab" style="${tpl}"><div></div>${colunas.map((c) => `<div>${c.cab}</div>`).join('')}</div>
      <div class="gcorpo" style="${tpl}"><div class="horas">${Array.from({ length: linhas }, (_, i) => `<div>${String(Math.floor((abre + i * 30) / 60)).padStart(2, '0')}:${(abre + i * 30) % 60 ? '30' : '00'}</div>`).join('')}</div>
      ${colunas.map((c) => `<div class="gcol" data-col="${c.id}" data-dia="${c.dia}" style="height:${linhas * ALT}px">${faixas(c.itens).map((a) => bloco(a, abre)).join('')}${c.dia === A.dia(A.hoje()) && mAgora > abre && mAgora < fecha ? `<i class="agora" style="top:${((mAgora - abre) / 30) * ALT}px"></i>` : ''}</div>`).join('')}</div></div>`;
  }

  function calendario() {
    const d = A.data(E.dia), prim = new Date(d.getFullYear(), d.getMonth(), 1), dias = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cheios = new Set(A.db.agendamentos.filter((a) => a.tipo === 'atendimento').map((a) => a.inicio.slice(0, 10)));
    let h = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => `<span>${x}</span>`).join('') + '<i></i>'.repeat(prim.getDay());
    for (let i = 1; i <= dias; i++) {
      const dia = A.dia(new Date(d.getFullYear(), d.getMonth(), i));
      h += `<button type="button" data-dia="${dia}" class="${dia === E.dia ? 'on' : ''} ${dia === A.dia(A.hoje()) ? 'hoje' : ''} ${cheios.has(dia) ? 'tem' : ''}">${i}</button>`;
    }
    return `<div class="lin" style="margin-bottom:8px"><b class="tit" style="text-transform:capitalize">${A.MESES[d.getMonth()]} ${d.getFullYear()}</b><span class="esp"></span><button class="ib" data-ac="mes-" aria-label="Mês anterior">${ic('esq', 'p')}</button><button class="ib" data-ac="mes+" aria-label="Próximo mês">${ic('dir', 'p')}</button></div><div class="cal">${h}</div>`;
  }

  A.telas.agenda = (el) => {
    const db = A.db, abre = minutos(db.clinica.abre), fecha = minutos(db.clinica.fecha), d = A.data(E.dia);
    const hoje = doDia(E.dia).filter((a) => a.tipo === 'atendimento');
    const conta = (s) => hoje.filter((a) => a.status === s).length;
    let corpo = '';
    if (E.visao === 'dia') {
      const cols = E.eixo === 'prof'
        ? db.profissionais.map((p) => ({ id: p.id, dia: E.dia, cab: `${A.avatar(p.nome)}<div><b>${esc(p.nome)}</b><span class="sub">${esc(p.area)}</span></div>`, itens: doDia(E.dia).filter((a) => a.profId === p.id || geral(a)) }))
        : db.salas.map((s) => ({ id: s.id, dia: E.dia, cab: `<div><b>${esc(s.nome)}</b><span class="sub">Sala</span></div>`, itens: doDia(E.dia).filter((a) => a.salaId === s.id || geral(a)) }));
      corpo = grade(cols, abre, fecha);
    } else if (E.visao === 'semana') {
      const ini = A.mais(d, -d.getDay());
      const cols = Array.from({ length: 7 }, (_, i) => { const dia = A.dia(A.mais(ini, i)); return { id: '', dia, cab: `<div><b style="text-transform:capitalize">${A.semana(dia).slice(0, 3)} ${A.fData(dia)}</b><span class="sub">${doDia(dia).filter((a) => a.tipo === 'atendimento').length} agendados</span></div>`, itens: doDia(dia).filter((a) => a.tipo === 'atendimento') }; });
      corpo = grade(cols, abre, fecha);
    } else {
      const prim = new Date(d.getFullYear(), d.getMonth(), 1), ini = A.mais(prim, -prim.getDay());
      corpo = `<div class="cartao rolar"><div class="mes" style="min-width:560px">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => `<header>${x}</header>`).join('')}${Array.from({ length: 42 }, (_, i) => {
        const dia = A.mais(ini, i), k = A.dia(dia), n = doDia(k).filter((a) => a.tipo === 'atendimento');
        return `<div data-dia="${k}" data-abrir class="${dia.getMonth() !== d.getMonth() ? 'fora' : ''} ${k === A.dia(A.hoje()) ? 'hoje' : ''}"><b>${dia.getDate()}</b>${n.length ? `<div class="sub">${n.length} agendado${n.length > 1 ? 's' : ''}</div>` : ''}${n.slice(0, 2).map((a) => `<div class="chip ${A.STATUS[a.status].cor}" style="margin-top:3px;max-width:100%;overflow:hidden">${A.fHora(a.inicio)} ${esc(A.quem(a).nome.split(' ')[0])}</div>`).join('')}</div>`;
      }).join('')}</div></div>`;
    }
    const tituloData = E.visao === 'mes' ? `${A.MESES[d.getMonth()]} de ${d.getFullYear()}` : E.visao === 'semana' ? `semana de ${A.fData(A.mais(d, -d.getDay()))}` : A.fLonga(E.dia);

    el.innerHTML = A.topo('Agenda', `<div class="lin"><button class="bt p" data-ac="antes" aria-label="Anterior">${ic('esq', 'p')}</button><b style="min-width:150px;text-align:center">${tituloData}</b><button class="bt p" data-ac="depois" aria-label="Próximo">${ic('dir', 'p')}</button><button class="bt p" data-ac="hoje">Hoje</button></div>
        <div class="seg">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([v, n]) => `<button data-visao="${v}" class="${E.visao === v ? 'on' : ''}">${n}</button>`).join('')}</div>
        ${E.visao === 'dia' ? `<div class="seg"><button data-eixo="prof" class="${E.eixo === 'prof' ? 'on' : ''}">Por profissional</button><button data-eixo="sala" class="${E.eixo === 'sala' ? 'on' : ''}">Por sala</button></div>` : ''}
        <button class="bt" data-ac="bloquear">Bloquear horário</button><button class="bt pri" data-ac="novo">${ic('mais', 'p')} Agendar</button>`)
      + `<div class="agenda"><div>${corpo}</div><div class="pilha">
        <div class="cartao pd">${calendario()}</div>
        <div class="cartao pd"><h3 style="margin-bottom:8px">${E.dia === A.dia(A.hoje()) ? 'Hoje' : A.fData(E.dia)}</h3><div class="conta"><b>${hoje.length}</b><span>agendados</span><b>${conta('confirmado') + conta('chegou') + conta('atendimento') + conta('finalizado')}</b><span>confirmados</span><b>${conta('aconfirmar')}</b><span>a confirmar</span><b>${conta('faltou')}</b><span>${conta('faltou') === 1 ? 'falta' : 'faltas'}</span></div></div>
        <div class="cartao pd"><div class="lin"><h3>Lista de espera</h3><span class="esp"></span><button class="bt p" data-ac="espera">${ic('mais', 'p')}</button></div>
          ${db.espera.map((x) => `<div class="item"><div class="g"><b>${esc(A.cliente(x.clienteId).nome)}</b><span>${esc(A.servico(x.servicoId).nome)}${x.obs ? ' · ' + esc(x.obs) : ''}</span></div><button class="bt p" data-encaixar="${x.id}">Encaixar</button></div>`).join('') || '<p class="sub" style="margin-top:8px">Ninguém esperando vaga.</p>'}</div>
        <div class="cartao pd leg">${Object.values(A.STATUS).slice(0, 6).map((s) => `<div><i style="background:var(--${s.cor === 'cinza' ? 'cinza2' : s.cor === 'ambar' ? 'ambar' : s.cor})"></i>${s.nome}</div>`).join('')}</div>
      </div></div>`;

    const andar = (n) => {
      if (E.visao === 'mes') { const x = A.data(E.dia); x.setMonth(x.getMonth() + n, 1); E.dia = A.dia(x); } else E.dia = A.dia(A.mais(E.dia, n * (E.visao === 'semana' ? 7 : 1)));
      A.desenhar();
    };
    el.onclick = (e) => {
      const t = e.target;
      const ev = t.closest('[data-ag]'); if (ev) return abrir(ev.dataset.ag);
      const dia = t.closest('[data-dia]');
      if (dia && (dia.matches('.cal button') || dia.hasAttribute('data-abrir'))) { E.dia = dia.dataset.dia; E.visao = 'dia'; return A.desenhar(); }
      if (t.closest('[data-visao]')) { E.visao = t.closest('[data-visao]').dataset.visao; return A.desenhar(); }
      if (t.closest('[data-eixo]')) { E.eixo = t.closest('[data-eixo]').dataset.eixo; return A.desenhar(); }
      const enc = t.closest('[data-encaixar]');
      if (enc) { const x = db.espera.find((w) => w.id === enc.dataset.encaixar); return A.novoAgendamento({ clienteId: x.clienteId, servicoId: x.servicoId, dia: E.dia }, () => { db.espera = db.espera.filter((w) => w !== x); A.salvar(); A.redesenhar(); }); }
      const b = t.closest('[data-ac]');
      if (b) {
        const ac = b.dataset.ac;
        if (ac === 'antes') andar(-1);
        if (ac === 'depois') andar(1);
        if (ac === 'mes-' || ac === 'mes+') { const x = A.data(E.dia); x.setMonth(x.getMonth() + (ac === 'mes+' ? 1 : -1), 1); E.dia = A.dia(x); A.desenhar(); }
        if (ac === 'hoje') { E.dia = A.dia(A.hoje()); A.desenhar(); }
        if (ac === 'novo') A.novoAgendamento({ dia: E.dia }, A.redesenhar);
        if (ac === 'bloquear') bloquear();
        if (ac === 'espera') novaEspera();
        return;
      }
      // clique num horário vazio abre o agendamento já com hora e coluna
      const col = t.closest('.gcol');
      if (col) {
        const min = abre + Math.floor((e.clientY - col.getBoundingClientRect().top) / ALT) * 30;
        A.novoAgendamento({ dia: col.dataset.dia, hora: `${String(Math.floor(min / 60)).padStart(2, '0')}:${min % 60 ? '30' : '00'}`, [E.visao === 'dia' && E.eixo === 'sala' ? 'salaId' : 'profId']: col.dataset.col }, A.redesenhar);
      }
    };

    // arrastar o bloco pra outro horário ou outra coluna
    let pega = 0;
    el.ondragstart = (e) => { const b = e.target.closest('[data-ag]'); if (!b) return; pega = e.clientY - b.getBoundingClientRect().top; e.dataTransfer.setData('text/plain', b.dataset.ag); e.dataTransfer.effectAllowed = 'move'; };
    el.ondragover = (e) => { const c = e.target.closest('.gcol'); if (!c) return; e.preventDefault(); A.$$('.gcol.alvo', el).forEach((x) => x !== c && x.classList.remove('alvo')); c.classList.add('alvo'); };
    el.ondragend = () => A.$$('.gcol.alvo', el).forEach((x) => x.classList.remove('alvo'));
    el.ondrop = (e) => {
      const c = e.target.closest('.gcol'); if (!c) return;
      e.preventDefault();
      const a = db.agendamentos.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (!a) return;
      const min = Math.max(abre, Math.min(fecha - a.duracao, abre + Math.round(((e.clientY - pega - c.getBoundingClientRect().top) / ALT) * 30 / 15) * 15));
      const novo = Object.assign({}, a, { inicio: `${c.dataset.dia}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}` });
      if (c.dataset.col) novo[E.eixo === 'sala' ? 'salaId' : 'profId'] = c.dataset.col;
      const bate = conflito(novo);
      const mover = () => { Object.assign(a, { inicio: novo.inicio, profId: novo.profId, salaId: novo.salaId }); A.salvar(); A.redesenhar(); };
      if (bate) A.confirmar('Já tem gente nesse horário', `${bate} Quer encaixar mesmo assim?`, 'Encaixar', mover); else mover();
    };
  };

  // devolve o texto do conflito, ou vazio se o horário está livre
  function conflito(n) {
    const ini = A.data(n.inicio).getTime(), fim = ini + n.duracao * 6e4;
    const outros = A.db.agendamentos.filter((a) => a.id !== n.id && !['cancelado', 'faltou'].includes(a.status) && A.data(a.inicio).getTime() < fim && A.fim(a).getTime() > ini);
    const g = outros.find(geral);
    if (g && n.tipo !== 'bloqueio') return `A clínica está fechada nesse horário (${g.titulo || 'bloqueio'}).`;
    const p = outros.find((a) => n.profId && a.profId === n.profId);
    if (p) return `${A.prof(n.profId).nome} já tem ${p.tipo === 'bloqueio' ? (p.titulo || 'um bloqueio') : A.quem(p).nome} às ${A.fHora(p.inicio)}.`;
    const s = outros.find((a) => n.salaId && a.salaId === n.salaId && a.tipo === 'atendimento');
    if (s) return `A ${A.sala(n.salaId).nome} já está com ${A.quem(s).nome} às ${A.fHora(s.inicio)}.`;
    return '';
  }

  A.novoAgendamento = (pre = {}, depois) => {
    const db = A.db, edita = pre.id ? pre : null;
    const dia = edita ? edita.inicio.slice(0, 10) : pre.dia || A.dia(A.hoje());
    const hora = edita ? A.fHora(edita.inicio) : pre.hora || '09:00';
    const al = pre.clienteId ? A.alertas(pre.clienteId) : [];
    const pacs = pre.clienteId ? db.pacotes.filter((p) => p.clienteId === pre.clienteId && p.usadas < p.total) : [];
    A.janela({
      titulo: edita ? 'Editar agendamento' : 'Agendar', salvar: edita ? 'Salvar' : 'Agendar',
      corpo: `${al.length ? `<div class="alerta">${ic('alerta')}<span>Atenção: ${esc(al.join(' · '))}</span></div>` : ''}
        <div class="g2">${A.campo('Cliente', A.seletorCliente(pre.clienteId, edita ? A.quem(edita).nome : ''))}${A.campo('WhatsApp (se for nova)', '<input name="telefone" inputmode="tel" placeholder="(21) 99999-0000">')}</div>
        <div class="g2">${A.campo('Serviço', `<select name="servicoId">${A.opcoes(db.servicos, pre.servicoId || 'av')}</select>`)}${A.campo('Duração (minutos)', `<input name="duracao" type="number" min="15" step="15" value="${edita ? edita.duracao : A.servico(pre.servicoId || 'av').duracao}">`)}</div>
        <div class="g2">${A.campo('Dia', `<input name="dia" type="date" required value="${dia}">`)}${A.campo('Hora', `<input name="hora" type="time" step="900" required value="${hora}">`)}</div>
        <div class="g2">${A.campo('Profissional', `<select name="profId">${A.opcoes(db.profissionais, pre.profId || db.profissionais[0].id)}</select>`)}${A.campo('Sala', `<select name="salaId">${A.opcoes(db.salas, pre.salaId || '', 'Sem sala')}</select>`)}</div>
        ${pacs.length ? A.campo('Usar sessão de pacote', `<select name="pacoteId">${A.opcoes(pacs.map((p) => ({ id: p.id, nome: `${p.nome} (${p.usadas} de ${p.total})` })), pre.pacoteId || '', 'Não, é avulso')}</select>`) : ''}
        ${A.campo('Observação', `<input name="obs" value="${esc(edita ? edita.obs : '')}" placeholder="Opcional">`)}`,
      aoAbrir: (form) => { form.servicoId.onchange = () => { form.duracao.value = A.servico(form.servicoId.value).duracao; }; },
      aoSalvar: (f) => {
        // na edição, se o nome não mudou, o horário continua de quem era: duas clientes podem ter o mesmo nome, e pedido do link ainda nem tem ficha
        const mesma = !!edita && f.clienteNome.trim().toLowerCase() === A.quem(edita).nome.trim().toLowerCase();
        const c = mesma ? A.quem(edita) : A.clientePorNome(f.clienteNome, f.telefone);
        const n = Object.assign(edita ? Object.assign({}, edita) : { id: A.id(), tipo: 'atendimento', status: 'aconfirmar' }, { clienteId: c.id, servicoId: f.servicoId, profId: f.profId, salaId: f.salaId, inicio: `${f.dia}T${f.hora}`, duracao: Number(f.duracao) || 30, obs: f.obs, pacoteId: f.pacoteId || (edita && edita.pacoteId) || '' });
        const gravar = () => {
          // trocou a dona de um horário que veio pelo link: ele deixa de ser o pedido daquela pessoa, e o código dela para de valer
          if (edita && !mesma && edita.origem === 'online') ['origem', 'nomeInformado', 'telefoneInformado', 'canal'].forEach((k) => { delete n[k]; delete edita[k]; });
          if (edita) Object.assign(edita, n); else db.agendamentos.push(n);
          A.salvar(); A.aviso(edita ? 'Agendamento alterado' : `Agendado: ${c.nome.split(' ')[0]}, ${A.quando(n.inicio)}`);
          (depois || A.redesenhar)(edita || n);
        };
        const bate = conflito(n);
        if (bate) { setTimeout(() => A.confirmar('Já tem gente nesse horário', `${bate} Quer encaixar mesmo assim?`, 'Encaixar', gravar), 0); return; }
        gravar();
      },
    });
  };

  function bloquear() {
    A.janela({
      titulo: 'Bloquear horário', salvar: 'Bloquear',
      corpo: `${A.campo('Motivo', '<input name="titulo" required data-nome="motivo" placeholder="Almoço, reunião, folga, férias">')}
        ${A.campo('Pra quem', `<select name="profId">${A.opcoes(A.db.profissionais, A.db.profissionais[0].id)}<option value="">Todo mundo (feriado, clínica fechada)</option></select>`)}
        <label class="lin"><input type="checkbox" name="inteiro"> O dia inteiro</label>
        <div class="g3" data-horas>${A.campo('Dia', `<input name="dia" type="date" required value="${E.dia}">`)}${A.campo('Hora', '<input name="hora" type="time" required value="12:00">')}${A.campo('Minutos', '<input name="duracao" type="number" min="15" max="720" step="15" value="60">')}</div>
        <div class="g2" data-dias hidden>${A.campo('Do dia', `<input name="de" type="date" value="${E.dia}">`)}${A.campo('Até o dia', `<input name="ate" type="date" value="${E.dia}">`)}</div>
        <p class="sub">Horário bloqueado também some do link de agendamento.</p>`,
      aoAbrir: (form) => { form.inteiro.onchange = () => { A.$('[data-horas]', form).hidden = form.inteiro.checked; A.$('[data-dias]', form).hidden = !form.inteiro.checked; }; },
      aoSalvar: (f) => {
        const novo = (dia, hora, extra) => A.db.agendamentos.push(Object.assign({ id: A.id(), tipo: 'bloqueio', titulo: f.titulo, profId: f.profId, salaId: '', status: '', inicio: `${dia}T${hora}` }, extra));
        if (f.inteiro) {
          // um bloqueio por dia, marcado como dia inteiro: vale mesmo que o horário da clínica mude depois
          const abre = minutos(A.db.clinica.abre), fecha = minutos(A.db.clinica.fecha), fim = f.ate && f.ate >= f.de ? f.ate : f.de;
          if (A.diasEntre(f.de, fim) > 60) { A.aviso('Bloqueie no máximo 60 dias de uma vez'); return false; }
          for (let d = A.data(f.de); A.dia(d) <= fim; d = A.mais(d, 1)) novo(A.dia(d), A.db.clinica.abre, { duracao: Math.max(60, fecha - abre), diaInteiro: true });
        } else novo(f.dia, f.hora, { duracao: Math.min(720, Number(f.duracao) || 60) });
        A.salvar(); A.redesenhar();
      },
    });
  }
  function novaEspera() {
    A.janela({
      titulo: 'Colocar na lista de espera', salvar: 'Adicionar',
      corpo: `${A.campo('Cliente', A.seletorCliente())}${A.campo('Serviço', `<select name="servicoId">${A.opcoes(A.db.servicos, 'av')}</select>`)}${A.campo('Quando ela pode', '<input name="obs" placeholder="Só à tarde, qualquer dia">')}`,
      aoSalvar: (f) => { A.db.espera.push({ id: A.id(), clienteId: A.clientePorNome(f.clienteNome).id, servicoId: f.servicoId, obs: f.obs }); A.salvar(); A.redesenhar(); },
    });
  }

  // detalhe do agendamento: trocar status, avisar no WhatsApp, editar, cancelar
  function abrir(id) {
    const db = A.db, a = db.agendamentos.find((x) => x.id === id); if (!a) return;
    if (a.tipo === 'bloqueio') return A.confirmar(a.titulo || 'Bloqueio', `${a.profId ? A.prof(a.profId).nome : 'Todo mundo'}, ${A.fLonga(a.inicio)} às ${A.fHora(a.inicio)}, por ${a.duracao >= 120 ? Math.round(a.duracao / 60) + ' horas' : a.duracao + ' minutos'}. Quer liberar esse horário?`, 'Liberar horário', () => { db.agendamentos = db.agendamentos.filter((x) => x !== a); A.salvar(); A.redesenhar(); });
    if (A.ePedido(a)) return A.abrirPedido(a);
    const c = A.cliente(a.clienteId), s = A.servico(a.servicoId), al = A.alertas(c.id), pac = db.pacotes.find((p) => p.id === a.pacoteId);
    const texto = A.textoModelo(db.modelos[0].texto, c.id, { servico: s.nome.toLowerCase(), quando: A.quando(a.inicio) });
    A.janela({
      titulo: c.nome, salvar: false,
      extra: '<button type="button" class="bt perigo" data-st="cancelado">Cancelar horário</button>',
      corpo: `${al.length ? `<div class="alerta">${ic('alerta')}<span>Atenção: ${esc(al.join(' · '))}</span></div>` : ''}
        <div><b>${esc(s.nome)}</b> com ${esc(A.prof(a.profId).nome)}${a.salaId ? ', ' + esc(A.sala(a.salaId).nome) : ''}<br><span class="sub">${A.fLonga(a.inicio)}, das ${A.fHora(a.inicio)} às ${A.fHora(A.fim(a))}${pac ? ` · sessão ${Math.min(pac.total, pac.usadas + (a.status === 'finalizado' ? 0 : 1))} de ${pac.total} do pacote` : ''}${a.obs ? ' · ' + esc(a.obs) : ''}</span></div>
        ${a.origem === 'online' ? `<div class="nota">${ic('link', 'p')}<span>Pedido feito pelo link${a.criadoEm ? `, dia ${A.fData(a.criadoEm)} às ${A.fHora(a.criadoEm)}` : ''}.${a.nomeInformado && a.nomeInformado.trim().toLowerCase() !== c.nome.trim().toLowerCase() ? ` No link a pessoa escreveu "${esc(a.nomeInformado)}".` : ''}</span></div>` : ''}
        <div><span class="sub">Status</span><div class="lin" style="flex-wrap:wrap;margin-top:6px">${Object.entries(A.STATUS).filter(([k]) => k !== 'cancelado').map(([k, v]) => `<button type="button" class="bt p ${a.status === k ? 'cor' : ''}" data-st="${k}">${v.nome}</button>`).join('')}</div></div>
        <div class="g2"><a class="bt" target="_blank" rel="noopener" href="${A.zap(c.telefone, texto)}">${ic('zap', 'p')} Confirmar no WhatsApp</a><button type="button" class="bt" data-editar>${ic('lapis', 'p')} Editar ou remarcar</button></div>
        <a class="bt" href="#/clientes/${c.id}" data-fechar>Abrir a ficha</a>`,
      aoAbrir: (form, fechar) => {
        form.onclick = (e) => {
          const st = e.target.closest('[data-st]');
          if (st) { fechar(); mudarStatus(a, st.dataset.st); }
          if (e.target.closest('[data-editar]')) { fechar(); A.novoAgendamento(a, A.redesenhar); }
        };
      },
    });
  }

  // finalizar dá baixa na sessão do pacote ou pergunta o recebimento
  function mudarStatus(a, st) {
    const db = A.db, c = A.cliente(a.clienteId), s = A.servico(a.servicoId), antes = a.status;
    // a cliente cancelou pelo link e a recepção está reabrindo de propósito: o banco só aceita com essa marca
    if (a.canceladoPor === 'cliente' && st !== 'cancelado') a.canceladoPor = 'reaberto';
    if (st === 'cancelado' && antes !== 'cancelado' && !a.canceladoPor) Object.assign(a, { canceladoPor: 'clinica', canceladoEm: A.agora() });
    a.status = st; A.salvar(); A.redesenhar();
    if (st !== 'finalizado' || antes === 'finalizado') return;
    const baixa = (p) => { p.usadas += 1; a.pacoteId = p.id; A.salvar(); A.redesenhar(); A.aviso(`Sessão ${p.usadas} de ${p.total} baixada no pacote`); };
    const receber = () => {
      if (!s.preco) return;
      A.janela({
        titulo: 'Receber de ' + c.nome.split(' ')[0], salvar: 'Lançar recebimento',
        corpo: `<div class="g2">${A.campo('Valor', `<input name="valor" type="number" min="0" step="0.01" required data-nome="valor" value="${s.preco}">`)}${A.campo('Forma de pagamento', `<select name="forma">${A.opcoesTexto(A.FORMAS)}</select>`)}</div><p class="sub">Se ela já pagou antes ou vai pagar depois, é só cancelar.</p>`,
        aoSalvar: (f) => { db.lancamentos.push({ id: A.id(), tipo: 'receita', descricao: s.nome, valor: Number(f.valor), forma: f.forma, data: A.agora(), clienteId: c.id, categoria: 'Atendimento' }); A.salvar(); A.redesenhar(); A.aviso('Recebimento lançado'); },
      });
    };
    const pac = db.pacotes.find((p) => p.id === a.pacoteId && p.usadas < p.total);
    if (pac) return baixa(pac);
    // horário sem pacote marcado (o do link sempre chega assim), mas ela tem pacote ativo desse serviço: pergunta antes de cobrar
    const dela = db.pacotes.find((p) => p.clienteId === a.clienteId && p.servicoId === a.servicoId && p.usadas < p.total);
    if (dela) return A.janela({ titulo: 'Baixar do pacote?', salvar: 'Baixar do pacote', corpo: `<p class="txt">${esc(c.nome.split(' ')[0])} tem o pacote ${esc(dela.nome)}, com ${dela.usadas} de ${dela.total} sessões usadas. Esta foi a sessão ${dela.usadas + 1}?</p>`, extra: '<button type="button" class="bt" data-avulso>Não, cobrar avulso</button>', aoAbrir: (form, fechar) => { A.$('[data-avulso]', form).onclick = () => { fechar(); receber(); }; }, aoSalvar: () => baixa(dela) });
    receber();
  }
  A.abrirAgendamento = abrir;
})();
