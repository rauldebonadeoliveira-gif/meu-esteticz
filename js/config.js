// Configurações: clínica e horários, equipe, serviços, salas, etapas do funil, mensagens prontas, o link de agendamento e a conta.
(function () {
  const A = window.App, { esc, ic } = A;
  const E = (A.cfgEstado = { aba: 'clinica' });
  const ABAS = [['clinica', 'Clínica'], ['equipe', 'Equipe'], ['servicos', 'Serviços'], ['salas', 'Salas'], ['online', 'Agendamento online'], ['funil', 'Funil'], ['mensagens', 'Mensagens'], ['dados', 'Conta e dados']];

  // janela genérica de cadastro: campos = [[chave, rótulo, tipo]]
  function editar(titulo, lista, item, campos, padrao) {
    A.janela({
      titulo: (item ? 'Editar ' : 'Novo: ') + titulo,
      extra: item && titulo !== 'etapa' ? '<button type="button" class="bt perigo" data-apagar>Excluir</button>' : '',
      corpo: campos.map(([k, r, tipo]) => A.campo(r, tipo === 'texto' ? `<textarea name="${k}" required data-nome="${esc(r)}">${esc(item ? item[k] : '')}</textarea>` : `<input name="${k}" ${tipo === 'num' ? 'type="number" min="0" step="any"' : ''} ${k === 'nome' ? 'required data-nome="nome"' : ''} value="${esc(item ? item[k] : (padrao || {})[k] || '')}">`)).join(''),
      aoAbrir: (form, fechar) => { const ap = A.$('[data-apagar]', form); if (ap) ap.onclick = () => { if (lista.length <= 1) return A.aviso('Precisa sobrar pelo menos um'); lista.splice(lista.indexOf(item), 1); A.salvar(); fechar(); A.redesenhar(); }; },
      aoSalvar: (f) => {
        campos.forEach(([k, , tipo]) => { if (tipo === 'num') f[k] = Number(f[k]) || 0; });
        if (item) Object.assign(item, f); else lista.push(Object.assign({ id: A.id() }, f));
        A.salvar(); A.redesenhar();
      },
    });
  }
  const tabela = (cab, linhas, chave) => `<div class="cartao rolar"><table class="tb"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>${linhas.map(([id, ...cs]) => `<tr data-ed="${chave}:${id}" style="cursor:pointer">${cs.map((c) => `<td>${c}</td>`).join('')}<td class="dir">${ic('lapis', 'p')}</td></tr>`).join('')}</tbody></table></div>`;

  /* ---------- dias e horários ---------- */
  const ORDEM = [1, 2, 3, 4, 5, 6, 0]; // a semana começa na segunda
  // quadro da semana: um dia por linha, com liga e desliga. pre separa os campos da clínica dos do profissional.
  const quadro = (exp, pre) => `<div class="semana">${ORDEM.map((d) => {
    const par = exp[d];
    return `<div class="dia ${par ? '' : 'off'}"><label class="lin"><input type="checkbox" name="${pre}on${d}" ${par ? 'checked' : ''}><b>${A.SEMANA[d]}</b></label>
      <input type="time" step="900" name="${pre}de${d}" value="${par ? par[0] : A.db.clinica.abre}" aria-label="Abre às"><span>às</span><input type="time" step="900" name="${pre}ate${d}" value="${par ? par[1] : A.db.clinica.fecha}" aria-label="Fecha às"></div>`;
  }).join('')}</div>`;
  const lerQuadro = (f, pre) => {
    const e = {};
    for (let d = 0; d < 7; d += 1) e[d] = f[`${pre}on${d}`] && f[`${pre}de${d}`] < f[`${pre}ate${d}`] ? [f[`${pre}de${d}`], f[`${pre}ate${d}`]] : null;
    return e;
  };
  const apagaDia = (e) => { const dia = e.target.closest('.dia'); if (dia && e.target.type === 'checkbox') dia.classList.toggle('off', !e.target.checked); };
  const resumoDias = (exp) => {
    const abertos = ORDEM.filter((d) => exp[d]);
    if (!abertos.length) return 'não atende';
    const iguais = abertos.every((d) => exp[d].join() === exp[abertos[0]].join());
    return abertos.map((d) => A.SEMANA[d].slice(0, 3)).join(', ') + (iguais ? ` · ${exp[abertos[0]][0]} às ${exp[abertos[0]][1]}` : '');
  };
  // a grade da agenda vai da abertura mais cedo ao fechamento mais tarde, de qualquer dia e de qualquer profissional
  function ajustarFaixa() {
    const db = A.db, pares = [];
    [null, ...db.profissionais].forEach((p) => Object.values(A.expediente(p)).forEach((par) => { if (par) pares.push(par); }));
    if (!pares.length) return;
    db.clinica.abre = pares.map((p) => p[0]).sort()[0];
    db.clinica.fecha = pares.map((p) => p[1]).sort().pop();
  }

  /* ---------- profissional e serviço têm janela própria, por causa do link ---------- */
  function editarProf(p) {
    const db = A.db, proprio = !!(p && p.expediente), al = p && 'almoco' in p ? (p.almoco ? 'proprio' : 'sem') : 'clinica', hora = p && p.almoco ? p.almoco : ['12:00', '13:00'];
    A.janela({
      titulo: p ? 'Editar profissional' : 'Novo profissional',
      extra: p ? '<button type="button" class="bt perigo" data-apagar>Excluir</button>' : '',
      corpo: `<div class="g2">${A.campo('Nome', `<input name="nome" required data-nome="nome" value="${esc(p ? p.nome : '')}">`)}${A.campo('Área', `<input name="area" value="${esc(p ? p.area : '')}" placeholder="Injetáveis, laser, estética facial">`)}</div>
        <label class="lin"><input type="checkbox" name="online" ${!p || p.online !== false ? 'checked' : ''}> Pode aparecer no link de agendamento</label>
        <label class="lin"><input type="checkbox" name="proprio" ${proprio ? 'checked' : ''}> Atende em dias ou horários diferentes dos da clínica</label>
        <div data-quadro ${proprio ? '' : 'hidden'}>${quadro(A.expediente(p), 'p')}</div>
        ${A.campo('Intervalo de almoço', `<select name="almoco"><option value="clinica" ${al === 'clinica' ? 'selected' : ''}>O mesmo da clínica</option><option value="sem" ${al === 'sem' ? 'selected' : ''}>Não faz intervalo</option><option value="proprio" ${al === 'proprio' ? 'selected' : ''}>Outro horário</option></select>`)}
        <div class="dia" data-almoco ${al === 'proprio' ? '' : 'hidden'} style="max-width:320px"><b>Almoço</b><input type="time" step="900" name="almocoDe" value="${hora[0]}" aria-label="Começo do almoço"><span>às</span><input type="time" step="900" name="almocoAte" value="${hora[1]}" aria-label="Fim do almoço"></div>`,
      aoAbrir: (form, fechar) => {
        form.onchange = (e) => {
          if (e.target.name === 'proprio') A.$('[data-quadro]', form).hidden = !e.target.checked;
          if (e.target.name === 'almoco') A.$('[data-almoco]', form).hidden = e.target.value !== 'proprio';
          apagaDia(e);
        };
        const ap = A.$('[data-apagar]', form);
        if (ap) ap.onclick = () => { if (db.profissionais.length <= 1) return A.aviso('Precisa sobrar pelo menos um'); db.profissionais.splice(db.profissionais.indexOf(p), 1); A.salvar(); fechar(); A.redesenhar(); };
      },
      aoSalvar: (f) => {
        const dados = { nome: f.nome.trim(), area: (f.area || '').trim(), online: !!f.online };
        if (f.proprio) {
          dados.expediente = lerQuadro(f, 'p');
          if (!Object.values(dados.expediente).some(Boolean)) { A.aviso('Marque pelo menos um dia de atendimento'); return false; }
        }
        if (f.almoco === 'proprio' && !(f.almocoDe < f.almocoAte)) { A.aviso('O almoço precisa terminar depois de começar'); return false; }
        const alvo = p || Object.assign({ id: A.id() }, dados);
        Object.assign(alvo, dados);
        if (!f.proprio) delete alvo.expediente;
        // sem a chave, vale o almoço da clínica; null é "não faz intervalo"
        if (f.almoco === 'clinica') delete alvo.almoco; else alvo.almoco = f.almoco === 'sem' ? null : [f.almocoDe, f.almocoAte];
        if (!p) db.profissionais.push(alvo);
        ajustarFaixa(); A.salvar(); A.redesenhar();
      },
    });
  }

  // quem pode atender um serviço pelo link: os marcados em "quem faz" que aparecem no link. Sem ninguém marcado, só vale se a clínica tem um profissional só.
  const doLink = () => A.db.profissionais.filter((p) => p.online !== false);
  const quemFazLink = (s) => { const ps = doLink(), m = Array.isArray(s.profs) ? s.profs : []; return m.length ? ps.filter((p) => m.includes(p.id)) : ps.length === 1 ? ps : []; };
  const quemFaz = (s) => { const n = (Array.isArray(s.profs) ? s.profs : []).map((id) => A.db.profissionais.find((p) => p.id === id)).filter(Boolean); return n.length ? n.map((p) => esc(p.nome)).join(', ') : A.db.profissionais.length === 1 ? esc(A.db.profissionais[0].nome) : 'ninguém marcado'; };
  const LINK = { todos: 'qualquer pessoa', clientes: 'só quem já é cliente' };

  function editarServico(s) {
    const db = A.db, tem = (lista, id) => Array.isArray(lista) && lista.includes(id), atual = s && LINK[s.link] ? s.link : '';
    A.janela({
      titulo: s ? 'Editar serviço' : 'Novo serviço',
      extra: s ? '<button type="button" class="bt perigo" data-apagar>Excluir</button>' : '',
      corpo: `${A.campo('Nome', `<input name="nome" required data-nome="nome" value="${esc(s ? s.nome : '')}">`)}
        <div class="g3">${A.campo('Duração (minutos)', `<input name="duracao" type="number" min="5" max="720" step="5" required data-nome="duração" value="${s ? s.duracao : 60}">`)}${A.campo('Preço', `<input name="preco" type="number" min="0" step="0.01" value="${s ? s.preco : 0}">`)}${A.campo('Retorno em (dias)', `<input name="retorno" type="number" min="0" step="1" value="${s ? s.retorno || 0 : 0}">`)}</div>
        <div><span class="rot">Quem faz</span><div class="marcas">${db.profissionais.map((p) => `<label><input type="checkbox" name="prof_${esc(p.id)}" ${tem(s && s.profs, p.id) ? 'checked' : ''}> ${esc(p.nome)}</label>`).join('')}</div></div>
        ${A.campo('No link de agendamento', `<select name="link"><option value="">Não aparece</option><option value="todos" ${atual === 'todos' ? 'selected' : ''}>Qualquer pessoa pode pedir horário</option><option value="clientes" ${atual === 'clientes' ? 'selected' : ''}>Aparece como "pra quem já é cliente"</option></select>`)}
        <p class="sub">Pra quem nunca veio, o mais seguro é deixar só a avaliação aberta a qualquer pessoa. O resto chega como pedido e você decide se aceita.</p>
        ${A.campo('Explicação curta pra cliente', `<input name="descricao" maxlength="140" value="${esc(s ? s.descricao || '' : '')}" placeholder="Aparece no link, embaixo do nome do serviço">`)}`,
      aoAbrir: (form, fechar) => {
        const ap = A.$('[data-apagar]', form);
        if (ap) ap.onclick = () => { if (db.servicos.length <= 1) return A.aviso('Precisa sobrar pelo menos um'); db.servicos.splice(db.servicos.indexOf(s), 1); A.salvar(); fechar(); A.redesenhar(); };
      },
      aoSalvar: (f) => {
        const profs = db.profissionais.filter((p) => f['prof_' + p.id]).map((p) => p.id);
        if (f.link && !profs.length && db.profissionais.length > 1) { A.aviso('Marque quem faz esse serviço. O link nunca escolhe o profissional sozinho.'); return false; }
        const dados = { nome: f.nome.trim(), duracao: Math.min(720, Math.max(5, Math.round(Number(f.duracao)) || 30)), preco: Number(f.preco) || 0, retorno: Math.max(0, Math.round(Number(f.retorno)) || 0), descricao: (f.descricao || '').trim(), link: f.link || '', profs };
        if (s) { Object.assign(s, dados); delete s.salas; delete s.online; } else db.servicos.push(Object.assign({ id: A.id() }, dados));
        A.salvar(); A.redesenhar();
      },
    });
  }

  /* ---------- link de agendamento ---------- */
  // vira endereço: sem acento, minúsculo, só letra, número e traço
  const enderecar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  const escolha = (nome, valor, ops) => `<select name="${nome}">${ops.map(([v, t]) => `<option value="${v}" ${String(v) === String(valor) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const gravarOnline = (novo) => { A.db.clinica.online = Object.assign({}, A.online(), novo); A.salvar(); };
  const servicosDoLink = () => A.db.servicos.filter((s) => LINK[s.link]);
  // horários de pé que chegaram pelo link: apagar tudo levaria junto reserva que a cliente acha que tem
  const reservasDoLink = () => A.db.agendamentos.filter((a) => a.origem === 'online' && a.inicio >= A.agora() && ['aconfirmar', 'confirmado'].includes(a.status)).length;
  // o que falta pro link poder ser ligado, em palavras da dona da clínica. Cada item diz em que aba resolve.
  function faltaPraLigar() {
    const c = A.db.clinica, o = A.online(), f = [];
    if (A.modo !== 'nuvem') return [['Entrar na sua conta. Na demonstração o link não funciona, porque os horários precisam estar no banco.', '']];
    if (c.demo) f.push(['Começar do zero. A conta ainda está com as clientes inventadas da demonstração, e o link mostraria uma agenda que não é a sua.', 'dados']);
    if (!o.endereco) f.push(['Escolher o endereço do link e salvar, aqui em cima.', '']);
    if (A.soNumeros(c.whatsapp).length !== 11) f.push(['Preencher o WhatsApp da clínica, celular com DDD. É por ele que a cliente fala com vocês.', 'clinica']);
    if (!c.expediente) f.push(['Conferir e salvar os dias e horários de atendimento.', 'clinica']);
    const sv = servicosDoLink();
    if (!sv.length) f.push(['Escolher pelo menos um serviço pra aparecer no link.', 'servicos']);
    const sem = sv.filter((s) => !quemFazLink(s).length);
    if (sem.length) f.push([`Marcar quem faz: ${sem.map((s) => s.nome).join(', ')}.`, 'servicos']);
    return f;
  }
  const proximosFeriados = (dias) => { const l = []; for (let i = 0; i <= dias; i += 1) { const d = A.dia(A.mais(A.hoje(), i)), n = A.feriado(d); if (n) l.push([d, n]); } return l; };
  const NOME_ABA = { clinica: 'Clínica', servicos: 'Serviços', dados: 'Conta e dados', equipe: 'Equipe' };

  function abaOnline() {
    const o = A.online(), falta = faltaPraLigar(), link = o.endereco ? A.linkOnline(o.endereco) : '', junta = link.includes('?') ? '&' : '?';
    const sv = servicosDoLink(), fer = proximosFeriados(o.janelaDias + 30), abertos = Array.isArray(o.abreFeriados) ? o.abreFeriados : [];
    return `<div class="pilha" style="max-width:680px">
      <div class="cartao pd pilha"><div class="lin"><h3>Link de agendamento</h3><span class="esp"></span>${A.chip(o.ligado ? 'ligado' : 'desligado', o.ligado ? 'verde' : 'cinza')}</div>
        <p class="txt">A cliente abre o link, escolhe o serviço, o dia e a hora e pede o horário. O pedido segura a vaga na agenda e aparece no Início pra você aceitar ou recusar. Serve pra bio do Instagram e pra mandar pra quem pede horário.</p>
        <form data-form="endereco" class="pilha">${A.campo('Endereço do link', `<div class="lin"><input name="endereco" value="${esc(o.endereco || enderecar(A.db.clinica.nome))}" maxlength="40" autocapitalize="off" spellcheck="false" placeholder="nome-da-clinica" style="flex:1"><button class="bt">Salvar endereço</button></div>`)}</form>
        ${link ? `<div class="linkbox"><a href="${esc(link)}" target="_blank" rel="noopener">${esc(link.replace(/^https?:[/][/]/, ''))}</a><button class="bt p" data-copiar="${esc(link)}">Copiar</button></div>` : ''}
        ${falta.length ? `<div class="nota" style="align-items:flex-start">${ic('alerta', 'p')}<div class="pilha" style="gap:6px"><b>Falta pra ligar:</b>${falta.map(([t, aba]) => `<div>${esc(t)}${aba ? ` <button class="bt p" data-aba="${aba}">Abrir ${NOME_ABA[aba]}</button>` : ''}</div>`).join('')}</div></div>`
    : `<p class="sub">${sv.length} ${sv.length === 1 ? 'serviço aparece' : 'serviços aparecem'} no link. Atende ${esc(resumoDias(A.expediente()))}.</p>`}
        <div class="lin">${o.ligado ? '<button class="bt" data-ac="desligar">Desligar o link</button>' : `<button class="bt pri" data-ac="ligar" ${falta.length ? 'disabled' : ''}>Conferir e ligar o link</button>`}</div></div>
      ${link ? `<div class="cartao pd pilha"><h3>De onde vem cada pedido</h3><p class="sub">Use um link pra cada lugar. O pedido chega dizendo de onde veio, e a origem da cliente nova já entra certa no relatório.</p>
        ${[['instagram', 'Bio do Instagram'], ['whatsapp', 'WhatsApp'], ['google', 'Perfil no Google'], ['anuncio', 'Anúncio']].map(([k, n]) => `<div class="linkbox"><span style="flex:1;min-width:0"><b>${n}</b></span><button class="bt p" data-copiar="${esc(link + junta + 'o=' + k)}">Copiar link</button></div>`).join('')}</div>` : ''}
      <form class="cartao pd pilha" data-form="online"><h3>Regras</h3>
        <div class="g2">${A.campo('Antecedência mínima pra pedir horário', escolha('antecedenciaMin', o.antecedenciaMin, [[120, '2 horas'], [240, '4 horas'], [720, '12 horas'], [1440, '1 dia'], [2880, '2 dias']]))}
        ${A.campo('Até quantos dias pra frente', escolha('janelaDias', o.janelaDias, [[7, '7 dias'], [15, '15 dias'], [30, '30 dias'], [60, '60 dias'], [90, '90 dias']]))}</div>
        ${A.campo('A cliente pode cancelar pelo link até', escolha('cancelaAteHoras', o.cancelaAteHoras, [[2, '2 horas antes'], [12, '12 horas antes'], [24, '1 dia antes'], [48, '2 dias antes']]))}
        <label class="lin"><input type="checkbox" name="mostrarPreco" ${o.mostrarPreco ? 'checked' : ''}> Mostrar o preço dos serviços no link</label>
        ${A.campo('Aviso pra cliente', `<textarea name="aviso" maxlength="600" placeholder="Chegue 10 minutos antes. Com mais de 15 minutos de atraso, o horário precisa ser remarcado.">${esc(o.aviso)}</textarea>`)}
        <div><button class="bt pri">Salvar regras</button></div></form>
      <div class="cartao pd pilha"><h3>Feriados</h3><p class="sub">Nesses dias o link não oferece horário. Se a clínica abre, marque aqui.</p>
        ${fer.map(([d, n]) => `<label class="lin"><input type="checkbox" data-feriado="${d}" ${abertos.includes(d) ? 'checked' : ''}><span style="flex:1">${A.fData(d)}, ${A.semana(d)} · ${esc(n)}</span><span class="sub">${abertos.includes(d) ? 'a clínica abre' : 'fechado no link'}</span></label>`).join('') || '<p class="sub">Nenhum feriado nos próximos dias.</p>'}</div></div>`;
  }
  const MOTIVO = { ocupado: 'Esse endereço já é de outra clínica. Tente outro.', reservado: 'Esse nome não pode ser usado como endereço. Tente outro.', formato: 'Use só letras, números e traço, com pelo menos 3 letras.', limite: 'Você trocou o endereço muitas vezes hoje. Tente de novo mais tarde.', proibido: 'Sua conta não pode mudar isso.', demonstracao: 'Comece do zero antes de ligar o link: a conta ainda está com a demonstração.', sem_endereco: 'Escolha o endereço do link antes de ligar.', sem_horario: 'Salve os dias e horários de atendimento antes de ligar.', sem_rede: 'Sem conexão. Tente de novo quando a internet voltar.' };
  const falhou = (x, padrao) => A.aviso(MOTIVO[x && x.motivo] || (A.nuvem.semRede(x) ? MOTIVO.sem_rede : padrao), 5000);
  async function salvarEndereco(texto) {
    const e = enderecar(texto);
    if (e.length < 3) return A.aviso('O endereço precisa de pelo menos 3 letras');
    if (A.modo !== 'nuvem') return A.aviso('Entre na sua conta pra escolher o endereço do link');
    if (e === A.online().endereco) return A.aviso('Esse já é o endereço do link');
    try { gravarOnline({ endereco: await A.nuvem.gravarEndereco(e) }); A.desenhar(); A.aviso('Endereço salvo. O endereço antigo continua abrindo a sua clínica.'); } catch (x) { falhou(x, 'Não deu pra salvar esse endereço'); }
  }
  // antes de ligar, a dona vê exatamente o que a cliente vai ver. Só liga depois do "está certo".
  function conferirELigar() {
    const db = A.db, c = db.clinica, o = A.online(), exp = A.expediente();
    const linha = (rot, valor) => `<div class="lin" style="align-items:flex-start"><span class="sub" style="width:108px;flex:none">${rot}</span><span style="flex:1;min-width:0">${valor}</span></div>`;
    const horas = [1, 2, 3, 4, 5, 6, 0].map((d) => `${A.SEMANA[d].slice(0, 3)} ${exp[d] ? exp[d].join(' às ') : 'fechado'}`).join(' · ');
    const tempo = o.antecedenciaMin >= 1440 ? `${o.antecedenciaMin / 1440} ${o.antecedenciaMin === 1440 ? 'dia' : 'dias'}` : `${o.antecedenciaMin / 60} horas`;
    A.janela({
      titulo: 'Confira o que a cliente vai ver', salvar: 'Está certo, ligar o link', largo: true,
      corpo: `${linha('Clínica', `<b>${esc(c.nome)}</b>${c.endereco ? '<br>' + esc(c.endereco) : '<br><span class="sub">sem endereço</span>'}`)}
        ${linha('WhatsApp', esc(c.whatsapp))}
        ${linha('Atende', `${esc(horas)}<br>${c.almoco ? `Almoço das ${c.almoco[0]} às ${c.almoco[1]}` : 'Sem intervalo de almoço'}`)}
        ${linha('Serviços', servicosDoLink().map((s) => `<b>${esc(s.nome)}</b>, ${s.duracao} min${o.mostrarPreco && s.preco ? ', ' + A.brl(s.preco) : ''}, com ${quemFazLink(s).map((p) => esc(p.nome)).join(' ou ')}${s.link === 'clientes' ? ' <span class="sub">(pra quem já é cliente)</span>' : ''}`).join('<br>'))}
        ${linha('Regras', `Pedido com pelo menos ${tempo} de antecedência, até ${o.janelaDias} dias pra frente. ${o.mostrarPreco ? 'Preço aparece.' : 'Preço não aparece.'} Feriado nacional fechado.`)}
        ${o.aviso ? linha('Aviso', esc(o.aviso)) : ''}
        <p class="sub">Todo pedido chega no Início como "Pedidos pelo link" e segura a vaga até você aceitar ou recusar.</p>`,
      aoSalvar: () => {
        // o banco usa o fuso da clínica pra saber que horas são; fica gravado o deste aparelho
        let fuso = '';
        try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* segue com o padrão do banco */ }
        if (fuso && !c.fuso) c.fuso = fuso;
        A.salvar();
        A.nuvem.ligarLink(true).then(() => { gravarOnline({ ligado: true }); A.desenhar(); A.aviso('Link ligado. Já dá pra divulgar.', 5000); }, (x) => falhou(x, 'Não deu pra ligar o link agora'));
      },
    });
  }
  const desligar = () => A.confirmar('Desligar o link', 'Quem abrir o link vai ver que a clínica não está marcando por ali agora, com o botão do WhatsApp. Os horários já pedidos continuam na agenda.', 'Desligar',
    () => { A.nuvem.ligarLink(false).then(() => { gravarOnline({ ligado: false }); A.desenhar(); }, (x) => falhou(x, 'Não deu pra desligar agora')); });

  A.telas.config = (el) => {
    const db = A.db; let corpo = '';
    if (E.aba === 'clinica') {
      const al = db.clinica.almoco;
      corpo = `<form class="cartao pd pilha" data-form="clinica" style="max-width:680px">
        ${A.campo('Nome da clínica', `<input name="nome" required value="${esc(db.clinica.nome)}">`)}
        <div class="g2">${A.campo('Telefone', `<input name="telefone" inputmode="tel" value="${esc(db.clinica.telefone)}">`)}${A.campo('WhatsApp da clínica (celular com DDD)', `<input name="whatsapp" inputmode="tel" placeholder="(21) 99999-0000" value="${esc(db.clinica.whatsapp || '')}">`)}</div>
        ${A.campo('Quem usa este acesso', `<input name="usuario" value="${esc(db.clinica.usuario)}">`)}
        ${A.campo('Endereço', `<input name="endereco" value="${esc(db.clinica.endereco || '')}" placeholder="Rua, número, bairro, cidade">`)}
        <div><span class="rot">Dias e horários de atendimento</span><p class="sub">Valem pra agenda e pro link de agendamento. Quem atende em outro horário é ajustado na aba Equipe.</p>${quadro(A.expediente(), 'c')}</div>
        <div class="dia ${al ? '' : 'off'}" style="max-width:420px"><label class="lin"><input type="checkbox" name="almocoOn" ${al ? 'checked' : ''}><b>Intervalo de almoço</b></label>
          <input type="time" step="900" name="almocoDe" value="${al ? al[0] : '12:00'}" aria-label="Começo do almoço"><span>às</span><input type="time" step="900" name="almocoAte" value="${al ? al[1] : '13:00'}" aria-label="Fim do almoço"></div>
        <div><button class="bt pri">Salvar</button></div></form>`;
    }
    if (E.aba === 'equipe') corpo = tabela(['Nome', 'Área', 'Atende', 'No link'], db.profissionais.map((p) => [p.id, `<div class="lin">${A.avatar(p.nome)}<b>${esc(p.nome)}</b></div>`, esc(p.area), `<span class="sub">${esc(p.expediente ? resumoDias(p.expediente) : 'horário da clínica')}</span>`, p.online === false ? A.chip('não', 'cinza') : A.chip('sim', 'verde')]), 'profissionais');
    if (E.aba === 'servicos') corpo = tabela(['Serviço', 'Duração', 'Preço', 'Quem faz', 'No link'], db.servicos.map((s) => [s.id, `<b>${esc(s.nome)}</b>`, `${s.duracao} min`, s.preco ? A.brl(s.preco) : 'sem preço', `<span class="sub">${quemFaz(s)}</span>`, LINK[s.link] ? A.chip(LINK[s.link], 'verde') : A.chip('não aparece', 'cinza')]), 'servicos');
    if (E.aba === 'salas') corpo = tabela(['Sala'], db.salas.map((s) => [s.id, `<b>${esc(s.nome)}</b>`]), 'salas');
    if (E.aba === 'online') corpo = abaOnline();
    if (E.aba === 'funil') corpo = `<p class="sub" style="margin-bottom:10px">Dá pra trocar o nome de cada etapa. A ordem e a quantidade ficam fixas nesta versão.</p>` + tabela(['Etapa'], db.etapas.map((e) => [e.id, `<b>${esc(e.nome)}</b>`]), 'etapas');
    if (E.aba === 'mensagens') corpo = `<p class="sub" style="margin-bottom:10px">Use {nome}, {servico}, {quando} e {clinica} que o sistema troca sozinho.</p>` + tabela(['Nome', 'Texto'], db.modelos.map((m) => [m.id, `<b>${esc(m.nome)}</b>`, esc(m.texto)]), 'modelos');
    if (E.aba === 'dados') {
      const conta = A.modo === 'nuvem', vazio = !db.clientes.length, t = (x) => `<p class="txt" style="margin:6px 0 12px">${x}</p>`;
      // com dados de verdade na conta, a demonstração só entra se o sistema estiver vazio
      const demo = !conta || db.clinica.demo || vazio ? '<button class="bt" data-ac="demo">Voltar pra demonstração</button>' : '';
      corpo = `<div class="pilha" style="max-width:640px">
        ${conta ? `<div class="cartao pd"><h3>Sua conta</h3>${t(`Você entrou como <b>${esc(A.nuvem.email)}</b>. Tudo o que você lança fica guardado no banco de dados da clínica e aparece em qualquer aparelho em que entrar com este e-mail e esta senha.`)}
            <p class="sub" style="margin:-4px 0 12px" data-estado></p>
            <div class="lin" style="flex-wrap:wrap"><button class="bt" data-ac="sinc">Sincronizar agora</button><button class="bt perigo" data-sair>${ic('sair', 'p')} Sair da conta</button></div></div>`
    : `<div class="cartao pd"><h3>Você está na demonstração</h3>${t('Aqui nada vai pro banco de dados: fica guardado só neste navegador. Pra usar de verdade, entre com o e-mail e a senha da clínica.')}
            <div class="lin"><button class="bt pri" data-sair>Entrar na minha conta</button></div></div>`}
        <div class="cartao pd"><h3>Cópia de segurança</h3>${t('Baixe um arquivo com todos os cadastros quando quiser. As fotos não entram no arquivo.')}
          <div class="lin" style="flex-wrap:wrap"><button class="bt pri" data-ac="baixar">${ic('baixar', 'p')} Baixar cópia</button><label class="bt">Carregar cópia<input type="file" accept="application/json,.json" data-carregar hidden></label></div></div>
        <div class="cartao pd"><h3>Demonstração</h3>${t(conta && db.clinica.demo ? 'Sua conta começou com clientes inventadas, pra você ver o sistema funcionando. Quando for usar de verdade, comece do zero: saem clientes, agenda, funil e financeiro, e ficam equipe, serviços e mensagens pra você ajustar.'
    : conta && !vazio ? 'Pra ver a demonstração sem mexer nos seus dados, saia da conta e toque em Ver a demonstração sem entrar.' : 'A demonstração vem com clientes inventadas pra você ver o sistema funcionando.')}
          <div class="lin" style="flex-wrap:wrap">${demo}<button class="bt perigo" data-ac="zerar">Começar do zero</button></div></div></div>`;
    }
    const novo = { equipe: 'profissionais', servicos: 'servicos', salas: 'salas', mensagens: 'modelos' }[E.aba];

    el.innerHTML = A.topo('Configurações', novo ? `<button class="bt pri" data-novo="${novo}">${ic('mais', 'p')} Novo</button>` : '')
      + `<div class="seg" style="margin-bottom:16px;max-width:100%;overflow-x:auto">${ABAS.map(([k, n]) => `<button data-aba="${k}" class="${E.aba === k ? 'on' : ''}">${n}</button>`).join('')}</div>${corpo}`;

    const CAMPOS = {
      salas: ['sala', [['nome', 'Nome']]],
      etapas: ['etapa', [['nome', 'Nome']]],
      modelos: ['mensagem', [['nome', 'Nome'], ['texto', 'Texto', 'texto']]],
    };
    const abrirCadastro = (chave, item) => {
      if (chave === 'profissionais') return editarProf(item);
      if (chave === 'servicos') return editarServico(item);
      const [tit, cps] = CAMPOS[chave];
      editar(tit, db[chave], item, cps);
    };
    el.onsubmit = (e) => {
      const tipo = e.target.dataset.form;
      if (!['clinica', 'online', 'endereco'].includes(tipo)) return;
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      if (tipo === 'endereco') return salvarEndereco(f.endereco);
      if (tipo === 'online') {
        gravarOnline({ antecedenciaMin: Number(f.antecedenciaMin), janelaDias: Number(f.janelaDias), cancelaAteHoras: Number(f.cancelaAteHoras), mostrarPreco: !!f.mostrarPreco, aviso: (f.aviso || '').trim() });
        A.desenhar(); return A.aviso('Regras salvas');
      }
      const exp = lerQuadro(f, 'c');
      if (!Object.values(exp).some(Boolean)) return A.aviso('Marque pelo menos um dia de atendimento');
      Object.assign(db.clinica, { nome: f.nome.trim(), telefone: f.telefone.trim(), whatsapp: f.whatsapp.trim(), usuario: f.usuario.trim(), endereco: f.endereco.trim(), expediente: exp, almoco: f.almocoOn && f.almocoDe < f.almocoAte ? [f.almocoDe, f.almocoAte] : null });
      ajustarFaixa(); A.salvar(); A.desenhar(); A.aviso('Salvo');
    };
    el.onchange = (e) => {
      apagaDia(e);
      // feriado em que a clínica abre: marca e desmarca na hora
      if (e.target.dataset.feriado) { const l = new Set(A.online().abreFeriados || []); if (e.target.checked) l.add(e.target.dataset.feriado); else l.delete(e.target.dataset.feriado); gravarOnline({ abreFeriados: [...l].sort() }); return A.redesenhar(); }
      if (!e.target.matches('[data-carregar]') || !e.target.files[0]) return;
      const leitor = new FileReader();
      leitor.onload = () => {
        let d = null;
        try { d = JSON.parse(leitor.result); } catch (err) { /* não é JSON */ }
        const base = A.semente();
        if (reservasDoLink()) return A.aviso('Tem horário pedido pelo link daqui pra frente. Recuse ou conclua antes de trocar tudo por uma cópia.', 7000);
        if (!d || !d.clinica || !Array.isArray(d.clientes) || !Array.isArray(d.agendamentos) || !Array.isArray(d.etapas) || !d.etapas.length) return A.aviso('Esse arquivo não é uma cópia do sistema');
        Object.keys(base).forEach((k) => { if (typeof base[k] === 'object' && d[k] == null) d[k] = Array.isArray(base[k]) ? [] : {}; });
        // o endereço e o liga e desliga do link são desta conta, não da cópia
        const o = A.online();
        d.clinica.online = Object.assign({}, d.clinica.online || {}, { endereco: o.endereco, ligado: o.ligado });
        A.confirmar('Carregar esta cópia', `Tudo o que está no sistema agora é trocado pelo conteúdo do arquivo: ${d.clientes.length} clientes e ${d.agendamentos.length} horários.${A.modo === 'nuvem' ? ' A troca vale pra conta inteira, em todos os aparelhos.' : ''}`, 'Trocar tudo', () => { A.db = d; A.salvar(); A.desenhar(); A.aviso('Cópia carregada'); });
      };
      leitor.readAsText(e.target.files[0]); e.target.value = '';
    };
    el.onclick = (e) => {
      const t = e.target;
      if (t.closest('[data-aba]')) { E.aba = t.closest('[data-aba]').dataset.aba; if (E.aba === 'online' && A.modo === 'nuvem') A.nuvem.conferirLink(); return A.desenhar(); }
      const cp = t.closest('[data-copiar]');
      if (cp) { const link = cp.dataset.copiar; return (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject(new Error('sem área de transferência'))).then(() => A.aviso('Link copiado'), () => A.aviso(link, 8000)); }
      const n = t.closest('[data-novo]'); if (n) return abrirCadastro(n.dataset.novo, null);
      const ed = t.closest('[data-ed]');
      if (ed) { const [chave, id] = ed.dataset.ed.split(':'); return abrirCadastro(chave, db[chave].find((x) => x.id === id)); }
      const b = t.closest('[data-ac]'); if (!b) return;
      const ac = b.dataset.ac, presas = reservasDoLink();
      if (['demo', 'zerar'].includes(ac) && presas) return A.aviso(`Tem ${presas} ${presas === 1 ? 'horário pedido' : 'horários pedidos'} pelo link daqui pra frente. Recuse ou conclua antes de apagar tudo.`, 7000);
      if (ac === 'ligar') { if (faltaPraLigar().length) return A.aviso('Ainda falta um passo pra ligar o link'); conferirELigar(); }
      if (ac === 'desligar') desligar();
      if (ac === 'baixar') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' })); a.download = `estetiz-copia-${A.dia(A.hoje())}.json`; a.click(); URL.revokeObjectURL(a.href); }
      if (ac === 'sinc') { A.nuvem.sincronizar(); A.aviso('Sincronizando com o banco'); }
      if (ac === 'demo') A.confirmar('Voltar pra demonstração', 'Tudo o que está no sistema agora, inclusive equipe e serviços, é trocado pela demonstração com clientes inventadas.', 'Trocar', () => { const o = A.online(); if (o.ligado && A.modo === 'nuvem') A.nuvem.ligarLink(false).catch(() => null); A.restaurarDemo(); if (o.endereco) gravarOnline({ endereco: o.endereco, ligado: false }); A.desenhar(); });
      if (ac === 'zerar') {
        const serio = A.modo === 'nuvem' && !db.clinica.demo && db.clientes.length; // dados de verdade na conta: pede pra digitar
        A.janela({
          titulo: 'Começar do zero', salvar: 'Apagar tudo',
          corpo: `<p class="txt">Clientes, agenda, funil, financeiro, prontuários e documentos são apagados${A.modo === 'nuvem' ? ' da conta, em todos os aparelhos' : ''}. Equipe, serviços e mensagens ficam. Não tem como desfazer.</p>${serio ? A.campo('Pra confirmar, escreva APAGAR', '<input name="certeza" autocomplete="off" required data-nome="a palavra APAGAR">') : ''}`,
          aoSalvar: (f) => {
            if (serio && String(f.certeza).trim().toUpperCase() !== 'APAGAR') { A.aviso('Escreva APAGAR pra confirmar'); return false; }
            A.zerar(); A.desenhar(); A.aviso('Sistema vazio');
          },
        });
      }
    };
  };
})();
