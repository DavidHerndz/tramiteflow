import assert from 'node:assert/strict';
import {linkConfig} from './enlace.mjs';
import {permitted} from './mobile.mjs';
const e={TF_VPN_IP:'100.83.215.187',TF_LINK:'https://tf-demo.eu1.netbird.services/'};
const i={wt0:[{address:e.TF_VPN_IP}]};
const c=linkConfig(e,true,i);
assert.equal(c.host,'tf-demo.eu1.netbird.services');
assert.throws(()=>linkConfig(e,false,i));
assert.throws(()=>linkConfig({...e,TF_LINK:e.TF_LINK+'otra'},true,i));
assert.throws(()=>linkConfig({...e,TF_VPN_IP:'0.0.0.0'},true,i));
const test=(host,origin,ip='100.90.1.2')=>permitted(c,{socket:{remoteAddress:ip},headers:{host,origin},method:'POST'});
assert.ok(test(c.host,c.origin));
assert.ok(!test(c.host,'https://evil.example'));
assert.ok(!test('otro.eu1.netbird.services',c.origin));
assert.ok(!test(c.host,c.origin,'192.168.1.3'));
console.log('OK: enlace de demostración, IP privada, host y origen.');

assert.equal(linkConfig({...e,TF_REMOTE:'production'},false,i).host,c.host);
