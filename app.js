import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase = createClient('https://qztqcjgpczxpypfjvkfc.supabase.co', 'sb_publishable_Y8kxfB_b9_X5-D5IOmLG7w_aobU_-J3');
const $ = (id) => document.getElementById(id);
const loginView = $('login-view');
const dashboardView = $('dashboard-view');
const message = $('login-message');
async function showDashboard(user) {
  const { data: staff, error } = await supabase.from('staff_members').select('role,active').eq('user_id',user.id).maybeSingle();
  if (error || !staff || !staff.active) {
    await supabase.auth.signOut();
    throw new Error('Este usuário ainda não tem acesso autorizado à liderança. Peça ao administrador para liberar o acesso.');
  }
  loginView.hidden = true;
  dashboardView.hidden = false;
  $('staff-name').textContent = user.user_metadata?.display_name || user.email?.split('@')[0] || 'liderança';
  await loadDashboard();
}
async function countRows(table, filters) {
  let query = supabase.from(table).select('id',{count:'exact',head:true});
  if(filters) query = filters(query);
  const {count,error}=await query;
  if(error) throw error;
  return count ?? 0;
}
async function loadDashboard() {
  try {
    const [participants,groups,sessions] = await Promise.all([
      countRows('participants',q=>q.eq('active',true)),
      countRows('groups',q=>q.eq('active',true)),
      countRows('study_sessions',q=>q.eq('status','scheduled').gte('starts_at',new Date().toISOString()))
    ]);
    $('count-participants').textContent=participants;
    $('count-groups').textContent=groups;
    $('count-sessions').textContent=sessions;
    const {data,error}=await supabase.from('announcements').select('id,title,body,priority,created_at').order('created_at',{ascending:false}).limit(5);
    if(error) throw error;
    const list=$('announcements-list');
    if(!data?.length){list.textContent='Nenhum aviso publicado por enquanto.';return;}
    list.innerHTML=data.map(a=>'<article class="announcement"><strong></strong><p></p><small></small></article>').join('');
    [...list.children].forEach((el,i)=>{el.children[0].textContent=data[i].title;el.children[1].textContent=data[i].body;el.children[2].textContent=(data[i].priority==='urgent'?'URGENTE':data[i].priority==='important'?'IMPORTANTE':'AVISO')+' • '+new Date(data[i].created_at).toLocaleDateString('pt-BR')});
  } catch(e) {
    $('announcements-list').textContent='Não foi possível carregar os dados: '+e.message;
  }
}
$('login-form').addEventListener('submit',async e=>{
  e.preventDefault(); const button=e.currentTarget.querySelector('button');button.disabled=true;button.textContent='Entrando…';message.textContent='';
  try {
    const {data,error}=await supabase.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
    if(error) throw error;
    await showDashboard(data.user);
  } catch(err) {message.textContent=err.message||'Não foi possível entrar.';}
  finally {button.disabled=false;button.innerHTML='Entrar <span>→</span>';}
});
$('logout').addEventListener('click',async()=>{await supabase.auth.signOut();dashboardView.hidden=true;loginView.hidden=false;});
const {data:{session}}=await supabase.auth.getSession();
if(session?.user){try{await showDashboard(session.user)}catch(e){message.textContent=e.message;}}
if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{});}
