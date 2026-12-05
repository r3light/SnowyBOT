import {Database} from 'bun:sqlite';
import {timingSafeEqual} from 'node:crypto';
export function startStore(){
 const e=process.env;
 if(!e.SERVER_PORT)return;
 const db=new Database('store.sqlite');
 db.run('CREATE TABLE IF NOT EXISTS catalog (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
 db.query('INSERT OR IGNORE INTO catalog VALUES (1,?)').run(JSON.stringify([{id:'vps',name:'Snowy VPS',description:'One month of VPS hosting',cents:500}]));
 const defaults=[{"id":"vps","name":"Cheap VPS","cents":500,"period":1,"description":"Cheap VPS"},{"id":"linux","name":"Linux VM API","cents":400,"period":2,"description":"Linux VM API"},{"id":"android","name":"Android VM API","cents":400,"period":2,"description":"Android VM API"},{"id":"ai","name":"AI API","cents":100,"period":1,"description":"AI API"},{"id":"scramcloud","name":"ScramCloud API","cents":500,"period":2,"description":"ScramCloud API"},{"id":"games","name":"Games API","cents":1000,"period":0,"description":"Games API"},{"id":"movies","name":"Movies API","cents":1000,"period":0,"description":"Movies API"},{"id":"books","name":"Books API","cents":1000,"period":0,"description":"Books API"},{"id":"anime","name":"Anime API","cents":1000,"period":0,"description":"Anime API"},{"id":"music","name":"Music API","cents":1000,"period":0,"description":"Music API"},{"id":"cloud-games","name":"Cloud games API","cents":500,"period":1,"description":"Cloud games API"},{"id":"entertainment","name":"Entertainment Bundle","cents":2500,"period":0,"description":"Games, Movies, Books, Anime and Music APIs"},{"id":"cloud","name":"Cloud Bundle","cents":700,"period":1,"description":"ScramCloud and Cloud games API"},{"id":"machines","name":"Machines Bundle","cents":800,"period":1,"description":"Android VM, Linux VM and VPS"}];
 db.run('CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY)');
 db.transaction(()=>{if(!db.query("SELECT id FROM migrations WHERE id='pricing-v2'").get()){db.query('UPDATE catalog SET data=? WHERE id=1').run(JSON.stringify(defaults));db.query("INSERT INTO migrations VALUES ('pricing-v2')").run()}})();
 const products=()=>JSON.parse(db.query('SELECT data FROM catalog WHERE id=1').get().data).map(p=>({...p,period:p.period??defaults.find(d=>d.id===p.id)?.period??1}));
 const auth=r=>{const a=Buffer.from(r.headers.get('Authorization')||''),b=Buffer.from('Bearer '+(e.STORE_ADMIN_PASSWORD||''));return !!e.STORE_ADMIN_PASSWORD&&a.length===b.length&&timingSafeEqual(a,b)};
 let windowStart=Date.now(),count=0;
 Bun.serve({hostname:'0.0.0.0',port:Number(e.SERVER_PORT),maxRequestBodySize:65536,async fetch(r){
 const origin=r.headers.get('Origin');const headers={'Access-Control-Allow-Origin':e.STORE_ORIGIN||'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Cache-Control':'no-store'};
 const json=(v,status=200)=>Response.json(v,{status,headers});
 if(r.method==='OPTIONS')return new Response(null,{status:204,headers});
 const path=new URL(r.url).pathname;
 try{
 if(r.method==='GET'&&path==='/healthz')return json({name:'Snowy',online:true});
 if(r.method==='GET'&&path==='/')return new Response(Bun.file(new URL('./index.html',import.meta.url)),{headers:{'Content-Type':'text/html; charset=utf-8'}});
 if(r.method==='GET'&&path==='/config.js')return new Response('export const API = location.origin;', {headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'}});
 if(path==='/products'&&r.method==='GET')return json(products());
 if(path==='/admin/products'){
 if(!auth(r))return json({error:'Unauthorized'},401);
 if(r.method==='GET')return json(products());
 if(r.method==='PUT'){const p=await r.json();if(!Array.isArray(p)||p.length>100||p.some(x=>!x||typeof x.id!=='string'||!x.id||x.id.length>80||typeof x.name!=='string'||!x.name||x.name.length>100||typeof x.description!=='string'||x.description.length>1000||!Number.isSafeInteger(x.cents)||x.cents<1||x.cents>10000000)||new Set(p.map(x=>x.id)).size!==p.length)return json({error:'Invalid catalog'},400);db.query('UPDATE catalog SET data=? WHERE id=1').run(JSON.stringify(p.map(({id,name,description,cents})=>({id,name,description,cents}))));return json({ok:true})}
 }
 if(path==='/checkout'&&r.method==='POST'){
 if(Date.now()-windowStart>60000){windowStart=Date.now();count=0}if(++count>30)return json({error:'Too many requests'},429);
 if(!e.INKPAY_API_KEY)return json({error:'Checkout is not configured'},503);
 const {id,months=1,ticketConfirmed,promo=''}=await r.json();if(ticketConfirmed!==true)return json({error:'Confirm your Discord ticket first'},400);if(!Number.isInteger(months)||months<1||months>120)return json({error:'Choose 1 to 120 months'},400);const p=products().find(x=>x.id===id);if(!p)return json({error:'Product not found'},404);
 if(typeof promo!=='string'||(promo.trim()&&!['KARSON','ACHROMA'].includes(promo.trim().toUpperCase())))return json({error:'Invalid promo code'},400);
 if(p.period===0&&months!==1||p.period>0&&months%p.period!==0)return json({error:'Invalid billing duration'},400);
 const base=p.cents*(p.period===0?1:months/p.period);
 const discount=p.id==='vps'?(months>=24?30:months>=10?25:months>=5?20:0):0;
 const total=Math.round(Math.round(base*(100-discount)/100)*(promo.trim()?0.95:1));
 const res=await fetch('https://pay.inknetworks.site/v1/invoices',{method:'POST',headers:{Authorization:'Bearer '+e.INKPAY_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),body:JSON.stringify({amount_usd:total/100,description:p.name+(p.period===0?' — one-time':' — '+months+' month(s)'),theme:{preset:'midnight',mode:'dark',accent_color:'#0284c7',brand_name:'Snowy',badge:'VPS'}})});
 if(!res.ok)return json({error:'Payment provider unavailable'},502);
 const {invoice}=await res.json();const url=new URL(invoice.checkout_url);if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid URL');return json({url:url.href});
 }
 return json({error:'Not found'},404);
 }catch{return json({error:'Request failed'},400)}
 }});console.log('Snowy store listening on '+e.SERVER_PORT);
}
