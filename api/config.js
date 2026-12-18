// Entrega pro navegador o endereço do banco e a chave pública do Supabase, lidos das variáveis do Vercel
// (SUPABASE_URL e SUPABASE_ANON_KEY). As telas carregam isto antes de tudo, em /api/config.
// Só passam por aqui as duas informações públicas. Se alguém colar a chave secreta por engano, ela não sai daqui.
module.exports = (req, res) => {
  const limpa = (v) => String(v || '').trim();
  const url = limpa(process.env.SUPABASE_URL).replace(/\/+$/, '');
  let chave = limpa(process.env.SUPABASE_ANON_KEY);
  let erro = '';
  if (!url || !chave) erro = 'sem_variaveis';
  if (chave.startsWith('sb_secret') || papelDaChave(chave) === 'service_role') { chave = ''; erro = 'chave_secreta'; }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end('window.ESTETIZ_CONFIG = ' + JSON.stringify({ url, chave, erro }) + ';\n');
};

// chave no formato antigo (JWT): o papel fica escrito dentro dela
function papelDaChave(chave) {
  try {
    const meio = chave.split('.')[1];
    if (!meio) return '';
    return JSON.parse(Buffer.from(meio, 'base64').toString('utf8')).role || '';
  } catch (e) {
    return '';
  }
}
