import {startStore} from './store.js';
import { Client, GatewayIntentBits as I, Events, ActivityType, ChannelType, PermissionFlagsBits as P, SlashCommandBuilder, MessageFlags } from 'discord.js';
import { Database } from 'bun:sqlite';
import { createSnowyAI } from './ai.js';
import { postPayments,paymentResult,MAX_MONTHS } from './payments.js';
const e=process.env;
for(const k of ['DISCORD_TOKEN','GUILD_ID','FOUNDER_ROLE_ID']) if(!e[k]) throw Error('Missing '+k);
const owners=new Set((e.OWNER_IDS||'').split(',').map(x=>x.trim()));
const client=new Client({intents:[I.Guilds,I.GuildMembers,I.GuildMessages,I.MessageContent]});
const db=new Database('snowy.sqlite');
db.run('CREATE TABLE IF NOT EXISTS kv (kind TEXT, key TEXT, value TEXT, PRIMARY KEY(kind,key))');
const get=(k,id)=>{const r=db.query('SELECT value FROM kv WHERE kind=? AND key=?').get(k,id);return r?JSON.parse(r.value):null};
const put=(k,id,v)=>db.run('INSERT OR REPLACE INTO kv VALUES (?,?,?)',[k,id,JSON.stringify(v)]);
const del=(k,id)=>db.run('DELETE FROM kv WHERE kind=? AND key=?',[k,id]);
const all=k=>db.query('SELECT key,value FROM kv WHERE kind=?').all(k);
const safeUrl=u=>{const x=new URL(u);if(!['https:','http:'].includes(x.protocol))throw Error('Invalid URL');return x.href};
const button=(label,id,url)=>({type:2,style:url?5:2,label,...(url?{url:safeUrl(url)}:{custom_id:id})});
function card(body,{title,buttons=[],image,footer,privateReply=false}={}){
 const components=[{type:10,content:(title?'## '+title+'\n':'')+body}];
 if(image)components.push({type:12,items:[{media:{url:safeUrl(image)}}]});
 if(footer)components.push({type:14,divider:true},{type:10,content:footer});
 if(buttons.length)components.push({type:1,components:buttons});
 return {flags:MessageFlags.IsComponentsV2|(privateReply?MessageFlags.Ephemeral:0),components:[{type:17,accent_color:0,components}],allowedMentions:{parse:[]}};
}
const founder=m=>m?.roles?.cache?.has(e.FOUNDER_ROLE_ID)||m?.roles?.includes?.(e.FOUNDER_ROLE_ID);
const cmd=(n,d)=>new SlashCommandBuilder().setName(n).setDescription(d);
const str=(c,n,d,r=false,max=1000)=>c.addStringOption(o=>o.setName(n).setDescription(d).setRequired(r).setMaxLength(max));
const usr=c=>c.addUserOption(o=>o.setName('user').setDescription('Target member').setRequired(true));
const num=(c,n,min,max)=>c.addIntegerOption(o=>o.setName(n).setDescription(n).setRequired(true).setMinValue(min).setMaxValue(max));
const commands=[
 cmd('help','Snowy command list'),
 str(usr(cmd('ban','Ban a member')),'reason','Reason'),
 str(usr(cmd('kick','Kick a member')),'reason','Reason'),
 str(num(usr(cmd('timeout','Timeout a member')),'minutes',1,40320),'reason','Reason'),
 usr(cmd('untimeout','Remove timeout')),
 str(cmd('unban','Unban by user ID'),'id','User ID',true,20),
 num(cmd('purge','Delete recent messages'),'amount',1,100),
 str(str(cmd('autoresponder','Set an exact-match autoresponder'),'trigger','Trigger',true,100),'response','Response',true),
 str(cmd('autoresponder-remove','Remove an autoresponder'),'trigger','Trigger',true,100),
 cmd('autoresponder-list','List autoresponders'),
 str(cmd('sticky','Set sticky in this channel'),'body','Message',true),
 cmd('unsticky','Remove sticky'),
 cmd('ticket-panel','Post a public ticket panel'),
 cmd('ticket-close','Close current ticket'),
 str(str(str(str(str(str(cmd('embed','Create a Components V2 message'),'body','Message body',true,3500),'title','Optional title',false,200),'button','Button label',false,80),'link','Button URL',false,500),'image','Image URL',false,500),'footer','Footer',false,200),
 cmd('payment','Generate a combined checkout link').addIntegerOption(o=>o.setName('months').setDescription('Number of months to purchase').setMinValue(1).setMaxValue(MAX_MONTHS)),
 cmd('ping','Check latency')
];
function count(){const g=client.guilds.cache.get(e.GUILD_ID);if(g)client.user.setActivity(g.memberCount+' members in Snowy',{type:ActivityType.Watching});}
async function profile(){
 if(e.SYNC_PROFILE!=='true')return;
 const patch={};
 for(const [key,url] of [['avatar',e.AVATAR_URL],['banner',e.BANNER_URL]])if(url){
  const r=await fetch(safeUrl(url));if(!r.ok)throw Error('Profile download failed');
  const b=Buffer.from(await r.arrayBuffer());if(b.length>10*1024*1024)throw Error('Image too large');
  const mime=r.headers.get('content-type')?.split(';')[0];if(!['image/png','image/jpeg','image/gif','image/webp'].includes(mime))throw Error('Invalid image type');
  patch[key]='data:'+mime+';base64,'+b.toString('base64');
 }
 if(Object.keys(patch).length)await client.rest.patch('/users/@me',{body:patch});
}
client.once(Events.ClientReady,async()=>{
 for(const g of client.guilds.cache.values())if(g.id!==e.GUILD_ID)await g.leave().catch(console.error);
 const g=client.guilds.cache.get(e.GUILD_ID);if(!g){console.error('Snowy guild not found');return;}
 await client.application.commands.set([]);
 await g.commands.set(commands.map(c=>c.toJSON()));
 if(g.members.me?.nickname!=='Snow')await g.members.me?.setNickname('Snow').catch(console.error);
 count();setInterval(count,60000);
 if(e.VOUCH_CHANNEL_ID){const ch=await g.channels.fetch(e.VOUCH_CHANNEL_ID).catch(()=>null);if(ch?.isTextBased())await queueVouch(ch.id,()=>refreshVouch(ch)).catch(console.error);}
 await profile().catch(console.error);
 console.log('Snowy online');
});
client.on(Events.GuildCreate,g=>{if(g.id!==e.GUILD_ID)g.leave().catch(console.error);else count()});
client.on(Events.GuildMemberAdd,count);client.on(Events.GuildMemberRemove,count);
const busy=new Set();
const vouchHint='use +vouch [text] to vouch us!';
db.run('CREATE TABLE IF NOT EXISTS vouch_counts (guild_id TEXT PRIMARY KEY, total INTEGER NOT NULL DEFAULT 0)');
const vouchCount=()=>db.query('SELECT total FROM vouch_counts WHERE guild_id=?').get(e.GUILD_ID)?.total||0;
const incrementVouch=()=>db.run('INSERT INTO vouch_counts (guild_id,total) VALUES (?,1) ON CONFLICT(guild_id) DO UPDATE SET total=total+1',[e.GUILD_ID]);
const escapeText=s=>s.replace(/[\\`*_~|>#\[\]]/g,ch=>'\\'+ch).replace(/\n/g,' ');
function vouchCard(m,body){
 return {flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]},components:[{type:17,accent_color:0,components:[{type:9,components:[{type:10,content:'## '+escapeText(m.member?.displayName||m.author.displayName)+' (@'+escapeText(m.author.username)+')'},{type:10,content:'**+1 vouch** '+escapeText(body)}],accessory:{type:11,media:{url:m.author.displayAvatarURL({size:128})}}}]}]};
}
const vouchQueue=new Map();
function queueVouch(channel,fn){
 const prev=vouchQueue.get(channel)||Promise.resolve();
 const next=prev.catch(()=>{}).then(fn);
 vouchQueue.set(channel,next);
 return next.finally(()=>{if(vouchQueue.get(channel)===next)vouchQueue.delete(channel);});
}
async function refreshVouch(channel){
 const old=get('vouch-sticky',channel.id);
 if(old?.last)await channel.messages.delete(old.last).catch(()=>{});
 const sent=await channel.send(card(vouchHint,{footer:'**Total vouches:** '+vouchCount().toLocaleString('en-US')}));
 put('vouch-sticky',channel.id,{last:sent.id});
}
const ai=createSnowyAI({client,e,card,button,founder,get,del,vouchCount});
client.on(Events.MessageCreate,async m=>{
 if(m.author.bot||m.guildId!==e.GUILD_ID)return;
 try{
 const match=m.content.match(/^\+vouch(?:\s+([\s\S]*))?$/i);
 if(e.VOUCH_CHANNEL_ID&&m.channelId!==e.VOUCH_CHANNEL_ID&&match)return;
 if(match||m.channelId===e.VOUCH_CHANNEL_ID||get('vouch-sticky',m.channelId)){
  await queueVouch(m.channelId,async()=>{
   if(match&&match[1]?.trim()){
    await m.channel.send(vouchCard(m,match[1].trim()));
    incrementVouch();
    await m.delete().catch(()=>{});
   }
   await refreshVouch(m.channel);
  });
  if(match)return;
 }
 if(await prefixCommand(m))return;
 if(m.mentions.users.has(client.user.id)){
 await ai.mention(m);
 }else{const r=get('auto',m.content.trim().toLowerCase());if(r)await m.reply(card(r));}
 const s=get('sticky',m.channelId);if(!s||busy.has(m.channelId))return;
 busy.add(m.channelId);
 try{if(s.last)await m.channel.messages.delete(s.last).catch(()=>{});const sent=await m.channel.send(card(s.body));put('sticky',m.channelId,{body:s.body,last:sent.id});}finally{busy.delete(m.channelId);}
 }catch(err){console.error(err);}
});
async function executeCommand(i,reply){
 const o=i.options,s=n=>o.getString(n),n=i.commandName;
 const required={ban:P.BanMembers,unban:P.BanMembers,kick:P.KickMembers,timeout:P.ModerateMembers,untimeout:P.ModerateMembers,purge:P.ManageMessages,'ticket-close':P.ManageChannels,'ticket-panel':P.ManageChannels};
 if(required[n]&&!i.channel.permissionsFor(await i.guild.members.fetch(i.user.id))?.has(required[n]))return reply('Missing permission.');
 if(n==='help')return reply(commands.map(c=>'!'+c.name+' /'+c.name+' — '+c.description).join('\n'),{title:'Snowy commands'});
 if(n==='ping')return reply('Gateway: '+client.ws.ping+' ms');
 if(n==='embed'){
  if(Boolean(s('button'))!==Boolean(s('link')))return reply('Provide both button label and URL.');
  await i.channel.send(card(s('body'),{title:s('title'),footer:s('footer'),image:s('image'),buttons:s('link')?[button(s('button'),null,s('link'))]:[]}));return reply('Message published.');
 }
 if(n==='autoresponder'){put('auto',s('trigger').trim().toLowerCase(),s('response'));return reply('Autoresponder saved.');}
 if(n==='autoresponder-remove'){del('auto',s('trigger').trim().toLowerCase());return reply('Removed.');}
 if(n==='autoresponder-list')return reply(all('auto').map(r=>r.key).join('\n').slice(0,3500)||'No autoresponders.');
 if(n==='sticky'||n==='unsticky'){
  const old=get('sticky',i.channelId);if(old?.last)await i.channel.messages.delete(old.last).catch(()=>{});
  del('sticky',i.channelId);
  if(n==='sticky'){const msg=await i.channel.send(card(s('body')));put('sticky',i.channelId,{body:s('body'),last:msg.id});}
  return reply(n==='sticky'?'Sticky saved.':'Sticky removed.');
 }
 if(n==='ticket-panel'){await i.channel.send(card('Need help? Open a private ticket.',{title:'Snowy Support',buttons:[button('Open ticket','ticket-open')]}));return reply('Panel posted.');}
 if(n==='ticket-close'){if(!get('ticket',i.channelId))return reply('Not a ticket.');await reply('Closing ticket.');await i.channel.delete();del('ticket',i.channelId);return;}
 if(n==='purge'){const removed=await i.channel.bulkDelete(o.getInteger('amount'),true);return reply('Deleted '+removed.size+' messages.');}
 if(n==='unban'){await i.guild.members.unban(s('id'));return reply('Unbanned.');}
 if(n==='payment'){return reply(paymentResult(await postPayments(i.channel,o.getInteger('months')??1,{e,card,button})));}
 const u=o.getUser('user');if(!u)return reply('Unknown command or missing target.');const m=await i.guild.members.fetch(u.id).catch(()=>null);
 if(!m||m.id===i.guild.ownerId||m.id===client.user.id||m.id===i.user.id)return reply('Invalid target.');
 const actor=await i.guild.members.fetch(i.user.id);
 if(actor.id!==i.guild.ownerId&&actor.roles.highest.comparePositionTo(m.roles.highest)<=0)return reply('Target role is too high.');
 const reason=s('reason')||'Snowy moderation by '+i.user.id;
 if(n==='ban')await m.ban({reason});
 else if(n==='kick')await m.kick(reason);
 else if(n==='timeout')await m.timeout(o.getInteger('minutes')*60000,reason);
 else if(n==='untimeout')await m.timeout(null,reason);
 else return reply('Unknown command.');
 return reply('Moderation action completed.');
}
const prefixUsage={
 help:'',ping:'',ban:'@user [reason]',kick:'@user [reason]',timeout:'@user minutes [reason]',untimeout:'@user',unban:'user_id',purge:'amount',autoresponder:'trigger | response','autoresponder-remove':'trigger','autoresponder-list':'',sticky:'body',unsticky:'','ticket-panel':'','ticket-close':'',embed:'body [| title | button | link | image | footer]',payment:'[months]'
};
async function prefixCommand(m){
 const match=m.content.match(/^!([a-z-]+)(?:\s+([\s\S]*))?$/i);
 if(!match)return false;
 const n=match[1].toLowerCase(),raw=(match[2]||'').trim();
 if(!Object.hasOwn(prefixUsage,n))return false;
 if(!founder(m.member)){await m.reply(card('Founder role required.'));return true;}
 const reply=(body,opts={})=>m.reply(card(body,opts));
 const usage=()=>reply('Usage: !'+n+' '+prefixUsage[n]);
 const strings={},numbers={},users={};
 if(['ban','kick','timeout','untimeout','unban'].includes(n)){
  const parts=raw.match(/^(?:<@!?(\d{17,20})>|(\d{17,20}))(?:\s+([\s\S]*))?$/);
  if(!parts){await usage();return true;}
  const id=parts[1]||parts[2],rest=parts[3]||'';
  users.user={id};strings.id=id;strings.reason=rest||null;
  if(n==='timeout'){
   const t=rest.match(/^(\d+)(?:\s+([\s\S]*))?$/);
   if(!t||Number(t[1])<1||Number(t[1])>40320){await usage();return true;}
   numbers.minutes=Number(t[1]);strings.reason=t[2]||null;
  }
 }else if(n==='payment'){
  if(raw&&(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>MAX_MONTHS)){await usage();return true;}
  numbers.months=raw?Number(raw):1;
 }else if(n==='purge'){
  if(!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100){await usage();return true;}
  numbers.amount=Number(raw);
 }else if(n==='autoresponder'){
  const pos=raw.indexOf('|');
  if(pos<1||!raw.slice(pos+1).trim()){await usage();return true;}
  strings.trigger=raw.slice(0,pos).trim();strings.response=raw.slice(pos+1).trim();
 }else if(n==='autoresponder-remove'||n==='sticky'){
  if(!raw){await usage();return true;}
  strings[n==='sticky'?'body':'trigger']=raw;
 }else if(n==='embed'){
  const parts=raw.split('|').map(s=>s.trim());
  if(!parts[0]||parts.length>6){await usage();return true;}
  ['body','title','button','link','image','footer'].forEach((k,j)=>strings[k]=parts[j]||null);
 }
 if(Object.values(strings).some(s=>s&&s.length>3500)){await reply('Input is too long.');return true;}
 if(n==='help'){await reply(Object.entries(prefixUsage).map(([k,v])=>'!'+k+(v?' '+v:'')).join('\n'),{title:'Snowy prefix commands'});return true;}
 try{await executeCommand({guild:m.guild,channel:m.channel,channelId:m.channelId,user:m.author,commandName:n,options:{getString:k=>strings[k]??null,getInteger:k=>numbers[k]??null,getUser:k=>users[k]??null}},reply);}
 catch(err){console.error(err);await reply('Action failed. Check permissions, input and bot logs.').catch(()=>{});}
 return true;
}

const locks=new Set();
client.on(Events.InteractionCreate,async i=>{
 if(i.guildId!==e.GUILD_ID)return;
 const reply=(body,opts={})=>i.editReply(card(body,opts));
 try{
 if(i.isButton()){
  if(/^ai-(confirm|cancel):/.test(i.customId))return await ai.interaction(i);
  if(!['ticket-open','ticket-close'].includes(i.customId))return;
  await i.deferReply({flags:MessageFlags.Ephemeral});
  if(i.customId==='ticket-open'){
   if(locks.has(i.user.id))return reply('Ticket is being created.');
   locks.add(i.user.id);
   try{
    const existing=all('ticket').find(r=>JSON.parse(r.value)===i.user.id&&i.guild.channels.cache.has(r.key));
    if(existing)return reply('Your ticket: <#'+existing.key+'>');
    const ch=await i.guild.channels.create({name:'ticket-'+i.user.id, type:ChannelType.GuildText,...(e.TICKET_CATEGORY_ID?{parent:e.TICKET_CATEGORY_ID}:{}),permissionOverwrites:[{id:i.guild.id,deny:[P.ViewChannel]},{id:i.user.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]},{id:e.FOUNDER_ROLE_ID,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]},{id:client.user.id,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory]}]});
    put('ticket',ch.id,i.user.id);
    await ch.send(card('Describe your issue here.',{title:'Snowy Support',buttons:[button('Close ticket','ticket-close')]}));
    return reply('Ticket opened: <#'+ch.id+'>');
   }finally{locks.delete(i.user.id);}
  }
  if(!get('ticket',i.channelId)||(!founder(i.member)&&get('ticket',i.channelId)!==i.user.id))return reply('Not authorized.');
  await reply('Closing ticket.');await i.channel.delete();del('ticket',i.channelId);return;
 }
 if(!i.isChatInputCommand())return;
 if(!founder(i.member))return i.reply(card('Founder role required.',{privateReply:true}));
 await i.deferReply({flags:MessageFlags.Ephemeral});
 return await executeCommand(i,reply);
 }catch(err){console.error(err);const payload=card('Action failed. Check permissions, input and bot logs.',{privateReply:true});if(i.deferred||i.replied)await i.editReply(payload).catch(()=>{});else await i.reply(payload).catch(()=>{});}
});
client.on(Events.Error,console.error);
client.login(e.DISCORD_TOKEN);

startStore();

// HTTP health endpoint for the hosting proxy.
if (e.SERVER_PORT) {
  const server = Bun.serve({
    hostname: '0.0.0.0',
    port: Number(e.SERVER_PORT),
    fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === '/' || path === '/health') return Response.json({service:'Snowy', online:true, discordReady:client.isReady()});
      return new Response('Not found', {status:404});
    }
  });
  console.log('Snowy HTTP server listening on port '+server.port);
}
