// Exclusivo da Vercel. Nunca enviar a chave administrativa ao navegador.
const url = 'https://ufqkvgxldpehbhxfsfuw.supabase.co';
module.exports = async function excluir(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, erro) => res.status(status).json({erro});
  if (req.method !== 'POST') return fail(405, 'Use POST.');
  const token = req.headers.authorization || '';
  if (!/^Bearer [\w.-]+$/.test(token)) return fail(401, 'Entre novamente.');
  const {id, email} = req.body || {};
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
      typeof email !== 'string' || !email) return fail(400, 'Confira a conta.');
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return fail(503, 'Configure a chave administrativa na Vercel.');
  try {
    // Autorização sob o JWT do operador, nunca sob a chave privilegiada.
    const headers = {apikey: 'sb_publishable_t_Pn88MWAyOKNf89oFGjXQ_XDibOVAJ', Authorization: token, 'Content-Type':'application/json'};
    const rpc = (name, body) => fetch(url+'/rest/v1/rpc/'+name, {
      method:'POST', headers, body:JSON.stringify(body), redirect:'error'
    });
    const lista = await rpc('ssmt_equipe', {});
    if (!lista.ok) return fail(403, 'Somente o administrador pode excluir contas.');
    // A função exclui o próprio administrador da lista.
    const alvo = (await lista.json()).find(u => u.uid === id && u.login === email);
    if (!alvo) return fail(403, 'Conta inválida ou protegida.');
    const bloqueio = await rpc('ssmt_acesso', {alvo:id, liberar:false});
    if (!bloqueio.ok) return fail(409, 'Não foi possível revogar o acesso.');
    const del = await fetch(url+'/auth/v1/admin/users/'+id, {
      method:'DELETE', redirect:'error',
      headers:{apikey:secret, Authorization:'Bearer '+secret}
    });
    if (!del.ok) return fail(409,'Acesso revogado. Exclusão recusada pelo Supabase. Verifique os vínculos da conta.');
    return res.status(200).json({ok:true});
  } catch {
    return fail(502,'Operação não confirmada. Atualize a lista antes de tentar novamente.');
  }
};
