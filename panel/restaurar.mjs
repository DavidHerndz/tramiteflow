import {lock,restore} from './ops.mjs';
import {fileURLToPath} from 'node:url';
import {readdirSync,mkdirSync} from 'node:fs';
const [mode,name,confirm]=process.argv.slice(2);
if(!['demo','local','production'].includes(mode))throw Error('Indica demo, local o production.');
const dir=fileURLToPath(new URL('../../backups/sqlite/'+mode+'/',import.meta.url));
const data=fileURLToPath(new URL('../../data/',import.meta.url));
const file=data+'panel'+(mode==='local'?'':'-'+mode)+'.sqlite';
if(!name)console.log(readdirSync(dir).filter(n=>n.endsWith('.sqlite')).sort().join('\n'));
else{
 if(confirm!=='--confirmar')throw Error('Agrega --confirmar para reemplazar la base.');
 mkdirSync(data,{recursive:true});lock(file);restore(file,dir,mode,name);console.log('Base restaurada. Vuelve a iniciar sesión y concilia los movimientos posteriores al respaldo.');
}
