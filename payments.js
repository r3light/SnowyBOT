export const MAX_MONTHS=120;
export function quotePayment(months){
 if(!Number.isInteger(months)||months<1||months>MAX_MONTHS)throw Error('Choose 1 to '+MAX_MONTHS+' months.');
 const discount=months>=24?30:months>=10?25:months>=5?20:0;
 const baseCents=months*500;
 const totalCents=Math.round(baseCents*(100-discount)/100);
 return {discount,total:totalCents/100,savings:(baseCents-totalCents)/100};
}
export async function postPayments(channel,months,{e,card,button}){
 const {total,discount,savings}=quotePayment(months);
 if(!e.INKPAY_API_KEY)throw Error('INKPAY_API_KEY is missing.');
 const duration=months===1?'one month':months+' months';
 try{
  const res=await fetch('https://pay.inknetworks.site/v1/invoices',{method:'POST',headers:{Authorization:'Bearer '+e.INKPAY_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),body:JSON.stringify({amount_usd:total,description:duration.toUpperCase(),theme:{preset:'midnight',mode:'dark',accent_color:'#0284c7',brand_name:'Snowy',badge:'VPS'}})});
  if(!res.ok)throw Error('Invoice API returned '+res.status);
  const {invoice}=await res.json();
  const url=new URL(invoice?.checkout_url);
  if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid checkout URL');
  await channel.send(card(duration+' of snowy vps — ,{buttons:[button('pay ,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total ;
}
+total.toFixed(2)+' usd'+(discount?'\n'+discount+'% off — save ,{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+savings.toFixed(2):''),{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+total.toFixed(2),null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+total.toFixed(2)+' usd'+(discount?'\n'+discount+'% off — save ,{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+savings.toFixed(2):''),{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+r.total.toFixed(2)+'.';
}
+total.toFixed(2)+' usd'+(discount?'\n'+discount+'% off — save ,{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+savings.toFixed(2):''),{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+total.toFixed(2),null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+total.toFixed(2)+' usd'+(discount?'\n'+discount+'% off — save ,{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
+savings.toFixed(2):''),{buttons:[button('pay $'+total,null,url.href)]}));
  return {months,total,failed:false};
 }catch(err){
  console.error('invoice generation failed:',err.name);
  return {months,total,failed:true};
 }
}
export function paymentResult(r){
 return r.failed?'could not post the checkout link. check the invoice dashboard before retrying.':'posted one checkout link for '+r.months+' month'+(r.months===1?'':'s')+', total $'+r.total+'.';
}
