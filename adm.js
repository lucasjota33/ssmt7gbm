// A autorização real é feita pelo Supabase em cada operação.
let baseId = null;
let ingresso = 0;
function souAdm() {
  return !!baseId && baseId === state.user?.id;
}
async function entrarNaBase() {
  const versao = ++ingresso;
  baseId = null;
  Object.assign(state,{items:[],open:false,editing:null,importacao:null,error:'',loading:false,fechado:false});
  Object.assign(cnhState,{page:'viaturas',rows:[],query:'',filter:'',category:''});
  cnhState.sequence++;
  printArea.innerHTML = '';
  screen.textContent = 'Verificando acesso…';
  const {data,error} = await sb.rpc('ssmt_base');
  if (versao !== ingresso || !state.user) return;
  if (error || !data) {
    screen.innerHTML = '<div class="login"><h2>SSMT · 7º GBM</h2><p>'+
      (error ? 'Não foi possível verificar o acesso. Confira a configuração do banco.' :
       'Sem acesso ao setor. Solicite a liberação ao administrador.')+
      '</p><button id="rever">Verificar acesso</button> <button id="sairAdm">Sair</button></div>';
    document.getElementById('rever').onclick = entrarNaBase;
    document.getElementById('sairAdm').onclick = sairAdm;
    return;
  }
  baseId = data;
  await carregar();
}
async function sairAdm(){
  ingresso++;
  baseId=null;
  state.user=null;
  state.items=[];
  printArea.innerHTML='';
  await sb.auth.signOut({scope:'local'});
  location.reload();
}
async function mostrarADM(aviso=''){
  if(!souAdm()) return;
  const atual = ++ingresso;
  cnhState.sequence++;
  cnhState.page='adm';
  state.open=false;
  state.importacao=null;
  printArea.innerHTML='';
  screen.innerHTML = `<header><h1>SSMT · 7º GBM</h1><button id="sairAdm">Sair</button></header>
    <main><section class="card" style="padding:20px">
    <h2>ADM · Acessos da equipe</h2>
    <p>Administrador · ${esc(state.user.email)}</p>
    <p>Para entrar na equipe, o usuário cria uma conta e confirma o e-mail. Libere apenas pessoas do setor. Todos os autorizados podem consultar, editar e excluir registros compartilhados.</p>
    <button id="atualizar">Atualizar lista</button>
    <p role="status">${esc(aviso)}</p><div id="equipe">Consultando contas…</div>
    </section></main>`;
  renderSectionNav();
  document.getElementById('sairAdm').onclick=sairAdm;
  document.getElementById('atualizar').onclick=()=>mostrarADM();
  const box=document.getElementById('equipe');
  const {data,error}=await sb.rpc('ssmt_equipe');
  if(!box.isConnected || atual!==ingresso) return;
  if(error || !data?.length){
    box.textContent=error?'Falha ao carregar usuários.':'Nenhuma outra conta cadastrada.';
    return;
  }
  box.innerHTML=data.map((u,i)=>`<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid #ddd;padding:16px 0">
    <div style="flex:1;overflow-wrap:anywhere"><b>${esc(u.login)}</b><br>
    ${u.ativo?'Acesso ativo':u.ativo===false?'Acesso revogado':u.confirmado?'Aguardando liberação':'E-mail não confirmado'}</div>
    <button data-i="${i}" ${!u.confirmado&&!u.ativo?'disabled':''}>${u.ativo?'Revogar acesso':'Liberar acesso'}</button>
    <button data-i="${i}" data-excluir style="color:#b91c1c">Excluir conta</button></div>`).join('');
  box.onclick=async event=>{
    const btn=event.target.closest('[data-i]');
    if(!btn || btn.disabled || !souAdm()) return;
    const u=data[Number(btn.dataset.i)];
    const apagar=btn.hasAttribute('data-excluir');
    if(apagar){
      if(prompt('Excluir permanentemente a conta '+u.login+'? Dados particulares vinculados podem ser apagados. Os registros do setor permanecem. Digite o e-mail para confirmar.')!==u.login) return;
    } else if(!confirm((u.ativo?'Revogar o acesso de ':'Permitir consulta e edição para ')+u.login+'?')) return;
    box.querySelectorAll('button').forEach(b=>b.disabled=true);
    document.getElementById('atualizar').disabled=true;
    let mensagem;
    try {
      if(apagar){
        const {data:{session}}=await sb.auth.getSession();
        if(!session) throw Error('Entre novamente.');
        const r=await fetch('/api/excluir-usuario',{method:'POST',
          headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
          body:JSON.stringify({id:u.uid,email:u.login})});
        const result=await r.json().catch(()=>({}));
        if(!r.ok || !result.ok) throw Error(result.erro||'Verifique a função de exclusão na Vercel.');
        mensagem='Conta excluída.';
      } else {
        const {error}=await sb.rpc('ssmt_acesso',{alvo:u.uid,liberar:!u.ativo});
        if(error) throw Error(error.message);
        mensagem=u.ativo?'Acesso revogado. Conta preservada.':'Acesso liberado.';
      }
    } catch(e){ mensagem=e.message; }
    if(box.isConnected && souAdm()) mostrarADM(mensagem);
  };
}

async function revalidarEquipe(){
  if (!baseId || !state.user || document.hidden) return;
  const atual=state.user.id;
  const {data,error}=await sb.rpc('ssmt_base');
  if (state.user?.id!==atual || !baseId) return;
  if(error || data!==baseId) {
    document.querySelectorAll('dialog').forEach(d=>d.remove());
    await entrarNaBase();
  }
}
window.addEventListener('focus',revalidarEquipe);
setInterval(revalidarEquipe,60000);
