export async function postPayments(channel,months,{e,card,button}){
 if(!Number.isInteger(months)||months<1||months>12)throw Error('Choose 1 to 12 months.');
 if(!e.INKPAY_API_KEY)throw Error('INKPAY_API_KEY is missing.');
 let posted=0;
 for(let n=1;n<=months;n++){
  try{
   const res=await fetch('https://pay.inknetworks.site/v1/invoices',{method:'POST',headers:{Authorization:'Bearer '+e.INKPAY_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),body:JSON.stringify({amount_usd:5,description:'ONE MONTH',theme:{preset:'midnight',mode:'dark',accent_color:'#0284c7',brand_name:'Snowy',badge:'VPS'}})});
   if(!res.ok)throw Error('Invoice API returned '+res.status);
   const {invoice}=await res.json();
   const url=new URL(invoice?.checkout_url);
   if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid checkout URL');
   await channel.send(card('one month of snowy vps — $5 usd'+(months>1?' ('+n+' of '+months+')':''),{buttons:[button('pay $5',null,url.href)]}));
   posted++;
  }catch(err){
   console.error('invoice generation failed:',err.name);
   return {posted,requested:months,failed:true};
  }
 }
 return {posted,requested:months,failed:false};
}
export function paymentResult(r){
 return r.failed?'posted '+r.posted+' of '+r.requested+' checkout links. stopped after an error; check the invoice dashboard before retrying.':'posted '+r.posted+' separate checkout link'+(r.posted===1?'':'s')+'.';
}
