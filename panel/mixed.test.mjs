import assert from 'node:assert/strict';
import {classify} from './ai.mjs';
import {parseMessage} from './core.mjs';
const catalog=[{id:2,name:'Acta de nacimiento',aliases:'actas de nacimiento'},{id:4,name:'CURP',aliases:'curps'}];
const fetcher=async()=>({ok:true,json:async()=>({message:{content:JSON.stringify({kind:'pedido',items:[{serviceId:2,qty:2},{serviceId:4,qty:3}]})}})});
for(const text of ['Buen día, me ayudas con 3 actas de nacimiento y dos CURP por favor','Buen día, ¿me podrías ayudar a sacar 3 actas de nacimiento y dos CURP, porfa?']){
 const expected=[{serviceId:2,qty:3},{serviceId:4,qty:2}];
 assert.deepEqual(parseMessage(text,catalog).items,expected);
 assert.deepEqual((await classify(text,catalog,{fetcher})).items,expected)
}
assert.equal((await classify('¿Cuánto cuesta todo?',catalog,{fetcher})).kind,'ambiguo');
console.log('OK · Cantidades mixtas y protección ante inversión de cantidades por el modelo.');
