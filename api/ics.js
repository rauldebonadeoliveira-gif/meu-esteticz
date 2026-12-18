// Arquivo de calendário pro iPhone: o Safari só oferece "Adicionar à agenda" quando o .ics vem de um endereço https de verdade.
// Não guarda nada e não consulta o banco: devolve em formato de calendário o que veio no endereço (hora de início, hora de fim, título e lugar).
module.exports = (req, res) => {
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const hora = /^[0-9]{8}T[0-9]{6}$/;
  const barra = String.fromCharCode(92);
  const limpa = (t, n) => String(t || '').split(barra).join(' ').replace(/[\u0000-\u001f,;]/g, ' ').replace(/ +/g, ' ').trim().slice(0, n);
  if (!hora.test(q.i || '') || !hora.test(q.f || '')) { res.statusCode = 400; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('pedido inválido'); }
  const agora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//estetiz//agendamento//PT', 'BEGIN:VEVENT', `UID:${q.i}-${Math.random().toString(36).slice(2, 12)}@estetiz`,
    `DTSTAMP:${agora}`, `DTSTART:${q.i}`, `DTEND:${q.f}`, `SUMMARY:${limpa(q.t, 120) || 'Horário marcado'}`];
  if (q.l) linhas.push(`LOCATION:${limpa(q.l, 200)}`);
  linhas.push('END:VEVENT', 'END:VCALENDAR');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="meu-horario.ics"');
  res.setHeader('Cache-Control', 'no-store');
  res.end(linhas.join('\r\n') + '\r\n');
};
