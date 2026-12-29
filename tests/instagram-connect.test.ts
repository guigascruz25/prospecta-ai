import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {unlinkSync} from 'node:fs';

process.env.DATABASE_URL=`data/instagram-connect-test-${randomUUID()}.db`;
process.env.APP_MODE='simulation';process.env.ALLOW_LIVE_SENDS='false';
const {env}=await import('../src/lib/config');
const {discoverInstagram}=await import('../src/features/instagram-connect');
const {graph}=await import('../src/integrations/instagram');
const {sqlite}=await import('../src/db');
const original={...env};
after(()=>{Object.assign(env,original);sqlite.close();for(const suffix of ['','-wal','-shm'])try{unlinkSync(process.env.DATABASE_URL!+suffix);}catch{}});
const token='fixture-token-0123456789';
function meta(routes:Record<string,[number,unknown]>){
  const calls:string[]=[];
  return {calls,fetcher:async(url:string,init:RequestInit)=>{
    calls.push(url);assert(!url.includes(token));assert.equal((init.headers as Record<string,string>).Authorization,`Bearer ${token}`);assert.equal(init.method,undefined);
    const key=Object.keys(routes).find(value=>url.includes(value));const [status,body]=key?routes[key]:[400,{error:{message:token}}];
    return new Response(JSON.stringify(body),{status});
  }};
}
test('new Meta apps connect through the unified login and reveal the owner ID used in conversations',async()=>{
  const {calls,fetcher}=meta({'graph.facebook.com/v26.0/me/assigned':[200,{data:[{id:'111111',username:'outra'},{id:'222222',username:'AgendaCheia'}]}],'graph.facebook.com/v26.0/222222/conversations':[200,{data:[{id:'c1',participants:{data:[{id:'999999',username:'agendacheia'},{id:'5',username:'cliente'}]}}]}]});
  assert.deepEqual(await discoverInstagram(token,{handle:'@agendacheia',fetcher}),{host:'facebook',version:'v26.0',accountId:'222222',scopedId:'999999',username:'AgendaCheia'});
  assert(calls.every(url=>url.startsWith('https://graph.facebook.com/')));
});
test('older Meta apps keep working on the Instagram host',async()=>{
  const {fetcher}=meta({'graph.instagram.com/v24.0/me?':[200,{id:'333333',user_id:444444,username:'agendacheia'}],'graph.instagram.com/v24.0/444444/conversations':[200,{data:[]}]});
  assert.deepEqual(await discoverInstagram(token,{handle:'agendacheia',version:'v24.0',fetcher}),{host:'instagram',version:'v24.0',accountId:'444444',scopedId:'333333',username:'agendacheia'});
});
test('connection failures explain the next step and never expose the token',async()=>{
  const wrong=meta({'assigned_instagram_accounts':[200,{data:[{id:'111111',username:'outra'}]}]});
  await assert.rejects(discoverInstagram(token,{handle:'agendacheia',fetcher:wrong.fetcher}),/@outra.*@agendacheia/);
  const refused=meta({'assigned_instagram_accounts':[200,{data:[{id:'111111',username:'agendacheia'}]}]});
  await assert.rejects(discoverInstagram(token,{handle:'agendacheia',fetcher:refused.fetcher}),/permissão de mensagens/);
  await assert.rejects(discoverInstagram(token,{fetcher:meta({}).fetcher}),(error:Error)=>/não reconheceu/.test(error.message)&&!error.message.includes(token));
  await assert.rejects(discoverInstagram(token,{fetcher:async()=>{throw new Error(token);}}),(error:Error)=>/não respondeu/.test(error.message)&&!error.message.includes(token));
  await assert.rejects(discoverInstagram('com espaço no meio do token',{}),/token inteiro/);
});
test('reading and sending use the host of the connected app',async()=>{
  const previous=globalThis.fetch;const urls:string[]=[];
  globalThis.fetch=(async(url:string)=>{urls.push(String(url));return new Response('{}');}) as typeof fetch;
  try{Object.assign(env,{INSTAGRAM_GRAPH_VERSION:'v26.0',INSTAGRAM_PAGE_ACCESS_TOKEN:token,INSTAGRAM_API_HOST:'facebook'});await graph('1/messages');Object.assign(env,{INSTAGRAM_API_HOST:'instagram'});await graph('1/messages');}
  finally{globalThis.fetch=previous;}
  assert.deepEqual(urls,['https://graph.facebook.com/v26.0/1/messages','https://graph.instagram.com/v26.0/1/messages']);
});
