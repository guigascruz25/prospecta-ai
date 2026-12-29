'use client';
import {useState,type FormEvent} from 'react';
import type {Snapshot} from '../lib/view-model';
import type {Business} from '../lib/config';
import {IntegrationsPanel} from './integrations-panel';
import {openingCopy,followUpCopy,previewCopy} from '../lib/outreach';

type Act=(payload:Record<string,unknown>,success?:string)=>Promise<boolean>;
export type SetupStep='business'|'audience'|'ai'|'instagram'|'messages'|'live';
export function setupSteps(data:Snapshot):{id:SetupStep;title:string;short:string;done:boolean}[]{
  return [
    {id:'business',title:'Seu negócio',short:'Quem você é e o que vende',done:data.readiness.business},
    {id:'audience',title:'Seu público',short:'Quem o sistema deve procurar',done:data.business.ICP_SEGMENTS.length>0&&Boolean(data.business.GEOGRAPHY)},
    {id:'ai',title:'Inteligência artificial',short:'Chave da OpenAI e limite de gasto',done:data.readiness.openai},
    {id:'instagram',title:'Instagram',short:'Conta oficial e Chrome da prospecção',done:data.readiness.meta&&data.browserConnected},
    {id:'messages',title:'Mensagens',short:'A abertura e os três retornos',done:Boolean(data.business.OPENING_TEMPLATE)&&data.business.FOLLOW_UP_TEMPLATES.length===3},
    {id:'live',title:'Testar e ligar',short:'Demonstração e modo real',done:data.readiness.liveAllowed}
  ];
}
const ideas=['Barbearias','Salões de beleza','Clínicas de estética','Clínicas odontológicas','Escritórios de advocacia','Escritórios de contabilidade','Restaurantes','Lojas de roupas','Academias','Imobiliárias','Pet shops','Oficinas mecânicas'];
const variables:[string,string][]=[['nome_empresa','Empresa encontrada'],['responsavel','Seu nome'],['empresa','Sua empresa'],['cidade','Sua cidade'],['solucao','O que você vende']];
const suggestedOpening='Oi, tudo bem? Aqui é {{responsavel}}, da {{empresa}}. Vi o perfil da {{nome_empresa}} e queria falar com quem cuida do negócio. É com você?';
const suggestedFollowUps=[
  'Oi! Passando para retomar minha mensagem. É você quem cuida dessa parte na {{nome_empresa}} ou pode me indicar a pessoa certa?',
  'Trabalho com {{solucao}} aqui em {{cidade}} e queria entender se faz sentido para vocês. Posso te mostrar como funciona, bem rápido?',
  'Vou encerrar meus contatos por aqui para não incomodar. Esta mensagem foi enviada com ajuda de inteligência artificial. Se um dia quiser conhecer {{solucao}}, é só responder. Obrigado!'
];
const digits=(value:string)=>value.replace(/\D/g,'');
export function whatsappLink(value:string){const number=digits(value);if(!number)return '';return `https://wa.me/${number.length<=11?`55${number}`:number}`;}
export function whatsappNumber(link:string){const number=digits(link).replace(/^55(?=\d{10,11}$)/,'');const match=number.match(/^(\d{2})(\d{4,5})(\d{4})$/);return match?`(${match[1]}) ${match[2]}-${match[3]}`:number;}

export function SetupPanel({data,busy,act,onRefresh,onDemo,onOpen,step,setStep}:{data:Snapshot;busy:boolean;act:Act;onRefresh:()=>Promise<void>;onDemo:()=>void;onOpen:(view:'leads'|'capture')=>void;step:SetupStep;setStep:(step:SetupStep)=>void}){
  const steps=setupSteps(data);
  const index=steps.findIndex(item=>item.id===step);
  const done=steps.filter(item=>item.done).length;
  const next=()=>{if(index<steps.length-1){setStep(steps[index+1].id);window.scrollTo({top:0});}};
  async function saveBusiness(changes:Partial<Business>){if(await act({action:'business',business:{...data.business,...changes}},'Salvo. Vamos para o próximo passo.'))next();}
  return <>
    <div className="page-heading"><div><h1>Configurar</h1><p>Seis passos, um de cada vez. Você pode parar e continuar depois.</p></div><div className="setup-progress" role="img" aria-label={`${done} de ${steps.length} passos prontos`}><strong>{done} de {steps.length}</strong><span><i style={{width:`${done/steps.length*100}%`}}/></span></div></div>
    <div className="setup">
      <nav className="setup-steps" aria-label="Passos da configuração">{steps.map((item,position)=><button key={item.id} aria-current={item.id===step?'step':undefined} className={`setup-step ${item.id===step?'current':''} ${item.done?'done':''}`} onClick={()=>setStep(item.id)}><span className="setup-number">{item.done?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg>:position+1}</span><span><strong>{item.title}</strong><small>{item.done?'Pronto':item.short}</small></span></button>)}</nav>
      <section className="setup-body">
        {step==='business'&&<BusinessStep business={data.business} busy={busy} onSave={saveBusiness}/>}
        {step==='audience'&&<AudienceStep business={data.business} busy={busy} onSave={saveBusiness}/>}
        {step==='ai'&&<><StepTitle title="Ligue a inteligência artificial" text="É ela que pesquisa as empresas e entende as respostas. Cole a chave da sua conta OpenAI e escolha quanto pode gastar por mês."/><IntegrationsPanel data={data} onRefresh={onRefresh} only={['openai']}/><StepNext onNext={next} done={data.readiness.openai}/></>}
        {step==='instagram'&&<><StepTitle title="Conecte o seu Instagram" text="São duas partes: a conta oficial, que lê e responde as mensagens, e o Chrome da prospecção, que abre as conversas."/><IntegrationsPanel data={data} onRefresh={onRefresh} only={['instagram','chrome']}/><StepNext onNext={next} done={data.readiness.meta&&data.browserConnected}/></>}
        {step==='messages'&&<MessagesStep business={data.business} busy={busy} onSave={saveBusiness}/>}
        {step==='live'&&<LiveStep data={data} busy={busy} act={act} onDemo={onDemo} onOpen={onOpen} steps={steps} setStep={setStep}/>}
      </section>
    </div>
  </>;
}
function StepTitle({title,text}:{title:string;text:string}){return <div className="setup-title"><h2>{title}</h2><p>{text}</p></div>;}
function StepNext({onNext,done}:{onNext:()=>void;done:boolean}){return <div className="setup-actions"><button className={done?'button primary large':'button large'} type="button" onClick={onNext}>{done?'Continuar':'Deixar para depois'}</button></div>;}
function BusinessStep({business,busy,onSave}:{business:Business;busy:boolean;onSave:(changes:Partial<Business>)=>Promise<void>}){
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();const form=new FormData(event.currentTarget);const text=(name:string)=>String(form.get(name)||'').trim();
    void onSave({OWNER_NAME:text('owner'),COMPANY_NAME:text('company'),PROJECT_NAME:text('project'),INSTAGRAM_HANDLE:text('instagram').replace(/^https?:\/\/(www\.)?instagram\.com\//,'').replace(/[/?].*$/,''),WHATSAPP_LINK:whatsappLink(text('whatsapp')),ONE_LINE_PITCH:text('pitch'),VERIFIED_CLAIMS:text('claims').split('\n').map(value=>value.trim()).filter(Boolean)});
  }
  return <form className="setup-card" onSubmit={submit}>
    <StepTitle title="Conte o que você vende" text="Essas informações aparecem nas mensagens. Escreva do jeito que você fala com um cliente."/>
    <div className="setup-fields">
      <label className="field">Seu nome<input name="owner" required defaultValue={business.OWNER_NAME} placeholder="Rafael Prado"/></label>
      <label className="field">Nome da empresa<input name="company" required defaultValue={business.COMPANY_NAME} placeholder="Agenda Cheia"/></label>
      <label className="field">Nome do que você vende<input name="project" required defaultValue={business.PROJECT_NAME} placeholder="Sistema de agendamento"/></label>
      <label className="field">Instagram da empresa<input name="instagram" required defaultValue={business.INSTAGRAM_HANDLE} placeholder="@suaempresa"/></label>
      <label className="field span-two">WhatsApp para receber os interessados<input name="whatsapp" required inputMode="tel" pattern="[^0-9]*([0-9][^0-9]*){10,13}" title="Digite o número com DDD" defaultValue={whatsappNumber(business.WHATSAPP_LINK)} placeholder="(34) 90000-0000"/></label>
      <label className="field span-two">Qual problema você resolve?<input name="pitch" required defaultValue={business.ONE_LINE_PITCH} placeholder="Organiza os horários e lembra o cliente pelo WhatsApp"/></label>
      <label className="field span-two">O que você pode afirmar com certeza?<small>Uma frase por linha. O sistema só usa afirmações que estão aqui.</small><textarea name="claims" required rows={3} defaultValue={business.VERIFIED_CLAIMS.join('\n')} placeholder="O cliente recebe um lembrete na véspera"/></label>
    </div>
    <div className="setup-actions"><button className="button primary large" disabled={busy}>Salvar e continuar</button></div>
  </form>;
}
function AudienceStep({business,busy,onSave}:{business:Business;busy:boolean;onSave:(changes:Partial<Business>)=>Promise<void>}){
  const [initialCity='',initialState='']=business.GEOGRAPHY.split(',').map(part=>part.trim());
  const [segments,setSegments]=useState(business.ICP_SEGMENTS);
  const [typing,setTyping]=useState('');
  const [city,setCity]=useState(initialCity);
  const [state,setState]=useState(initialState);
  const has=(value:string)=>segments.some(item=>item.toLowerCase()===value.toLowerCase());
  function add(value:string){const clean=value.trim();if(clean&&!has(clean))setSegments([...segments,clean]);setTyping('');}
  const all=typing.trim()&&!has(typing.trim())?[...segments,typing.trim()]:segments;
  return <form className="setup-card" onSubmit={event=>{event.preventDefault();if(all.length)void onSave({ICP_SEGMENTS:all,GEOGRAPHY:[city.trim(),state.trim()].filter(Boolean).join(', ')});}}>
    <StepTitle title="Quem você quer encontrar?" text="O sistema procura exatamente estes tipos de empresa, um por vez, na cidade que você escolher."/>
    <div className="setup-fields city"><label className="field">Cidade<input required value={city} onChange={event=>setCity(event.target.value.replace(',',''))} placeholder="Uberlândia"/></label><label className="field">Estado<input required maxLength={2} pattern="[A-Za-z]{2}" title="Sigla do estado, com duas letras" value={state} onChange={event=>setState(event.target.value.toUpperCase())} placeholder="MG"/></label></div>
    <div className="field"><label htmlFor="segment">Tipo de empresa</label><div className="chip-input"><input id="segment" value={typing} onChange={event=>setTyping(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&typing.trim()){event.preventDefault();add(typing);}}} placeholder="Escreva um tipo de empresa e toque em Adicionar"/><button className="button" type="button" disabled={!typing.trim()} onClick={()=>add(typing)}>Adicionar</button></div></div>
    {segments.length>0&&<div className="chips" aria-label="Público escolhido">{segments.map(item=><button key={item} type="button" className="chip on" aria-label={`Remover ${item}`} onClick={()=>setSegments(segments.filter(value=>value!==item))}>{item}<span aria-hidden="true">×</span></button>)}</div>}
    <p className="chips-label">Ideias para começar</p>
    <div className="chips">{ideas.filter(item=>!has(item)).map(item=><button key={item} type="button" className="chip" onClick={()=>add(item)}>+ {item}</button>)}</div>
    {all.length>0&&city&&<p className="setup-preview">A busca vai procurar <strong>{all.slice(0,3).join(', ').toLowerCase()}{all.length>3?` e mais ${all.length-3}`:''}</strong> em <strong>{city}</strong>.</p>}
    <div className="setup-actions"><button className="button primary large" disabled={busy||!all.length}>Salvar e continuar</button></div>
  </form>;
}
function MessagesStep({business,busy,onSave}:{business:Business;busy:boolean;onSave:(changes:Partial<Business>)=>Promise<void>}){
  const saved=business.FOLLOW_UP_TEMPLATES.length===3;
  const [texts,setTexts]=useState([business.OPENING_TEMPLATE||suggestedOpening,...(saved?business.FOLLOW_UP_TEMPLATES:suggestedFollowUps)]);
  const [open,setOpen]=useState(0);
  const labels:[string,string][]=[['Abertura','Primeira mensagem'],['Retorno 1','24 horas depois'],['Retorno 2','48 horas depois'],['Retorno 3','72 horas depois']];
  const draft={...business,OPENING_TEMPLATE:texts[0],FOLLOW_UP_TEMPLATES:texts.slice(1)};
  const example='Barbearia Modelo';
  const preview=previewCopy(()=>open===0?openingCopy({purpose:'prospect',name:example},draft):followUpCopy(open,draft,example));
  const change=(value:string)=>setTexts(texts.map((text,position)=>position===open?value:text));
  return <form className="setup-card" onSubmit={event=>{event.preventDefault();void onSave({OPENING_TEMPLATE:texts[0].trim(),FOLLOW_UP_TEMPLATES:texts.slice(1).map(text=>text.trim().replace(/\s*\n\s*/g,' '))});}}>
    <StepTitle title="O que o sistema vai escrever?" text={saved?'Estas são as mensagens que você aprovou. Se a pessoa responder, os retornos param na hora.':'Já deixamos uma sugestão pronta. Leia, mude o que quiser e salve. Se a pessoa responder, os retornos param na hora.'}/>
    <div className="message-tabs" role="tablist">{labels.map(([label,when],position)=><button key={label} role="tab" aria-selected={open===position} type="button" className={open===position?'active':''} onClick={()=>setOpen(position)}><strong>{label}</strong><small>{when}</small></button>)}</div>
    <div className="message-editor"><div><label className="field">{labels[open][0]}<textarea required maxLength={600} rows={6} value={texts[open]} onChange={event=>change(event.target.value)}/></label><p className="chips-label">Toque para colocar no texto</p><div className="chips">{variables.map(([key,label])=><button key={key} type="button" className="chip" onClick={()=>change(`${texts[open].trimEnd()} {{${key}}}`)}>+ {label}</button>)}</div></div><div className="phone-preview"><small>Como a pessoa vai ler</small><p>{preview}</p><span>{preview.length} de 600 letras</span></div></div>
    <div className="setup-actions"><button className="button primary large" disabled={busy||texts.some(text=>!text.trim())}>Aprovar mensagens e continuar</button></div>
  </form>;
}
function LiveStep({data,busy,act,onDemo,onOpen,steps,setStep}:{data:Snapshot;busy:boolean;act:Act;onDemo:()=>void;onOpen:(view:'leads'|'capture')=>void;steps:ReturnType<typeof setupSteps>;setStep:(step:SetupStep)=>void}){
  const [confirming,setConfirming]=useState(false);
  const live=data.mode==='live';
  const required=steps.filter(item=>item.id!=='live');
  const missing=required.filter(item=>!item.done);
  return <>
    <section className="setup-card"><StepTitle title="Primeiro, teste sem risco" text="A demonstração cria empresas fictícias e mostra a conversa acontecendo. Nenhuma mensagem sai do seu computador."/><div className="setup-actions start"><button className="button primary large" disabled={busy||live} onClick={onDemo}>Testar demonstração</button><button className="button large" onClick={()=>onOpen('leads')}>Ver conversas</button></div>{live&&<p className="form-help">A demonstração fica disponível no modo de simulação.</p>}</section>
    <section className={`setup-card live-card ${live?'on':''}`}><StepTitle title={live?'O modo real está ligado':'Depois, ligue o modo real'} text={live?`O sistema pode enviar mensagens pelo seu Instagram, até ${data.capture.contactLimit} por dia, entre ${data.limits.hours.replace('-',' e ')}.`:'Com o modo real ligado, as mensagens vão para empresas de verdade, pelo seu Instagram.'}/>
      {!live&&<ul className="live-list">{required.map(item=><li key={item.id} className={item.done?'done':''}><span aria-hidden="true">{item.done?'✓':'!'}</span>{item.title}{item.done?<small>Pronto</small>:<button className="text-button" onClick={()=>setStep(item.id)}>Concluir</button>}</li>)}</ul>}
      <div className="setup-actions start">{live?<><button className={data.paused?'button primary large':'button large danger'} disabled={busy} onClick={()=>void act({action:data.paused?'resume':'pause'},data.paused?'Prospecção iniciada.':'Prospecção pausada.')}>{data.paused?'Iniciar prospecção':'Pausar prospecção'}</button><button className="button large" disabled={busy} onClick={()=>void act({action:'operationMode',live:false,confirm:true},'Modo real desligado. Nenhuma mensagem será enviada.')}>Desligar modo real</button></>:<button className="button primary large" disabled={busy||missing.length>0} onClick={()=>setConfirming(true)}>{missing.length?`Faltam ${missing.length} ${missing.length===1?'passo':'passos'}`:'Ligar modo real'}</button>}</div>
    </section>
    {confirming&&<div className="modal-backdrop" onClick={()=>setConfirming(false)}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="live-title" onClick={event=>event.stopPropagation()}><div className="modal-body"><h2 id="live-title">Ligar o modo real?</h2><p>O sistema vai poder enviar mensagens pelo Instagram <strong>@{data.business.INSTAGRAM_HANDLE.replace(/^@/,'')}</strong>, até <strong>{data.capture.contactLimit} por dia</strong>.</p><p>Nada sai agora. A prospecção fica pausada até você tocar em Iniciar prospecção.</p><div className="setup-actions start"><button className="button primary large" disabled={busy} onClick={()=>{void act({action:'operationMode',live:true,confirm:true},'Modo real ligado. A prospecção está pausada até você iniciar.').then(()=>setConfirming(false));}}>Sim, ligar</button><button className="button large" onClick={()=>setConfirming(false)}>Agora não</button></div></div></section></div>}
  </>;
}
