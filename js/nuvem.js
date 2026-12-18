// Conta e banco de dados. O login é pelo Supabase. Cada cliente, lead, agendamento, orçamento etc. vira
// uma linha na tabela est_itens (clínica, coleção, id, conteúdo), e as fotos vão pra uma pasta fechada no Storage.
// As telas continuam trabalhando com tudo em memória (App.db). Aqui só se compara o que mudou e se manda a diferença,
// e de tempos em tempos se busca o que os outros aparelhos da clínica mudaram.
(function () {
  const A = window.App;
  // endereço do banco e chave pública de navegador: vêm das variáveis do Vercel, por /api/config (ver api/config.js).
  // Quem protege os dados são as regras do banco, que só mostram a clínica de quem entrou.
  const CFG = window.ESTETIZ_CONFIG || {};
  const ENDERECO = CFG.url || '';
  const CHAVE = CFG.chave || '';
  const COLECOES = ['profissionais', 'salas', 'servicos', 'etapas', 'modelos', 'clientes', 'leads', 'mensagens', 'agendamentos', 'espera', 'orcamentos', 'pacotes', 'lancamentos', 'prontuario', 'documentos', 'fotos'];
  const ORDENADAS = ['profissionais', 'salas', 'servicos', 'etapas', 'modelos'];
  const EPOCA = '1970-01-01T00:00:00.000Z';
  const APAGAR = '\u0000apagar';
  // erros em que o banco recusa a linha por causa do conteúdo (grande demais, fora da regra): tentar de novo não resolve
  const RECUSA = ['23514', '22001', '54000'];
  const N = (A.nuvem = { estado: 'parado', pendentes: 0, email: '' });

  let sb = null, cid = '', sinc = new Map(), cursor = EPOCA, relogio = null, canal = null;
  let empurrando = false, denovo = false, puxando = false, puxarDenovo = false, tSalvar = null, tPuxar = null, falhas = 0;
  const recusados = new Map();

  const cliente = () => {
    if (!ENDERECO || !CHAVE) {
      const e = new Error(CFG.erro === 'chave_secreta'
        ? 'A chave em SUPABASE_ANON_KEY é a secreta. Troque pela chave publishable (ou anon) no Vercel e publique de novo.'
        : 'O sistema ainda não está ligado ao banco. Confira SUPABASE_URL e SUPABASE_ANON_KEY no Vercel e publique de novo.');
      e.semConfig = true;
      throw e;
    }
    if (!sb) {
      sb = window.supabase.createClient(ENDERECO, CHAVE, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'estetiz.sessao' } });
      sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT' && A.modo === 'nuvem' && cid) location.reload(); });
    }
    return sb;
  };

  // texto sempre igual pro mesmo conteúdo (o banco devolve as chaves em outra ordem)
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, c) => { o[c] = x[c]; return o; }, {}) : x));

  const pintar = (estado) => { N.estado = estado; if (A.pintarEstado) A.pintarEstado(); };
  // falha de internet (e não recusa do banco): nesse caso o que foi feito fica guardado no aparelho e sobe depois
  N.semRede = (e) => navigator.onLine === false || (!!e && !e.code && (e.name === 'AuthRetryableFetchError' || /TypeError|fetch|NetworkError|Load failed|AbortError/i.test(String(e.message || e))));

  /* ---------- o que está na memória, item por item ---------- */
  function mapa() {
    const m = new Map(), db = A.db;
    m.set('clinica/clinica', db.clinica);
    Object.keys(db.anamneses || {}).forEach((k) => m.set('anamneses/' + k, db.anamneses[k]));
    COLECOES.forEach((c) => (db[c] || []).forEach((x, i) => { if (ORDENADAS.includes(c)) x._o = i; m.set(c + '/' + x.id, x); }));
    return m;
  }
  // troca o conteúdo sem trocar o objeto, pra tela que está aberta não ficar com uma cópia velha na mão
  const troca = (alvo, novo) => { Object.keys(alvo).forEach((k) => delete alvo[k]); Object.assign(alvo, novo); };
  function por(colecao, id, dados) {
    const db = A.db;
    if (colecao === 'clinica') return troca(db.clinica, dados);
    if (colecao === 'anamneses') { db.anamneses[id] = dados; return; }
    if (!COLECOES.includes(colecao)) return;
    const lista = db[colecao] || (db[colecao] = []), atual = lista.find((x) => x.id === id);
    if (atual) troca(atual, dados); else lista.push(dados);
  }
  function tirar(colecao, id) {
    const db = A.db;
    if (colecao === 'anamneses') { delete db.anamneses[id]; return; }
    if (!COLECOES.includes(colecao)) return;
    const i = (db[colecao] || []).findIndex((x) => x.id === id);
    if (i >= 0) db[colecao].splice(i, 1);
  }
  const esqueleto = () => {
    const d = { clinica: { nome: 'Minha clínica', telefone: '', abre: '08:00', fecha: '19:00', usuario: '' }, anamneses: {} };
    COLECOES.forEach((c) => { d[c] = []; });
    return d;
  };
  // garante que o sistema tem o mínimo pra abrir (etapas do funil, um profissional, um serviço)
  function completar() {
    const db = A.db, base = A.semente();
    COLECOES.forEach((c) => { if (!Array.isArray(db[c])) db[c] = []; });
    if (!db.anamneses) db.anamneses = {};
    if (!db.clinica) db.clinica = esqueleto().clinica;
    ['abre', 'fecha'].forEach((k) => { if (!db.clinica[k]) db.clinica[k] = base.clinica[k]; });
    ORDENADAS.forEach((c) => { if (!db[c].length) db[c] = base[c]; db[c].sort((a, b) => (a._o || 0) - (b._o || 0) || (a.id < b.id ? -1 : 1)); });
  }

  /* ---------- cópia local (IndexedDB): abre na hora e guarda o que ainda não subiu ---------- */
  let bd = null;
  const abrirBd = () => new Promise((ok, erro) => {
    if (bd) return ok(bd);
    const r = indexedDB.open('estetiz-nuvem', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('fotos'); };
    r.onsuccess = () => { bd = r.result; ok(bd); };
    r.onerror = () => erro(r.error);
  });
  const ler = async (loja, k) => {
    try { const b = await abrirBd(); return await new Promise((ok) => { const r = b.transaction(loja).objectStore(loja).get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); }); } catch (e) { return undefined; }
  };
  const gravar = async (loja, k, v) => {
    try { const b = await abrirBd(); await new Promise((ok, erro) => { const t = b.transaction(loja, 'readwrite'); t.objectStore(loja).put(v, k); t.oncomplete = ok; t.onerror = () => erro(t.error); }); } catch (e) { /* sem cópia local, segue só com o banco */ }
  };
  function pendencias() {
    const atual = mapa(), pend = [], apagar = [];
    atual.forEach((v, k) => { const c = canon(v); if (sinc.get(k) !== c && recusados.get(k) !== c) pend.push(k); });
    sinc.forEach((_, k) => { if (!atual.has(k)) apagar.push(k); });
    return { atual, pend, apagar };
  }
  async function gravarCopia() {
    if (!cid) return;
    const { pend, apagar } = pendencias();
    await gravar('kv', 'db:' + cid, { db: JSON.parse(JSON.stringify(A.db)), cursor, pend: pend.concat([...recusados.keys()]), apagar });
  }

  /* ---------- mandar pro banco só o que mudou ---------- */
  async function empurrar() {
    if (!sb || !cid) return;
    if (empurrando) { denovo = true; return; }
    empurrando = true;
    try {
      const { atual, pend, apagar } = pendencias();
      N.pendentes = pend.length + apagar.length;
      if (!N.pendentes) { falhas = 0; pintar('salvo'); return; }
      pintar(falhas ? 'pendente' : 'salvando');
      const partes = (k) => { const i = k.indexOf('/'); return [k.slice(0, i), k.slice(i + 1)]; };
      const linhas = pend.map((k) => { const c = canon(atual.get(k)), [colecao, id] = partes(k); return { k, c, linha: { clinica_id: cid, colecao, id, dados: JSON.parse(c), apagado: false } }; })
        .concat(apagar.map((k) => { const [colecao, id] = partes(k); return { k, c: null, linha: { clinica_id: cid, colecao, id, dados: {}, apagado: true } }; }));
      const mandar = (lote) => sb.from('est_itens').upsert(lote.map((x) => x.linha), { onConflict: 'clinica_id,colecao,id' });
      const feito = (x) => (x.c === null ? sinc.delete(x.k) : sinc.set(x.k, x.c));
      for (let i = 0; i < linhas.length; i += 150) {
        const parte = linhas.slice(i, i + 150);
        const { error } = await mandar(parte);
        if (!error) { parte.forEach(feito); continue; }
        if (!RECUSA.includes(error.code)) throw error;
        // o banco recusou alguma linha do lote: manda uma por uma, pra uma linha ruim não travar as outras
        for (const x of parte) {
          const r = await mandar([x]);
          if (!r.error) feito(x);
          else if (RECUSA.includes(r.error.code)) { recusados.set(x.k, x.c); console.warn('estetiz: o banco recusou', x.k, r.error.message); A.aviso('Um registro ficou grande demais e não foi salvo no banco'); } else throw r.error;
        }
      }
      falhas = 0;
      await gravarCopia();
      N.pendentes = pendencias().pend.length;
      pintar(N.pendentes ? 'salvando' : 'salvo');
      if (N.pendentes) denovo = true;
    } catch (e) {
      falhas += 1; pintar('pendente');
      setTimeout(empurrar, Math.min(60000, 3000 * falhas));
    } finally {
      empurrando = false;
      if (denovo) { denovo = false; empurrar(); }
    }
  }

  /* ---------- buscar o que mudou no banco desde a última vez ---------- */
  async function puxar(completo) {
    if (!sb || !cid) return false;
    if (puxando) { puxarDenovo = true; return false; }
    puxando = true;
    let mudou = false;
    const novidades = []; // o que chegou de outro aparelho ou do link de agendamento, pra tela avisar
    try {
      const desde = completo ? EPOCA : new Date(Date.parse(cursor) - 5000).toISOString();
      let maior = cursor;
      for (let ini = 0; ; ini += 1000) {
        let q = sb.from('est_itens').select('colecao,id,dados,apagado,atualizado_em').eq('clinica_id', cid).gt('atualizado_em', desde)
          .order('atualizado_em').order('colecao').order('id').range(ini, ini + 999);
        if (completo) q = q.eq('apagado', false);
        const { data, error } = await q;
        if (error) throw error;
        const atual = mapa();
        data.forEach((r) => {
          if (Date.parse(r.atualizado_em) > Date.parse(maior)) maior = r.atualizado_em;
          const k = r.colecao + '/' + r.id, local = atual.get(k), s0 = sinc.get(k);
          if (completo) { por(r.colecao, r.id, r.dados); sinc.set(k, canon(r.dados)); mudou = true; return; } // começo sem cópia local: o banco manda
          if (local === undefined) {
            if (s0 !== undefined) { if (r.apagado) sinc.delete(k); return; } // apagado aqui e ainda não enviado
            if (r.apagado) return;
            por(r.colecao, r.id, r.dados); sinc.set(k, canon(r.dados)); mudou = true;
            novidades.push({ tipo: 'novo', colecao: r.colecao, dados: r.dados }); return;
          }
          const cl = canon(local);
          if (s0 === undefined) { if (!r.apagado && cl === canon(r.dados)) sinc.set(k, cl); return; } // criado aqui e ainda não enviado
          if (cl !== s0) return; // editado aqui e ainda não enviado: o daqui vence
          if (r.apagado) { tirar(r.colecao, r.id); sinc.delete(k); mudou = true; return; }
          const c = canon(r.dados);
          if (c !== s0) {
            let antes = {};
            try { antes = JSON.parse(s0); } catch (e) { /* sem versão anterior legível */ }
            por(r.colecao, r.id, r.dados); sinc.set(k, c); mudou = true;
            novidades.push({ tipo: 'mudou', colecao: r.colecao, dados: r.dados, antes });
          }
        });
        if (data.length < 1000) break;
      }
      cursor = maior;
      if (mudou) { completar(); await gravarCopia(); }
      if (novidades.length && A.aoReceber) { try { A.aoReceber(novidades); } catch (e) { /* aviso é enfeite, não pode travar a sincronização */ } }
      return mudou;
    } finally {
      puxando = false;
      if (puxarDenovo) { puxarDenovo = false; agendarPuxar(); }
    }
  }
  function agendarPuxar() {
    if (!cid) return;
    clearTimeout(tPuxar);
    tPuxar = setTimeout(async () => { try { if (await puxar(false)) A.redesenharSuave(); } catch (e) { /* tenta de novo no próximo ciclo */ } }, 700);
  }

  // primeira vez da clínica: entra a demonstração. A marca semeada garante que só um aparelho faz isso.
  async function semear() {
    const { data, error } = await sb.from('est_clinicas').update({ semeada: true }).eq('id', cid).eq('semeada', false).select('id');
    if (error) throw error;
    if (data && data.length) { A.db = A.semente(); await gravarCopia(); await empurrar(); return; }
    await new Promise((ok) => setTimeout(ok, 2500));
    await puxar(true);
  }

  function ligar() {
    if (canal) sb.removeChannel(canal);
    canal = sb.channel('est-' + cid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'est_itens', filter: 'clinica_id=eq.' + cid }, agendarPuxar)
      .subscribe();
    clearInterval(relogio);
    relogio = setInterval(() => { if (!document.hidden) { agendarPuxar(); if (N.pendentes) empurrar(); } }, 45000);
  }
  async function ciclo() { await gravarCopia(); empurrar(); }

  /* ---------- o que as telas usam ---------- */
  N.sessao = async () => {
    const { data } = await cliente().auth.getSession();
    if (data.session) {
      N.email = String(data.session.user.email || '');
      try { N.email = localStorage.getItem('estetiz.email') || N.email; } catch (e) { /* segue com o e-mail da sessão */ }
    }
    return data.session;
  };
  N.entrar = async (email, senha) => {
    const { data, error } = await cliente().auth.signInWithPassword({ email: String(email).trim().toLowerCase(), password: senha });
    if (error) throw error;
    N.email = String(email).trim().toLowerCase();
    try { localStorage.setItem('estetiz.email', N.email); } catch (e) { /* segue sem lembrar o e-mail */ }
    return data.session;
  };
  N.abrir = async () => {
    cliente(); A.modo = 'nuvem'; pintar('carregando');
    const { data: m, error } = await sb.from('est_membros').select('clinica_id').limit(1);
    let id = '';
    if (error) {
      if (!N.semRede(error)) throw error;
      try { id = localStorage.getItem('estetiz.clinica') || ''; } catch (e) { /* segue */ } // sem internet: a clínica que este aparelho abriu por último
    } else if (m.length) {
      id = m[0].clinica_id;
      try { localStorage.setItem('estetiz.clinica', id); } catch (e) { /* segue */ }
    } else { const e = new Error('Esta conta não está ligada a nenhuma clínica.'); e.semClinica = true; throw e; }
    const copia = id ? await ler('kv', 'db:' + id) : null;
    if (error && !(copia && copia.db)) throw error; // sem internet e sem cópia neste aparelho: não tem o que abrir
    cid = id; sinc = new Map(); recusados.clear();
    try {
      if (copia && copia.db) {
        A.db = copia.db; cursor = copia.cursor || EPOCA; completar();
        const pend = new Set(copia.pend || []);
        mapa().forEach((v, k) => { if (!pend.has(k)) sinc.set(k, canon(v)); });
        (copia.apagar || []).forEach((k) => sinc.set(k, APAGAR));
        try { await puxar(false); } catch (e) { pintar('pendente'); } // sem internet: abre com o que tem neste aparelho
      } else {
        A.db = esqueleto(); cursor = EPOCA;
        await puxar(true);
        if (!sinc.size) await semear();
      }
      completar();
    } catch (e) { cid = ''; throw e; }
    ligar(); empurrar(); conferirEndereco();
  };
  /* Endereço e liga e desliga do link de agendamento moram na linha da clínica e só mudam por função do banco:
     o endereço é único entre todas as clínicas, e o interruptor não pode ser religado por um aparelho com cópia velha.
     A tela guarda uma cópia dos dois em clinica.online só pra mostrar. */
  const chamar = async (nome, args) => {
    const { data, error } = await sb.rpc(nome, args);
    if (error) throw error;
    if (!data || !data.ok) { const e = new Error('recusado'); e.motivo = (data && data.motivo) || 'falhou'; throw e; }
    return data;
  };
  N.gravarEndereco = async (endereco) => (await chamar('est_definir_endereco', { p_clinica: cid, p_slug: endereco })).endereco;
  N.ligarLink = async (ligado) => {
    if (ligado) {
      // o banco confere o cadastro que está gravado lá, então primeiro sobe tudo o que está pendente neste aparelho
      clearTimeout(tSalvar); await gravarCopia(); empurrar();
      for (let i = 0; i < 60 && (empurrando || pendencias().pend.length); i += 1) await new Promise((ok) => setTimeout(ok, 150));
      if (empurrando || pendencias().pend.length) { const e = new Error('pendente'); e.motivo = 'sem_rede'; throw e; }
    }
    return (await chamar('est_ligar_link', { p_clinica: cid, p_ligado: !!ligado })).ligado;
  };
  // o que vale é o que está no banco (pode ter mudado em outro aparelho ou numa cópia carregada)
  async function conferirEndereco() {
    try {
      const { data, error } = await sb.from('est_clinicas').select('slug,link_ligado').eq('id', cid).limit(1);
      if (error || !data || !data.length) return;
      const certo = { endereco: data[0].slug || '', ligado: !!data[0].link_ligado }, o = A.db.clinica.online || {};
      if ((o.endereco || '') === certo.endereco && !!o.ligado === certo.ligado) return;
      A.db.clinica.online = Object.assign({}, o, certo);
      N.salvar(); if (A.redesenharSuave) A.redesenharSuave();
    } catch (e) { /* sem internet ou banco ainda sem as colunas: fica como está */ }
  }
  N.conferirLink = () => (cid ? conferirEndereco() : Promise.resolve());
  N.salvar = () => { if (!cid) return; if (N.estado !== 'pendente') pintar('salvando'); clearTimeout(tSalvar); tSalvar = setTimeout(ciclo, 350); };
  // sai só deste aparelho (os outros aparelhos da clínica continuam dentro). manterCopia guarda o que ainda não subiu.
  N.sair = async (manterCopia) => {
    clearInterval(relogio); clearTimeout(tSalvar); clearTimeout(tPuxar);
    cid = '';
    try { if (canal) sb.removeChannel(canal); } catch (e) { /* já estava fechado */ }
    canal = null;
    if (!manterCopia) {
      try {
        if (bd) { bd.close(); bd = null; }
        await new Promise((ok) => { const r = indexedDB.deleteDatabase('estetiz-nuvem'); r.onsuccess = r.onerror = r.onblocked = ok; });
      } catch (e) { /* sem cópia local */ }
      try { localStorage.removeItem('estetiz.email'); localStorage.removeItem('estetiz.clinica'); } catch (e) { /* segue */ }
    }
    try { await cliente().auth.signOut({ scope: 'local' }); } catch (e) { /* sem internet: a sessão é apagada logo abaixo */ }
    try { localStorage.removeItem('estetiz.sessao'); } catch (e) { /* segue */ }
  };
  N.fotoSalvar = async (id, dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    const { error } = await sb.storage.from('estetiz-fotos').upload(`${cid}/${id}.jpg`, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    await gravar('fotos', id, dataUrl);
  };
  N.fotoLer = async (id) => {
    const local = await ler('fotos', id);
    if (local) return local;
    const { data, error } = await sb.storage.from('estetiz-fotos').download(`${cid}/${id}.jpg`);
    if (error || !data) return '';
    const url = await new Promise((ok) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => ok(''); l.readAsDataURL(data); });
    if (url) gravar('fotos', id, url);
    return url;
  };
  N.sincronizar = () => { empurrar(); agendarPuxar(); };

  window.addEventListener('online', () => { if (cid) N.sincronizar(); });
  document.addEventListener('visibilitychange', () => {
    if (!cid) return;
    if (document.hidden) { clearTimeout(tSalvar); ciclo(); } else agendarPuxar();
  });
  window.addEventListener('beforeunload', (e) => {
    if (cid && (N.estado === 'salvando' || N.estado === 'pendente')) { e.preventDefault(); e.returnValue = ''; }
  });
})();
