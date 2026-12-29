import {z} from 'zod';
import {env,getBusiness} from '../lib/config';
import {saveIntegrationSettings} from './integration-settings';
import {setSetting,now} from './crm';

// Meta has two official connections for the same messages API. Apps created since the
// Unified Login launch answer on graph.facebook.com; older apps keep graph.instagram.com.
export type InstagramHost='facebook'|'instagram';
export const instagramOrigins:Record<InstagramHost,string>={facebook:'https://graph.facebook.com',instagram:'https://graph.instagram.com'};
export const defaultGraphVersion='v26.0';
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
export type InstagramConnection={host:InstagramHost;version:string;accountId:string;scopedId:string;username:string};

const unified=z.object({data:z.array(z.object({id:z.string(),username:z.string()}))});
const direct=z.object({id:z.string(),user_id:z.union([z.string(),z.number()]).transform(String),username:z.string()});
const inboxSchema=z.object({data:z.array(z.object({id:z.string(),participants:z.object({data:z.array(z.object({id:z.string(),username:z.string().optional()}))}).optional()}))});
const clean=(value:string)=>value.replace(/^@/,'').trim().toLowerCase();

export async function discoverInstagram(token:string,options:{handle?:string;version?:string;fetcher?:Fetcher}={}):Promise<InstagramConnection> {
  if(!/^[A-Za-z0-9_|.-]{20,2000}$/.test(token))throw new Error('Cole o token inteiro, sem espaços, do jeito que a Meta mostrou.');
  const version=options.version&&/^v\d+\.\d+$/.test(options.version)?options.version:defaultGraphVersion;
  const fetcher=options.fetcher||fetch;
  let unreachable=false;
  async function read(host:InstagramHost,path:string) {
    let response:Response;
    try{response=await fetcher(`${instagramOrigins[host]}/${version}/${path}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(15000)});}
    catch{unreachable=true;return null;}
    if(response.status>=500||response.status===429)unreachable=true;
    // The provider's error body can echo request data, so it is never shown or logged.
    return response.ok?await response.json().catch(()=>null) as unknown:null;
  }
  const accounts:{host:InstagramHost;accountId:string;scopedId:string;username:string}[]=[];
  const assigned=unified.safeParse(await read('facebook','me/assigned_instagram_accounts?fields=id,username'));
  if(assigned.success)for(const item of assigned.data.data)accounts.push({host:'facebook',accountId:item.id,scopedId:'',username:item.username});
  if(!accounts.length){
    const me=direct.safeParse(await read('instagram','me?fields=id,user_id,username'));
    if(me.success)accounts.push({host:'instagram',accountId:me.data.user_id,scopedId:me.data.id===me.data.user_id?'':me.data.id,username:me.data.username});
  }
  if(!accounts.length)throw new Error(unreachable?'A Meta não respondeu agora. Confira a internet e tente de novo em alguns minutos.':'A Meta não reconheceu esse token. Gere outro no painel da Meta e cole aqui.');
  const handle=clean(options.handle||'');
  const account=handle?accounts.find(item=>clean(item.username)===handle):accounts.length===1?accounts[0]:undefined;
  if(!account)throw new Error(handle?`Esse token é de ${accounts.map(item=>'@'+item.username).join(', ')}, mas em Seu negócio está @${handle}. Use o token da mesma conta.`:'Esse token tem mais de uma conta. Preencha primeiro o Instagram em Seu negócio.');
  const inbox=inboxSchema.safeParse(await read(account.host,`${encodeURIComponent(account.accountId)}/conversations?platform=instagram&fields=id,participants&limit=5`));
  if(!inbox.success)throw new Error(`Encontrei @${account.username}, mas a Meta não deixou ler as mensagens. Confira a permissão de mensagens do Instagram e gere outro token.`);
  // Meta can list the owner in conversations under a second ID; the poller must recognise both.
  const seen=inbox.data.data.flatMap(item=>item.participants?.data||[]).find(item=>item.username&&clean(item.username)===clean(account.username)&&item.id!==account.accountId);
  return {...account,scopedId:seen?.id||account.scopedId,version};
}
export async function connectInstagram(input:string|undefined,fetcher?:Fetcher) {
  const token=(input||'').trim()||env.INSTAGRAM_PAGE_ACCESS_TOKEN;
  if(!token)throw new Error('Cole o token de acesso antes de conectar.');
  const found=await discoverInstagram(token,{handle:getBusiness().INSTAGRAM_HANDLE,version:env.INSTAGRAM_GRAPH_VERSION,fetcher});
  saveIntegrationSettings('instagram',{INSTAGRAM_PAGE_ACCESS_TOKEN:token,INSTAGRAM_BUSINESS_ACCOUNT_ID:found.accountId,INSTAGRAM_SCOPED_ACCOUNT_ID:found.scopedId,INSTAGRAM_GRAPH_VERSION:found.version,INSTAGRAM_API_HOST:found.host});
  setSetting('instagram_connection_verified_at',now());
  return {username:found.username,host:found.host};
}
