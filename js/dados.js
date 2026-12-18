// Dados do sistema: formatos de data e dinheiro, a demonstração e as consultas que as telas usam.
// As telas só conversam com App.db e App.salvar(). Quem guarda de verdade é o banco (nuvem.js) ou, na demonstração, o navegador.
(function () {
  const CHAVE = 'estetiz.v1';
  const A = (window.App = window.App || {});

  /* ---------- utilidades de data e dinheiro ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  A.dia = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  A.dh = (d) => `${A.dia(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  A.data = (s) => {
    if (s instanceof Date) return new Date(s);
    const [a, b] = String(s).split('T');
    const [y, m, d] = a.split('-').map(Number);
    const [h, mi] = (b || '00:00').split(':').map(Number);
    return new Date(y, m - 1, d, h || 0, mi || 0);
  };
  A.hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  A.agora = () => A.dh(new Date());
  A.mais = (d, dias) => { const x = A.data(d); x.setDate(x.getDate() + dias); return x; };
  A.diasEntre = (a, b) => Math.round((A.data(A.dia(A.data(b))) - A.data(A.dia(A.data(a)))) / 864e5);
  A.id = () => 'i' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  A.brl = (n) => 'R$ ' + Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  A.fData = (s) => { const d = A.data(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  A.fDataAno = (s) => { const d = A.data(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
  A.fHora = (s) => { const d = A.data(s); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  A.MESES = MES;
  A.fLonga = (s) => { const d = A.data(s); return `${SEM[d.getDay()]}, ${d.getDate()} de ${MES[d.getMonth()]}`; };
  A.SEMANA = SEM;
  A.semana = (s) => SEM[A.data(s).getDay()];
  // "hoje 15h", "amanhã 9h30", "há 3 dias"
  A.quando = (s) => {
    const d = A.data(s), n = A.diasEntre(A.hoje(), d);
    const h = d.getMinutes() ? `${d.getHours()}h${pad(d.getMinutes())}` : `${d.getHours()}h`;
    if (n === 0) return `hoje ${h}`;
    if (n === 1) return `amanhã ${h}`;
    if (n === -1) return 'ontem';
    if (n < 0) return `há ${-n} dias`;
    return `${A.fData(s)} às ${h}`;
  };
  A.ha = (s) => {
    const n = A.diasEntre(s, A.hoje());
    if (n <= 0) return 'hoje';
    if (n === 1) return 'há 1 dia';
    if (n < 60) return `há ${n} dias`;
    return `há ${Math.round(n / 30)} meses`;
  };
  A.soNumeros = (t) => String(t || '').replace(/\D/g, '');
  A.zap = (tel, texto) => `https://wa.me/55${A.soNumeros(tel)}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
  A.iniciais = (nome) => String(nome || '?').replace(/^(Dra?\.?|Dr\.?)\s+/i, '').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

  /* ---------- perguntas da anamnese (as que viram alerta na ficha e na agenda) ---------- */
  A.ANAMNESE = [
    { id: 'gestante', p: 'Está gestante ou amamentando?', alerta: 'gestante ou amamentando' },
    { id: 'alergia', p: 'Tem alergia a medicamento, anestésico ou cosmético?', qual: 'A quê?', alerta: 'alergia a' },
    { id: 'anticoagulante', p: 'Usa anticoagulante ou AAS?', alerta: 'usa anticoagulante' },
    { id: 'marcapasso', p: 'Usa marca-passo ou tem implante metálico?', alerta: 'marca-passo ou implante metálico' },
    { id: 'herpes', p: 'Tem histórico de herpes labial?', alerta: 'histórico de herpes labial' },
    { id: 'queloide', p: 'Tem tendência a queloide ou cicatriz alta?', alerta: 'tendência a queloide' },
    { id: 'diabetes', p: 'Tem diabetes?', alerta: 'diabetes' },
    { id: 'autoimune', p: 'Tem doença autoimune?', qual: 'Qual?', alerta: 'doença autoimune' },
    { id: 'isotretinoina', p: 'Usou isotretinoína nos últimos 6 meses?', alerta: 'usou isotretinoína há pouco tempo' },
    { id: 'medicamentos', p: 'Usa algum medicamento todo dia?', qual: 'Quais?' },
    { id: 'procedimentos', p: 'Já fez procedimento estético antes?', qual: 'Quais e quando?' },
  ];

  A.STATUS = {
    aconfirmar: { nome: 'A confirmar', cor: 'ambar' },
    confirmado: { nome: 'Confirmado', cor: 'verde' },
    chegou: { nome: 'Chegou', cor: 'azul' },
    atendimento: { nome: 'Em atendimento', cor: 'coral' },
    finalizado: { nome: 'Finalizado', cor: 'cinza' },
    faltou: { nome: 'Faltou', cor: 'vermelho' },
    cancelado: { nome: 'Cancelado', cor: 'cinza' },
  };
  A.ORIGENS = ['Instagram', 'Anúncio', 'Indicação', 'Google', 'WhatsApp', 'Passou na frente', 'Agendamento online'];
  A.FORMAS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro'];
  A.MOTIVOS = ['Achou caro', 'Parou de responder', 'Fechou com outra clínica', 'Vai deixar pra depois', 'Não era o que procurava'];

  /* ---------- base de demonstração, sempre com datas em volta de hoje ---------- */
  function semente() {
    const h0 = A.hoje();
    const d = (dias, h = 0, m = 0) => { const x = A.mais(h0, dias); x.setHours(h, m, 0, 0); return A.dh(x); };
    const db = {
      versao: 1,
      clinica: {
        nome: 'Clínica Aurora', telefone: '(11) 3000-0000', endereco: 'Rua das Flores, 120, sala 304, São Paulo', abre: '08:00', fecha: '19:00', usuario: 'Dra. Marina', demo: true,
        expediente: { 0: null, 1: ['08:00', '19:00'], 2: ['08:00', '19:00'], 3: ['08:00', '19:00'], 4: ['08:00', '19:00'], 5: ['08:00', '19:00'], 6: ['08:00', '13:00'] },
      },
      profissionais: [
        { id: 'p1', nome: 'Dra. Marina', area: 'Injetáveis' },
        { id: 'p2', nome: 'Camila', area: 'Laser' },
        { id: 'p3', nome: 'Bruna', area: 'Estética facial' },
      ],
      salas: [{ id: 's1', nome: 'Sala 1' }, { id: 's2', nome: 'Sala 2' }, { id: 's3', nome: 'Sala do laser' }],
      servicos: [
        { id: 'av', nome: 'Avaliação', duracao: 30, preco: 0, retorno: 0, link: 'todos', profs: ['p1', 'p2', 'p3'] },
        { id: 'tox', nome: 'Toxina botulínica', duracao: 45, preco: 1800, retorno: 120, profs: ['p1'], link: 'clientes' },
        { id: 'pre', nome: 'Preenchimento labial', duracao: 60, preco: 2400, retorno: 270, profs: ['p1'], link: 'clientes' },
        { id: 'bio', nome: 'Bioestimulador', duracao: 60, preco: 3500, retorno: 180, profs: ['p1'], link: 'clientes' },
        { id: 'las', nome: 'Depilação a laser', duracao: 45, preco: 220, retorno: 30, profs: ['p2'], link: 'clientes' },
        { id: 'lim', nome: 'Limpeza de pele', duracao: 60, preco: 380, retorno: 30, profs: ['p3'], link: 'clientes' },
        { id: 'pee', nome: 'Peeling químico', duracao: 45, preco: 450, retorno: 30, profs: ['p3'], link: 'clientes' },
        { id: 'mic', nome: 'Microagulhamento', duracao: 60, preco: 650, retorno: 30, profs: ['p3'], link: 'clientes' },
      ],
      etapas: [
        { id: 'novo', nome: 'Novo lead' },
        { id: 'conversa', nome: 'Em conversa' },
        { id: 'avaliacao', nome: 'Avaliação marcada' },
        { id: 'orcamento', nome: 'Orçamento enviado' },
        { id: 'fechou', nome: 'Fechou' },
      ],
      modelos: [
        { id: 'm1', nome: 'Confirmar horário', texto: 'Oi, {nome}! Passando pra confirmar seu horário de {servico} {quando}. Posso confirmar?' },
        { id: 'm2', nome: 'Retomar orçamento', texto: 'Oi, {nome}! Conseguiu ver o orçamento de {servico}? Se quiser, já deixo seu horário reservado.' },
        { id: 'm3', nome: 'Hora do retorno', texto: 'Oi, {nome}! Já está na hora do retorno de {servico}. Quer que eu veja um horário pra você?' },
        { id: 'm4', nome: 'Cuidados depois', texto: 'Oi, {nome}! Como você está depois do procedimento? Qualquer dúvida é só me chamar.' },
        { id: 'm5', nome: 'Aniversário', texto: 'Parabéns, {nome}! A {clinica} deseja um dia lindo pra você.' },
      ],
      clientes: [], leads: [], mensagens: [], agendamentos: [], espera: [], orcamentos: [], pacotes: [],
      lancamentos: [], prontuario: [], anamneses: {}, documentos: [], fotos: [],
    };

    const tel = (n) => `(11) 90000-${String(n).padStart(4, '0')}`; // números de mentira, só pra demonstração
    const cli = (nome, n, origem, extra = {}) => {
      const c = Object.assign({ id: 'c' + n, nome, telefone: tel(n), email: '', nascimento: '', origem, classe: '', desde: d(-30 - n * 9), obs: '' }, extra);
      db.clientes.push(c);
      return c.id;
    };
    // [nome, serviço, valor, origem, etapa, temperatura, criado há X dias, próxima ação em dias (h), sem resposta há X]
    const L = [
      ['Juliana Prado', 'tox', 1800, 'Instagram', 'novo', 'quente', 0, [0, 15]],
      ['Camila Rocha', 'las', 2200, 'Anúncio', 'novo', 'frio', 1, [0, 16]],
      ['Renata Couto', 'lim', 450, 'Google', 'novo', 'morno', 3, null, 2],
      ['Larissa Dias', 'bio', 3500, 'Instagram', 'novo', 'quente', 0, [0, 14]],
      ['Helena Brito', 'tox', 1800, 'Anúncio', 'novo', 'morno', 1, [1, 10]],
      ['Vitória Sampaio', 'pre', 2400, 'Instagram', 'novo', 'frio', 4, null, 4],
      ['Fernanda Lins', 'pre', 2400, 'Anúncio', 'orcamento', 'morno', 9, null, 2],
      ['Beatriz Antunes', 'tox', 1800, 'Indicação', 'conversa', 'quente', 2, [0, 17]],
      ['Patrícia Moura', 'las', 1200, 'Instagram', 'conversa', 'frio', 6, null, 3],
      ['Sofia Meireles', 'lim', 380, 'Google', 'conversa', 'quente', 1, [0, 16]],
      ['Débora Nunes', 'mic', 650, 'WhatsApp', 'conversa', 'morno', 2, [1, 11]],
      ['Aline Costa', 'tox', 1800, 'Indicação', 'avaliacao', 'quente', 5, [1, 10]],
      ['Mariana Silva', 'pre', 2400, 'Instagram', 'avaliacao', 'quente', 4, [2, 14]],
      ['Natália Alves', 'bio', 3200, 'Google', 'avaliacao', 'morno', 7, [3, 16]],
      ['Carla Mendes', 'las', 1200, 'Anúncio', 'avaliacao', 'frio', 8, [5, 10]],
      ['Gabriela Souza', 'bio', 3500, 'Indicação', 'orcamento', 'quente', 6, null, 1],
      ['Thais Oliveira', 'tox', 1800, 'Instagram', 'orcamento', 'frio', 12, null, 3],
      ['Isabela Ferreira', 'las', 2200, 'Google', 'orcamento', 'quente', 5, null, 1],
      ['Juliana Martins', 'tox', 1800, 'Instagram', 'fechou', 'quente', 14, -2],
      ['Amanda Ribeiro', 'pre', 2400, 'Indicação', 'fechou', 'quente', 16, -4],
      ['Letícia Campos', 'bio', 3500, 'Google', 'fechou', 'quente', 20, -7],
      ['Bruna Leme', 'las', 1200, 'Instagram', 'fechou', 'quente', 22, -10],
      ['Paula Teixeira', 'tox', 1800, 'Anúncio', 'fechou', 'quente', 25, -12],
      ['Simone Barros', 'mic', 1950, 'Indicação', 'fechou', 'quente', 28, -15],
      ['Elaine Porto', 'pre', 2400, 'Instagram', 'fechou', 'quente', 48, -36],
      ['Cíntia Lobo', 'bio', 3500, 'Anúncio', 'fechou', 'quente', 55, -41],
      ['Rafaela Diniz', 'tox', 1800, 'Google', 'fechou', 'quente', 60, -45],
      ['Tatiane Reis', 'las', 2200, 'Anúncio', 'perdido', 'frio', 18, null, 0, 'Achou caro'],
      ['Mônica Freitas', 'pre', 2400, 'Instagram', 'perdido', 'frio', 21, null, 0, 'Parou de responder'],
      ['Viviane Luz', 'bio', 3500, 'Google', 'perdido', 'morno', 30, null, 0, 'Fechou com outra clínica'],
      ['Sabrina Maia', 'tox', 1800, 'Anúncio', 'perdido', 'frio', 35, null, 0, 'Parou de responder'],
    ];
    L.forEach((l, i) => {
      const [nome, sv, valor, origem, etapa, temp, criado, acao, semResp, motivo] = l;
      const cid = cli(nome, i + 1, origem, etapa === 'fechou' ? { classe: 'A' } : {});
      const lead = {
        id: 'l' + (i + 1), clienteId: cid, servicoId: sv, valor, origem, etapa, temperatura: temp,
        criado: d(-criado, 10, 12), movido: d(-Math.max(0, criado - 1), 11), acao: null, semResposta: semResp ? d(-semResp, 9) : null,
        motivo: motivo || '', historico: [{ quando: d(-criado, 10, 12), texto: 'Lead criado, veio por ' + origem }],
      };
      if (Array.isArray(acao)) lead.acao = { texto: etapa === 'avaliacao' ? 'Avaliação' : 'Responder', quando: d(acao[0], acao[1]) };
      if (etapa === 'fechou') { lead.fechadoEm = d(acao, 16); lead.movido = lead.fechadoEm; }
      if (etapa === 'perdido') lead.movido = d(-Math.max(1, criado - 6), 15);
      db.leads.push(lead);
    });
    const C = (nome) => db.clientes.find((c) => c.nome === nome).id;

    // conversas
    const msg = (nome, de, texto, dias, h, m) => db.mensagens.push({ id: A.id(), clienteId: C(nome), de, texto, quando: d(dias, h, m) });
    msg('Fernanda Lins', 'cliente', 'Oi! Vi o anúncio do preenchimento, qual o valor?', -2, 10, 14);
    msg('Fernanda Lins', 'clinica', 'Oi, Fernanda! Te mando o orçamento agora. Quer marcar a avaliação?', -2, 10, 16);
    msg('Fernanda Lins', 'cliente', 'Pode ser quinta à tarde?', -2, 10, 17);
    msg('Juliana Prado', 'cliente', 'Boa tarde! Vocês fazem botox? Queria saber como funciona', 0, 9, 40);
    msg('Beatriz Antunes', 'cliente', 'Oi, quero repetir a toxina. Tem horário essa semana?', -1, 15, 2);
    msg('Beatriz Antunes', 'clinica', 'Tem sim, Beatriz! Quinta às 14h com a Dra. Marina fica bom?', -1, 15, 10);
    msg('Sofia Meireles', 'cliente', 'Quanto fica a limpeza de pele?', -1, 11, 30);
    msg('Sofia Meireles', 'clinica', 'Oi, Sofia! A limpeza de pele fica R$ 380 e dura 1 hora.', -1, 11, 41);
    msg('Gabriela Souza', 'clinica', 'Oi, Gabriela! Segue o orçamento do bioestimulador. Qualquer dúvida me chama.', -1, 14, 5);
    msg('Renata Couto', 'cliente', 'Oi, tem horário pra limpeza de pele no sábado?', -2, 18, 20);
    msg('Patrícia Moura', 'clinica', 'Oi, Patrícia! Ainda tem interesse no pacote de laser?', -3, 10, 0);

    // clientes antigas (já fecharam): ficha, pacote, histórico
    db.clientes.find((c) => c.nome === 'Beatriz Antunes').nascimento = `${h0.getFullYear() - 35}-${pad(h0.getMonth() + 1)}-${pad(Math.min(28, h0.getDate() + 3))}`;
    Object.assign(db.clientes.find((c) => c.nome === 'Beatriz Antunes'), { classe: 'A', desde: d(-210), email: 'beatriz.antunes@email.com' });
    db.anamneses[C('Beatriz Antunes')] = { atualizado: d(-86, 14), r: { alergia: { s: true, t: 'lidocaína' }, anticoagulante: { s: true }, procedimentos: { s: true, t: 'Toxina em março e julho' } }, queixa: 'Linhas na testa e entre as sobrancelhas' };
    db.anamneses[C('Juliana Martins')] = { atualizado: d(-14, 9), r: { herpes: { s: true } }, queixa: 'Pés de galinha' };

    // agenda de hoje, de ontem e dos próximos dias
    const ag = (nome, sv, prof, sala, dias, h, m, status, extra = {}) => {
      const s = db.servicos.find((x) => x.id === sv);
      db.agendamentos.push(Object.assign({ id: A.id(), tipo: 'atendimento', clienteId: C(nome), servicoId: sv, profId: prof, salaId: sala, inicio: d(dias, h, m), duracao: s.duracao, status, obs: '' }, extra));
    };
    const bloqueio = (prof, dias, h, m, dur, titulo) => db.agendamentos.push({ id: A.id(), tipo: 'bloqueio', titulo, profId: prof, salaId: '', inicio: d(dias, h, m), duracao: dur, status: '' });
    [-1, 0, 1, 2, 3].forEach((dd) => { bloqueio('p1', dd, 13, 0, 60, 'Almoço'); bloqueio('p2', dd, 12, 30, 60, 'Almoço'); bloqueio('p3', dd, 12, 0, 60, 'Almoço'); });
    ag('Juliana Martins', 'tox', 'p1', 's1', 0, 9, 0, 'finalizado');
    ag('Renata Couto', 'av', 'p2', 's3', 0, 10, 30, 'chegou');
    ag('Bruna Leme', 'las', 'p2', 's3', 0, 11, 0, 'confirmado', { obs: 'Sessão do pacote' });
    ag('Beatriz Antunes', 'pre', 'p1', 's1', 0, 14, 0, 'confirmado');
    ag('Sofia Meireles', 'lim', 'p3', 's2', 0, 15, 30, 'aconfirmar');
    ag('Larissa Dias', 'av', 'p1', 's1', 0, 16, 30, 'aconfirmar');
    ag('Paula Teixeira', 'pee', 'p3', 's2', 0, 9, 30, 'finalizado');
    ag('Simone Barros', 'mic', 'p3', 's2', 0, 17, 0, 'confirmado');
    ag('Amanda Ribeiro', 'lim', 'p3', 's2', -1, 10, 0, 'finalizado');
    ag('Letícia Campos', 'bio', 'p1', 's1', -1, 15, 0, 'finalizado');
    ag('Carla Mendes', 'las', 'p2', 's3', -1, 16, 0, 'faltou');
    ag('Aline Costa', 'av', 'p1', 's1', 1, 10, 0, 'aconfirmar');
    ag('Bruna Leme', 'las', 'p2', 's3', 1, 11, 0, 'confirmado');
    ag('Débora Nunes', 'mic', 'p3', 's2', 1, 14, 30, 'aconfirmar');
    ag('Mariana Silva', 'av', 'p1', 's1', 2, 14, 0, 'aconfirmar');
    ag('Paula Teixeira', 'lim', 'p3', 's2', 2, 9, 0, 'confirmado');
    ag('Natália Alves', 'av', 'p1', 's1', 3, 16, 0, 'aconfirmar');
    ag('Simone Barros', 'mic', 'p3', 's2', 3, 10, 0, 'aconfirmar');
    ag('Beatriz Antunes', 'tox', 'p1', 's1', -86, 14, 0, 'finalizado');
    ag('Beatriz Antunes', 'av', 'p1', 's1', -210, 11, 0, 'finalizado');
    ag('Rafaela Diniz', 'tox', 'p1', 's1', -130, 10, 0, 'finalizado');
    ag('Elaine Porto', 'lim', 'p3', 's2', -45, 15, 0, 'finalizado');

    db.espera.push({ id: A.id(), clienteId: C('Helena Brito'), servicoId: 'lim', obs: 'Só à tarde' });
    db.espera.push({ id: A.id(), clienteId: C('Vitória Sampaio'), servicoId: 'av', obs: '' });
    db.espera.push({ id: A.id(), clienteId: C('Camila Rocha'), servicoId: 'las', obs: 'Qualquer horário' });

    // pacotes, orçamentos e caixa
    db.pacotes.push({ id: A.id(), clienteId: C('Bruna Leme'), servicoId: 'las', nome: 'Depilação a laser · pernas', total: 10, usadas: 4, valor: 1200, validade: d(160), criado: d(-10) });
    db.pacotes.push({ id: A.id(), clienteId: C('Beatriz Antunes'), servicoId: 'las', nome: 'Depilação a laser · axilas', total: 10, usadas: 9, valor: 900, validade: d(40), criado: d(-200) });
    db.pacotes.push({ id: A.id(), clienteId: C('Simone Barros'), servicoId: 'mic', nome: 'Microagulhamento', total: 3, usadas: 1, valor: 1950, validade: d(120), criado: d(-15) });
    const orc = (nome, itens, desconto, status, dias, extra = {}) => db.orcamentos.push(Object.assign({ id: A.id(), clienteId: C(nome), itens, desconto, status, criado: d(dias, 11), validade: d(dias + 15), obs: '' }, extra));
    orc('Fernanda Lins', [{ servicoId: 'pre', qtd: 1, preco: 2400 }], 0, 'aberto', -2);
    orc('Gabriela Souza', [{ servicoId: 'bio', qtd: 1, preco: 3500 }], 0, 'aberto', -1);
    orc('Thais Oliveira', [{ servicoId: 'tox', qtd: 1, preco: 1800 }], 0, 'aberto', -3);
    orc('Isabela Ferreira', [{ servicoId: 'las', qtd: 10, preco: 220 }], 0, 'aberto', -1);
    orc('Beatriz Antunes', [{ servicoId: 'pre', qtd: 1, preco: 2400 }], 0, 'aprovado', -6);
    orc('Tatiane Reis', [{ servicoId: 'las', qtd: 10, preco: 220 }], 0, 'reprovado', -14, { motivo: 'Achou caro' });
    const rec = (nome, valor, forma, dias, desc) => db.lancamentos.push({ id: A.id(), tipo: 'receita', descricao: desc, valor, forma, data: d(dias, 16), clienteId: nome ? C(nome) : '', categoria: 'Atendimento' });
    const desp = (desc, valor, dias, cat) => db.lancamentos.push({ id: A.id(), tipo: 'despesa', descricao: desc, valor, forma: 'Pix', data: d(dias, 9), clienteId: '', categoria: cat });
    db.leads.filter((l) => l.etapa === 'fechou').forEach((l, i) => rec(db.clientes.find((c) => c.id === l.clienteId).nome, l.valor, A.FORMAS[i % 3], A.diasEntre(h0, l.fechadoEm), db.servicos.find((s) => s.id === l.servicoId).nome));
    rec('Beatriz Antunes', 1800, 'Cartão de crédito', -86, 'Toxina botulínica');
    rec('Beatriz Antunes', 900, 'Pix', -200, 'Pacote de laser · axilas');
    rec('Elaine Porto', 380, 'Dinheiro', -45, 'Limpeza de pele');
    rec('Paula Teixeira', 450, 'Pix', 0, 'Peeling químico');
    rec('Amanda Ribeiro', 380, 'Cartão de débito', -1, 'Limpeza de pele');
    desp('Aluguel', 6500, -3, 'Fixas'); desp('Toxina botulínica (2 frascos)', 3900, -8, 'Produtos'); desp('Folha da recepção', 2800, -4, 'Equipe');
    desp('Anúncios no Instagram', 1500, -12, 'Marketing'); desp('Aluguel', 6500, -33, 'Fixas'); desp('Ácido hialurônico', 4200, -40, 'Produtos');

    // prontuário da Beatriz: evolução com o mapa de aplicação
    db.prontuario.push({
      id: A.id(), clienteId: C('Beatriz Antunes'), data: d(-86, 14, 40), profId: 'p1', servicoId: 'tox',
      texto: 'Aplicação sem intercorrência. Orientada a não deitar por 4 horas e a não massagear a região. Retorno em 15 dias para revisão.',
      pontos: [
        { x: 50, y: 38, regiao: 'Glabela', produto: 'Toxina', unidades: 20, lote: 'B2291' },
        { x: 50, y: 24, regiao: 'Frontal', produto: 'Toxina', unidades: 12, lote: 'B2291' },
        { x: 27, y: 42, regiao: 'Periorbital', produto: 'Toxina', unidades: 8, lote: 'B2291' },
        { x: 73, y: 42, regiao: 'Periorbital', produto: 'Toxina', unidades: 8, lote: 'B2291' },
      ],
    });
    db.documentos.push({ id: A.id(), clienteId: C('Beatriz Antunes'), titulo: 'Termo de consentimento · Toxina botulínica', texto: '', assinadoEm: d(-86, 13, 50), assinatura: '' });
    db.documentos.push({ id: A.id(), clienteId: C('Beatriz Antunes'), titulo: 'Anamnese estética', texto: '', assinadoEm: d(-210, 11, 5), assinatura: '' });
    return db;
  }

  /* ---------- carregar e salvar ----------
     Dois modos. Na conta (modo nuvem) quem guarda é o banco, em nuvem.js.
     Na demonstração sem login, tudo fica só neste navegador. */
  A.modo = 'demo';
  A.semente = semente;
  A.carregarDemo = () => {
    A.modo = 'demo';
    try {
      const t = localStorage.getItem(CHAVE);
      if (t) { A.db = JSON.parse(t); return; }
    } catch (e) { /* navegador sem armazenamento: segue com a demonstração em memória */ }
    A.db = semente();
    A.salvar();
  };
  let espera = null;
  A.salvar = () => {
    if (A.modo === 'nuvem') return A.nuvem.salvar();
    clearTimeout(espera);
    espera = setTimeout(() => {
      try { localStorage.setItem(CHAVE, JSON.stringify(A.db)); } catch (e) { /* sem espaço ou sem permissão */ }
    }, 120);
  };
  A.restaurarDemo = () => { A.db = semente(); A.salvar(); };
  // apaga o movimento (clientes, agenda, funil, financeiro) e mantém o cadastro da clínica, equipe, serviços, salas e mensagens
  A.zerar = () => {
    ['clientes', 'leads', 'mensagens', 'agendamentos', 'espera', 'orcamentos', 'pacotes', 'lancamentos', 'prontuario', 'documentos', 'fotos'].forEach((k) => { A.db[k] = []; });
    A.db.anamneses = {};
    A.db.clinica.demo = false;
    A.salvar();
  };

  /* ---------- fotos ----------
     Na conta vão pro banco (pasta fechada da clínica). Na demonstração ficam no IndexedDB deste navegador. */
  let banco = null;
  const abrir = () => new Promise((ok, erro) => {
    if (banco) return ok(banco);
    const r = indexedDB.open('estetiz-fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos');
    r.onsuccess = () => { banco = r.result; ok(banco); };
    r.onerror = () => erro(r.error);
  });
  A.fotoSalvar = async (chave, dataUrl) => {
    if (A.modo === 'nuvem') return A.nuvem.fotoSalvar(chave, dataUrl);
    const b = await abrir();
    return new Promise((ok, erro) => { const t = b.transaction('fotos', 'readwrite'); t.objectStore('fotos').put(dataUrl, chave); t.oncomplete = ok; t.onerror = () => erro(t.error); });
  };
  A.fotoLer = async (chave) => {
    if (A.modo === 'nuvem') return A.nuvem.fotoLer(chave);
    const b = await abrir();
    return new Promise((ok) => { const r = b.transaction('fotos').objectStore('fotos').get(chave); r.onsuccess = () => ok(r.result || ''); r.onerror = () => ok(''); });
  };

  /* ---------- expediente e agendamento online ---------- */
  A.minutos = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  A.hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  // horário de cada dia da semana (0 domingo a 6 sábado). Vale o do profissional, se ele tiver um; senão o da clínica.
  // Sem cadastro nenhum: segunda a sábado no horário geral, domingo fechado. A mesma regra está no banco (est_privado.est_janela).
  A.expediente = (prof) => {
    const c = A.db.clinica, e = (prof && prof.expediente) || c.expediente;
    if (e && typeof e === 'object') return e;
    const padrao = {};
    for (let d = 0; d < 7; d += 1) padrao[d] = d === 0 ? null : [c.abre, c.fecha];
    return padrao;
  };
  // regras do link de agendamento, com o padrão de quem ainda não mexeu em nada
  // Padrão cauteloso: 1 dia de antecedência, cancelar até 1 dia antes e preço escondido. O banco usa os mesmos (est_privado.est_online).
  A.ONLINE = { ligado: false, endereco: '', antecedenciaMin: 1440, janelaDias: 30, mostrarPreco: false, cancelaAteHoras: 24, aviso: '', abreFeriados: [] };
  A.online = () => Object.assign({}, A.ONLINE, A.db.clinica.online || {});
  // endereço que a clínica divulga. No computador de teste não existe o atalho /a/, então vai direto na página.
  A.linkOnline = (endereco) => (/^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname) || location.protocol === 'file:'
    ? `${location.origin}/agendar/?c=${endereco}` : `${location.origin}/a/${endereco}`);
  /* Pedido pelo link: a pessoa pediu o horário sozinha. Ele segura a vaga na agenda, mas ainda não tem ficha
     (clienteId vazio): fica com o nome e o WhatsApp que ela escreveu até a recepção aceitar ou recusar. */
  A.ePedido = (a) => a.tipo === 'atendimento' && a.origem === 'online' && !a.clienteId;
  // de quem é o horário: a ficha, ou o nome e o WhatsApp do pedido
  A.quem = (a) => (a.clienteId ? A.cliente(a.clienteId) : { id: '', nome: a.nomeInformado || 'Sem nome', telefone: a.telefoneInformado || '', pedido: true });
  A.pelosLink = () => A.db.agendamentos.filter((a) => A.ePedido(a) && a.status === 'aconfirmar' && a.inicio >= A.agora()).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
  // quem cancelou pelo link e a recepção ainda não viu (do que vem pela frente e da última semana)
  A.canceladosLink = () => { const desde = A.dh(A.mais(A.hoje(), -7)); return A.db.agendamentos.filter((a) => a.tipo === 'atendimento' && a.status === 'cancelado' && a.canceladoPor === 'cliente' && !a.cancelVisto && a.inicio >= desde).sort((a, b) => (a.inicio > b.inicio ? 1 : -1)); };
  // dois horários de pé em cima um do outro com o mesmo profissional, daqui pra frente (acontece quando um aparelho sem internet encaixa por cima de um pedido do link)
  A.batendo = () => {
    const vivos = A.db.agendamentos.filter((a) => a.tipo === 'atendimento' && a.profId && a.inicio >= A.agora() && !['cancelado', 'faltou', 'finalizado'].includes(a.status)).sort((a, b) => (a.inicio > b.inicio ? 1 : -1));
    const pares = [];
    vivos.forEach((a, i) => { for (let j = i + 1; j < vivos.length && vivos[j].inicio.slice(0, 10) === a.inicio.slice(0, 10); j += 1) { const b = vivos[j]; if (b.profId === a.profId && A.data(b.inicio) < A.fim(a)) pares.push([a, b]); } });
    return pares;
  };
  // fichas que têm o mesmo WhatsApp (compara os 8 últimos dígitos, pra achar cadastro sem DDD ou sem o nono dígito)
  A.fichasDoTelefone = (tel) => { const f = A.soNumeros(tel).slice(-8); return f.length < 8 ? [] : A.db.clientes.filter((c) => A.soNumeros(c.telefone).slice(-8) === f); };
  /* Feriados em que o link não oferece horário, a não ser que a clínica marque que abre.
     A mesma lista está no banco (est_privado.est_feriado): mudou aqui, muda lá. */
  const FIXOS = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência do Brasil', '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
  A.feriado = (dia) => {
    const d = A.data(dia), fixo = FIXOS[A.dia(d).slice(5)];
    if (fixo) return fixo;
    const y = d.getFullYear(), a = y % 19, b = Math.floor(y / 100), c = y % 100, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30, l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = A.diasEntre(new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1), d); // dias depois da Páscoa
    return n === -2 ? 'Sexta-feira Santa' : n === -48 || n === -47 ? 'Carnaval' : n === 60 ? 'Corpus Christi' : '';
  };

  /* ---------- consultas que várias telas usam ---------- */
  A.cliente = (id) => A.db.clientes.find((c) => c.id === id) || { id: '', nome: 'Cliente removida', telefone: '' };
  A.servico = (id) => A.db.servicos.find((s) => s.id === id) || { id: '', nome: 'Serviço removido', duracao: 30, preco: 0, retorno: 0 };
  A.prof = (id) => A.db.profissionais.find((p) => p.id === id) || { id: '', nome: 'Sem profissional', area: '' };
  A.sala = (id) => A.db.salas.find((s) => s.id === id) || { id: '', nome: 'Sem sala' };
  A.fim = (a) => { const x = A.data(a.inicio); x.setMinutes(x.getMinutes() + a.duracao); return x; };
  A.totalOrc = (o) => o.itens.reduce((t, i) => t + i.qtd * i.preco, 0) - (o.desconto || 0);
  A.alertas = (clienteId) => {
    const an = A.db.anamneses[clienteId];
    if (!an) return [];
    return A.ANAMNESE.filter((q) => q.alerta && an.r[q.id] && an.r[q.id].s).map((q) => q.alerta + (q.qual && an.r[q.id].t ? ' ' + an.r[q.id].t : ''));
  };
  A.gasto = (clienteId) => A.db.lancamentos.filter((l) => l.tipo === 'receita' && l.clienteId === clienteId).reduce((t, l) => t + l.valor, 0);
  A.atendimentos = (clienteId) => A.db.agendamentos.filter((a) => a.tipo === 'atendimento' && a.clienteId === clienteId);
  A.ultimaVisita = (clienteId) => A.atendimentos(clienteId).filter((a) => a.status === 'finalizado').sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
  A.proximo = (clienteId) => A.atendimentos(clienteId).filter((a) => a.inicio >= A.agora() && !['cancelado', 'faltou'].includes(a.status)).sort((a, b) => (a.inicio > b.inicio ? 1 : -1))[0];
  // data em que a cliente deveria voltar, pelo intervalo do último serviço que tem retorno
  A.retorno = (clienteId) => {
    const u = A.atendimentos(clienteId).filter((a) => a.status === 'finalizado' && A.servico(a.servicoId).retorno).sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];
    if (!u) return null;
    return { data: A.dh(A.mais(u.inicio, A.servico(u.servicoId).retorno)), servicoId: u.servicoId };
  };
  A.textoModelo = (texto, clienteId, extra = {}) => {
    const c = A.cliente(clienteId);
    return texto.replace(/\{nome\}/g, c.nome.split(/\s+/)[0].slice(0, 20)).replace(/\{clinica\}/g, A.db.clinica.nome)
      .replace(/\{servico\}/g, extra.servico || 'seu procedimento').replace(/\{quando\}/g, extra.quando || '');
  };
  A.moverLead = (lead, etapa, texto) => {
    if (lead.etapa === etapa) return;
    const nome = etapa === 'perdido' ? 'Perdido' : (A.db.etapas.find((e) => e.id === etapa) || {}).nome;
    lead.etapa = etapa; lead.movido = A.agora();
    if (etapa === 'fechou') lead.fechadoEm = A.agora();
    lead.historico.push({ quando: A.agora(), texto: texto || 'Foi para ' + nome });
    A.salvar();
  };
  // junta tudo o que aconteceu com a cliente numa lista só, do mais novo pro mais antigo
  A.linhaDoTempo = (clienteId) => {
    const ev = [];
    A.atendimentos(clienteId).filter((a) => a.status === 'finalizado').forEach((a) => ev.push({ q: a.inicio, i: 'seringa', t: `${A.servico(a.servicoId).nome} com ${A.prof(a.profId).nome}` }));
    A.atendimentos(clienteId).filter((a) => a.status === 'faltou').forEach((a) => ev.push({ q: a.inicio, i: 'alerta', t: `Faltou: ${A.servico(a.servicoId).nome}` }));
    A.db.documentos.filter((x) => x.clienteId === clienteId && x.assinadoEm).forEach((x) => ev.push({ q: x.assinadoEm, i: 'doc', t: `${x.titulo}: assinado` }));
    A.db.orcamentos.filter((o) => o.clienteId === clienteId).forEach((o) => ev.push({ q: o.criado, i: 'check', t: `Orçamento ${o.status === 'aprovado' ? 'aprovado' : o.status === 'reprovado' ? 'reprovado' : 'enviado'} · ${A.brl(A.totalOrc(o))}` }));
    A.db.pacotes.filter((p) => p.clienteId === clienteId).forEach((p) => ev.push({ q: p.criado, i: 'pacote', t: `Comprou o pacote ${p.nome} (${p.total} sessões)` }));
    A.db.prontuario.filter((p) => p.clienteId === clienteId).forEach((p) => ev.push({ q: p.data, i: 'ficha', t: `Evolução registrada por ${A.prof(p.profId).nome}` }));
    const m = A.db.mensagens.filter((x) => x.clienteId === clienteId).sort((a, b) => (a.quando < b.quando ? 1 : -1))[0];
    if (m) ev.push({ q: m.quando, i: 'zap', t: 'Mensagem no WhatsApp' });
    A.db.leads.filter((l) => l.clienteId === clienteId).forEach((l) => ev.push({ q: l.criado, i: 'pessoa', t: `Chegou por ${l.origem}, com interesse em ${A.servico(l.servicoId).nome}` }));
    return ev.sort((a, b) => (a.q < b.q ? 1 : -1));
  };
})();
