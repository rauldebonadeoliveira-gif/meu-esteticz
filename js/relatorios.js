// Relatórios: onde o funil vaza, de onde vem quem fecha, o que mais fatura e como anda a agenda.
(function () {
  const A = window.App, { esc } = A;
  const E = (A.relEstado = { dias: 90 });
  const ORDEM = ['novo', 'conversa', 'avaliacao', 'orcamento', 'fechou'];

  A.telas.relatorios = (el) => {
    const db = A.db, h = A.hoje(), dentro = (q) => q && A.diasEntre(q, h) <= E.dias && A.diasEntre(q, h) >= 0;
    const leads = db.leads.filter((l) => dentro(l.criado));
    const soma = (ls, k = 'valor') => ls.reduce((t, x) => t + x[k], 0);
    // quantos chegaram pelo menos até cada etapa (perdido conta só na entrada)
    const chegou = ORDEM.map((e, i) => leads.filter((l) => l.etapa !== 'perdido' && ORDEM.indexOf(l.etapa) >= i).length + (i === 0 ? leads.filter((l) => l.etapa === 'perdido').length : 0));
    const origens = A.ORIGENS.map((o) => { const ls = leads.filter((l) => l.origem === o), f = ls.filter((l) => l.etapa === 'fechou'); return { o, n: ls.length, f: f.length, v: soma(f) }; }).filter((x) => x.n).sort((a, b) => b.v - a.v || b.n - a.n);
    const maxO = Math.max(1, ...origens.map((x) => x.n));
    const rec = db.lancamentos.filter((l) => l.tipo === 'receita' && dentro(l.data));
    const porServ = {}; rec.forEach((l) => { porServ[l.descricao] = (porServ[l.descricao] || 0) + l.valor; });
    const servs = Object.entries(porServ).sort((a, b) => b[1] - a[1]).slice(0, 7), maxS = Math.max(1, ...servs.map((x) => x[1]));
    const motivos = {}; db.leads.filter((l) => l.etapa === 'perdido' && dentro(l.movido)).forEach((l) => { motivos[l.motivo || 'Sem motivo'] = (motivos[l.motivo || 'Sem motivo'] || 0) + 1; });
    const mots = Object.entries(motivos).sort((a, b) => b[1] - a[1]), maxM = Math.max(1, ...mots.map((x) => x[1]));
    const ags = db.agendamentos.filter((a) => a.tipo === 'atendimento' && dentro(a.inicio));
    const exp = (() => { const [a, b] = [db.clinica.abre, db.clinica.fecha].map((x) => x.split(':').map(Number)); return (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]); })();
    const profs = db.profissionais.map((p) => {
      const meus = ags.filter((a) => a.profId === p.id), feitos = meus.filter((a) => a.status === 'finalizado'), faltas = meus.filter((a) => a.status === 'faltou');
      const dias = new Set(meus.map((a) => a.inicio.slice(0, 10))).size;
      return { p, feitos: feitos.length, faltas: faltas.length, ocup: dias ? Math.round((soma(meus.filter((a) => a.status !== 'faltou'), 'duracao') / (dias * exp)) * 100) : 0 };
    });
    const feitos = ags.filter((a) => a.status === 'finalizado').length, faltas = ags.filter((a) => a.status === 'faltou').length;
    const fechados = leads.filter((l) => l.etapa === 'fechou');

    el.innerHTML = A.topo('Relatórios', `<div class="seg">${[[30, '30 dias'], [90, '90 dias'], [365, '1 ano']].map(([d, n]) => `<button data-dias="${d}" class="${E.dias === d ? 'on' : ''}">${n}</button>`).join('')}</div>`)
      + `<div class="kpis"><div class="cartao kpi"><div><span>Leads no período</span><b>${leads.length}</b></div></div>
        <div class="cartao kpi"><div><span>De cada 10, fecham</span><b>${leads.length ? ((fechados.length / leads.length) * 10).toFixed(1).replace('.', ',') : '0'}</b></div></div>
        <div class="cartao kpi"><div><span>Ticket médio</span><b>${A.brl(fechados.length ? Math.round(soma(fechados) / fechados.length) : 0)}</b></div></div>
        <div class="cartao kpi"><div><span>Faltas</span><b>${feitos + faltas ? Math.round((faltas / (feitos + faltas)) * 100) : 0}%</b></div></div></div>
      <div class="meio">
        <div class="cartao pd"><h3>Onde o funil vaza</h3><p class="sub" style="margin:2px 0 12px">Quantos leads chegaram pelo menos até cada etapa.</p><div class="fun">${ORDEM.map((e, i) => `<div style="width:${Math.max(30, (chegou[i] / Math.max(1, chegou[0])) * 100)}%"><span>${esc((db.etapas.find((x) => x.id === e) || {}).nome || e)}</span><b>${chegou[i]}${i ? ` · ${Math.round((chegou[i] / Math.max(1, chegou[0])) * 100)}%` : ''}</b></div>`).join('')}</div></div>
        <div class="cartao pd"><h3>De onde vem quem fecha</h3><p class="sub" style="margin:2px 0 12px">Leads por origem, quantos fecharam e quanto renderam.</p>${origens.map((x) => `<div class="bar"><span class="t">${esc(x.o)}</span>${A.barra((x.n / maxO) * 100)}<span class="v">${x.f} de ${x.n} · ${A.brl(x.v)}</span></div>`).join('') || '<p class="sub">Sem leads no período.</p>'}</div>
        <div class="cartao pd"><h3>O que mais fatura</h3><p class="sub" style="margin:2px 0 12px">Recebido por serviço: ${A.brl(soma(rec))} no total.</p>${servs.map(([n, v]) => `<div class="bar"><span class="t">${esc(n)}</span>${A.barra((v / maxS) * 100, 'verde')}<span class="v">${A.brl(v)}</span></div>`).join('') || '<p class="sub">Sem recebimentos no período.</p>'}</div>
        <div class="cartao pd"><h3>Por que não fecha</h3><p class="sub" style="margin:2px 0 12px">Motivo anotado em cada lead perdido.</p>${mots.map(([n, v]) => `<div class="bar"><span class="t">${esc(n)}</span>${A.barra((v / maxM) * 100)}<span class="v">${v}</span></div>`).join('') || '<p class="sub">Nenhum lead perdido no período.</p>'}</div>
      </div>
      <div class="cartao rolar" style="margin-top:14px"><table class="tb"><thead><tr><th>Profissional</th><th>Atendimentos feitos</th><th>Faltas</th><th>Agenda ocupada nos dias que atendeu</th></tr></thead><tbody>${profs.map((x) => `<tr><td><div class="lin">${A.avatar(x.p.nome)}<b>${esc(x.p.nome)}</b></div></td><td>${x.feitos}</td><td>${x.faltas}</td><td><div class="lin"><div style="flex:1;max-width:220px">${A.barra(x.ocup)}</div><b>${x.ocup}%</b></div></td></tr>`).join('')}</tbody></table></div>`;
    el.onclick = (e) => { const b = e.target.closest('[data-dias]'); if (b) { E.dias = Number(b.dataset.dias); A.desenhar(); } };
  };
})();
