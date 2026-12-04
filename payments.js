export async function postPayments(channel,months,{e,card,button}){
 if(!Number.isInteger(months)||months<1||months>12)throw Error('Choose 1 to 12 months.');
 if(!e.INKPAY_API_KEY)throw Error('INKPAY_API_KEY is missing.');
 const total=months*5;
 const duration=months===1?'one month':months+' months';
 try{
  const res=await fetch('https://pay.inknetworks.site/v1/invoices',{method:'POST',headers:{Authorization:'Bearer '+e.INKPAY_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),body:JSON.stringify({amount_usd:total,description:duration.toUpperCase(),theme:{preset:'midnight',mode:'dark',accent_color:'#0284c7',brand_name:'Snowy',badge:'VPS'}})});
  if(!res.ok)throw Error('Invoice API returned '+res.status);
  const {invoice}=await res.json();
  const url=new URL(invoice?.checkout_url);
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid checkout URL');
  await channel.send(card(duration+' of snowy vps — $'+total+' usd',{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
