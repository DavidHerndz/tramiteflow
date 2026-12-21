import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
for(const name of readdirSync(dir).filter(n=>n.endsWith('test.mjs'))){
 const t=spawnSync(process.execPath,['--no-warnings',name],{cwd:dir,stdio:'inherit'});
 if(t.status!==0)process.exit(1);
}
