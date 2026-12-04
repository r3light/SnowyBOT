import { postPayments,paymentResult } from './payments.js';
import { PermissionFlagsBits as P } from 'discord.js';
import { randomUUID } from 'node:crypto';
export function createSnowyAI({client,e,card,button,founder,get,del,vouchCount}){
 const pending=new Map(),history=new Map(),busy=new Set();
 const plain=s=>String(s||'').toLowerCase().replace(/https?:\/\/\S+/g,'[link removed]').replace(/[`*_~|#<>\[\]\\]/g,'').replace(/^\s*[-+]\s+/gm,'').trim().slice(0,1800)||'hey, what can i help with?';
 const actions=['ban','kick','timeout','untimeout','unban','purge','ticket-panel','ticket-close','payment'];
 const permissions={ban:P.BanMembers,unban:P.BanMembers,kick:P.KickMembers,timeout:P.ModerateMembers,untimeout:P.ModerateMembers,purge:P.ManageMessages,'ticket-panel':P.ManageChannels,'ticket-close':P.ManageChannels};
 const send=(m,t)=>m.reply(card(plain(t)));
 const validId=s=>typeof s==='string'&&/^\d{17,20}$/.test(s);
 async function authorize(g,user,channel,a){
  const actor=await g.members.fetch({user,force:true});
  if(!founder(actor))throw Error('founder role required');
  if(!channel.permissionsFor(actor)?.has(P.ViewChannel))throw Error('channel access required');
  const perm=permissions[a.action];
  if(perm&&!channel.permissionsFor(actor)?.has(perm))throw Error('missing permission');
  if(['ban','kick','timeout','untimeout'].includes(a.action)){
   const target=await g.members.fetch({user:a.target,force:true});
   if([g.ownerId,user,client.user.id].includes(target.id)||founder(target))throw Error('protected target');
   if(actor.id!==g.ownerId&&actor.roles.highest.comparePositionTo(target.roles.highest)<=0)throw Error('target role is too high');
   if(a.action==='ban'&&!target.bannable||a.action==='kick'&&!target.kickable||['timeout','untimeout'].includes(a.action)&&!target.moderatable)throw Error('bot cannot moderate target');
   return target;
  }
 }
 async function mention(m){
  if(!founder(m.member))return send(m,'hello! i’m snowy.');
  if(!e.GROQ_API_KEY)return send(m,'my groq api key is not configured.');
  const key=m.guildId+':'+m.channelId+':'+m.author.id;
  if(busy.has(key))return send(m,'i’m still working on your last request.');
  busy.add(key);
  try{
   const prompt=m.content.replace(new RegExp('<@!?'+client.user.id+'>','g'),'').trim();
   if(!prompt)return send(m,'hey, i’m snowy. what can i help with?');
   const previous=history.get(key)||[];
   const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+e.GROQ_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(25000),body:JSON.stringify({model:'openai/gpt-oss-120b',temperature:0.2,max_completion_tokens:1500,response_format:{type:'json_object'},messages:[{role:'system',content:'You are snowy, a helpful Discord admin assistant. Always use lowercase plain text, no markdown. Return JSON with reply, action, target, reason, amount. action must be chat or one of '+actions.join(', ')+'. Only propose an action when the current user explicitly requests it. Never invent IDs. For member actions require an explicit Discord user mention or numeric ID in the current request. amount is minutes for timeout (1 to 40320), or message count for purge (1 to 100). Ask for missing details. Payment means generating separate $5 one-month invoices; amount is the requested number of months (1 to 12), default 1. Never collect payment details. Never claim actions have happened. Do not request secrets or private data. For ordinary conversation use action chat.'},...previous,{role:'user',content:prompt}]})});
   if(!response.ok)throw Error('groq request failed: '+response.status);
   const data=await response.json();
   const a=JSON.parse(data.choices[0].message.content);
   if(!actions.includes(a.action)){
    const answer=plain(a.reply);
    if(history.size>=200&&!history.has(key))history.delete(history.keys().next().value);
    history.set(key,[...previous,{role:'user',content:prompt},{role:'assistant',content:answer}].slice(-6));
    return send(m,answer);
   }
   if(['ban','kick','timeout','untimeout','unban'].includes(a.action)&&(!validId(a.target)||!prompt.includes(a.target)))return send(m,'please mention the target member or provide their user id.');
   if(['timeout','purge'].includes(a.action)&&(!Number.isInteger(a.amount)||a.amount<1||a.amount>(a.action==='timeout'?40320:100)))return send(m,'please provide a valid amount.');
   if(a.action==='payment'){a.amount=a.amount??1;if(!Number.isInteger(a.amount)||a.amount<1||a.amount>12)return send(m,'choose 1 to 12 months.');}
   a.reason=String(a.reason||'requested via snowy').slice(0,300);
   await authorize(m.guild,m.author.id,m.channel,a);
   if(a.action==='ticket-close'&&!get('ticket',m.channelId))return send(m,'this is not a ticket.');
   const id=randomUUID();
   const summary=a.action==='payment'
    ? 'generate '+a.amount+' separate $5 invoices, total $'+(a.amount*5)+' in this channel'
    : a.action+(a.target?' user '+a.target:'')+(['timeout','purge'].includes(a.action)?' amount '+a.amount:'')+' in this channel';
   pending.set(id,{a,user:m.author.id,guild:m.guildId,channel:m.channelId,expires:Date.now()+60000});
   setTimeout(()=>pending.delete(id),60000);
   await m.reply(card(plain('confirm '+summary+'?'),{buttons:[button('confirm','ai-confirm:'+id),button('cancel','ai-cancel:'+id)]}));
  }catch(err){console.error('snowy ai:',err.message);await send(m,'i couldn’t complete that request. check my permissions or api configuration.').catch(()=>{});}
  finally{busy.delete(key);}
 }
 async function interaction(i){
  const [kind,id]=i.customId.split(':');
  const p=pending.get(id);
  if(!p||p.expires<Date.now()||p.user!==i.user.id||p.guild!==i.guildId||p.channel!==i.channelId||!founder(i.member))return i.reply(card('this request is expired or not yours.',{privateReply:true}));
  pending.delete(id);
  await i.deferUpdate();
  try{
   const a=p.a,target=await authorize(i.guild,i.user.id,i.channel,a);
   const reason=a.reason+' | requested by '+i.user.id;
   if(a.action==='ban')await target.ban({reason});
   else if(a.action==='kick')await target.kick(reason);
   else if(a.action==='timeout')await target.timeout(a.amount*60000,reason);
   else if(a.action==='untimeout')await target.timeout(null,reason);
   else if(a.action==='unban')await i.guild.members.unban(a.target,reason);
   else if(a.action==='purge')await i.channel.bulkDelete(a.amount,true);
   else if(a.action==='payment')return await i.editReply(card(paymentResult(await postPayments(i.channel,a.amount,{e,card,button}))));
   else if(a.action==='ticket-panel')await i.channel.send(card('need help? open a private ticket.',{buttons:[button('open ticket','ticket-open')]}));
   else if(a.action==='ticket-close'){
    if(!get('ticket',i.channelId))throw Error('not a ticket');
    await i.editReply(card('closing ticket.'));
    await i.channel.delete();del('ticket',i.channelId);return;
   }
   await i.editReply(card('done. '+a.action+' completed.'));
  }catch(err){console.error('snowy action:',err.message);await i.editReply(card('the action failed. check permissions and try again.')).catch(()=>{});}
 }
 return {mention,interaction:async i=>{
  if(i.customId.startsWith('ai-cancel:')){
   const id=i.customId.split(':')[1],p=pending.get(id);
   if(!p||p.user!==i.user.id||p.guild!==i.guildId||p.channel!==i.channelId||!founder(i.member))return i.reply(card('this request is not yours.',{privateReply:true}));
   pending.delete(id);return i.update(card('cancelled.'));
  }
  return interaction(i);
 }};
}
+(a.amount*5):a.action)+(a.target?' user '+a.target:'')+(['timeout','purge'].includes(a.action)?' amount '+a.amount:'')+' in this channel';
   pending.set(id,{a,user:m.author.id,guild:m.guildId,channel:m.channelId,expires:Date.now()+60000});
   setTimeout(()=>pending.delete(id),60000);
   await m.reply(card(plain('confirm '+summary+'?'),{buttons:[button('confirm','ai-confirm:'+id),button('cancel','ai-cancel:'+id)]}));
  }catch(err){console.error('snowy ai:',err.message);await send(m,'i couldn’t complete that request. check my permissions or api configuration.').catch(()=>{});}
  finally{busy.delete(key);}
 }
 async function interaction(i){
  const [kind,id]=i.customId.split(':');
  const p=pending.get(id);
  if(!p||p.expires<Date.now()||p.user!==i.user.id||p.guild!==i.guildId||p.channel!==i.channelId||!founder(i.member))return i.reply(card('this request is expired or not yours.',{privateReply:true}));
  pending.delete(id);
  await i.deferUpdate();
  try{
   const a=p.a,target=await authorize(i.guild,i.user.id,i.channel,a);
   const reason=a.reason+' | requested by '+i.user.id;
   if(a.action==='ban')await target.ban({reason});
   else if(a.action==='kick')await target.kick(reason);
   else if(a.action==='timeout')await target.timeout(a.amount*60000,reason);
   else if(a.action==='untimeout')await target.timeout(null,reason);
   else if(a.action==='unban')await i.guild.members.unban(a.target,reason);
   else if(a.action==='purge')await i.channel.bulkDelete(a.amount,true);
   else if(a.action==='payment')await i.channel.send(card('payment link',{buttons:[button('pay',null,e.PAY_URL||'https://example.com')]}));
   else if(a.action==='ticket-panel')await i.channel.send(card('need help? open a private ticket.',{buttons:[button('open ticket','ticket-open')]}));
   else if(a.action==='ticket-close'){
    if(!get('ticket',i.channelId))throw Error('not a ticket');
    await i.editReply(card('closing ticket.'));
    await i.channel.delete();del('ticket',i.channelId);return;
   }
   await i.editReply(card('done. '+a.action+' completed.'));
  }catch(err){console.error('snowy action:',err.message);await i.editReply(card('the action failed. check permissions and try again.')).catch(()=>{});}
 }
 return {mention,interaction:async i=>{
  if(i.customId.startsWith('ai-cancel:')){
   const id=i.customId.split(':')[1],p=pending.get(id);
   if(!p||p.user!==i.user.id||p.guild!==i.guildId||p.channel!==i.channelId||!founder(i.member))return i.reply(card('this request is not yours.',{privateReply:true}));
   pending.delete(id);return i.update(card('cancelled.'));
  }
  return interaction(i);
 }};
}
