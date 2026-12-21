const firstKey=location.hash.slice(1);
if(firstKey)history.replaceState(null,'','/login');
const $=s=>document.querySelector(s);
const form=$('#login-form'),submit=$('#login-submit'),error=$('#login-error');
let setup=false;
async function init(){
 const r=await fetch('/auth/status',{cache:'no-store'});if(!r.ok)throw Error('No se pudo conectar con TrámiteFlow.');const b=await r.json();
 if(b.authenticated){location.replace('/');return;}
 setup=b.setupRequired;
 $('#remember-block').hidden=setup||!window.isSecureContext;
 if(setup){
   if(/^[a-f0-9]{64}$/.test(firstKey)){
    $('#code').value=firstKey;$('#code').type='password';$('#code').readOnly=true;
    $('#code').nextElementSibling.textContent='Código local listo. Crea tu cuenta de administrador.';
   }
   $('#login-title').textContent='Configura tu cuenta';
   $('#login-desc').textContent='Crea el primer administrador de esta base local.';
   $('#setup-fields').hidden=false;$('#setup-fields').disabled=false;
   $('#password').autocomplete='new-password';$('#password').minLength=12;$('#password-hint').hidden=false;
   submit.textContent='Crear cuenta y entrar';
 }
 form.hidden=false;
}
form.addEventListener('submit',async e=>{
 e.preventDefault();submit.disabled=true;error.textContent='';
 try{
   const r=await fetch('/auth/'+(setup?'setup':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   const b=await r.json();if(!r.ok)throw Error(b.error||'No se pudo entrar.');
   form.reset();location.replace('/');
 }catch(e){error.textContent=e.message;$('#password').value='';}
 finally{submit.disabled=false;}
});
init().catch(e=>error.textContent=e.message);
