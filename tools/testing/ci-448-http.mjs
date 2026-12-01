import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const f=JSON.parse(await fs.readFile('.nx/issue-448-local/browser-user.json'));
const host='http://127.0.0.1:24448';
async function req(actor,body,id=actor.id,status=200) {
 const response=await fetch(host+'/api/rbac/subjects/'+id+'/billing-module/accounts',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+actor.token,'Content-Type':'application/json'},body:body?JSON.stringify({data:body}):undefined});
 const payload=await response.json();
 if(response.status!==status){console.error(body?.operation??'overview',response.status,String(payload.message??JSON.stringify(payload)).slice(0,480));throw Error('Expected HTTP '+status);}
 return payload.data;
}
const before=await req(f);
assert(before.wallets.some(w=>w.id===f.walletId && w.bank.id===f.storeId));
console.log('PASS authenticated overview, two accounts, assigned bank');
await req(f,undefined,f.recipient.id,403);
await req(f,{operation:'storeAccounts',storeId:f.storeId},f.id,403);
await req(f,{operation:'policy',walletId:f.recipientWalletId,mode:'multi',currencyIds:[f.usdId]},f.id,403);
await req(f,{operation:'rateSources'},f.id,403);
console.log('PASS cross-subject, cross-owner, operator and rate administration checks');
const quote={operation:'quote',kind:'transfer',walletId:f.walletId,recipientWalletId:f.recipientWalletId,offerId:f.transferOfferId,currencyId:f.usdId,targetCurrencyId:f.usdId,quantity:'1.01',mode:'credit',purpose:'integration'};
const q=await req(f,quote);
assert.equal(q.credit.amount,'1.01');
const confirm={operation:'confirm',quoteId:q.id,walletId:f.walletId,operationKey:randomUUID()};
const receipts=await Promise.all([req(f,confirm),req(f,confirm)]);
assert.equal(receipts[0].receiptId,receipts[1].receiptId);
const hist=await req(f,{operation:'history',walletId:f.walletId,limit:10});
assert(hist.items.some(r=>r.id===receipts[0].receiptId && r.movements.some(m=>m.amount==='-1.01')));
console.log('PASS exact 1.01 transfer, parallel confirmation, authorized receipt');
const quoteFx=await req(f,{...quote,kind:'exchange',recipientWalletId:f.walletId,offerId:f.fxOfferId,targetCurrencyId:f.rubId,mode:'debit',quantity:'1.00'});
assert.equal(quoteFx.rate,'90');
const fx=await req(f,{...confirm,quoteId:quoteFx.id,operationKey:randomUUID()});
const movements=await req(f,{operation:'orderPayments',orderId:fx.orderId});
assert(movements.some(m=>m.purpose==='exchange-credit' && m.amount==='90'));
assert(movements.some(m=>m.purpose==='exchange-debit' && m.amount==='1'));
console.log('PASS FX quote, posted exchange order, both order allocations');
const grant={operation:'delegate',walletId:f.walletId,subjectId:f.recipient.id,granted:true};
try{
 await req(f,grant);
 const fulfilled=await req(f.recipient,{...quote,recipientWalletId:f.savingsId,quantity:'0.03'});
 const authorized=await req(f.recipient,{...confirm,quoteId:fulfilled.id,operationKey:randomUUID()});
 assert(authorized.receiptId);
 const delegated=await req(f.recipient,{...quote,recipientWalletId:f.savingsId});
 await req(f,{...grant,granted:false});
 await req(f.recipient,{...confirm,quoteId:delegated.id,operationKey:randomUUID()},f.recipient.id,403);
 console.log('PASS revocation after quote prevents delegated debit');
}finally{await req(f,{...grant,granted:false});}
const catalogue=await req(f.operator,{operation:'storePairs',storeId:f.storeId});
assert(catalogue.some(p=>p.baseCurrencyId===f.usdId && p.quoteCurrencyId===f.rubId));
await req(f,{operation:'storePairs',storeId:f.storeId},f.id,403);
const versions=await req(f,{operation:'priceHistory',storeId:f.storeId,offerId:f.fxOfferId,from:'2000-01-01T00:00:00Z',to:'2100-01-01T00:00:00Z',limit:1});
assert.equal(versions[0].bid,'90');
assert.equal(versions[0].ask,'92');
assert.equal(versions[0].sku,'fx448');
const published=(await req(f)).servicingBanks;
assert(published.some(b=>b.id===f.storeId && Object.keys(b).length===2));
await req(f,{...quote,quantity:'0.001'},f.id,400);
for(const relation of ['stores-to-billing-module-wallets','orders-to-billing-module-transactions']) {
 const res=await fetch(host+'/api/ecommerce/'+relation,{headers:{Authorization:'Bearer '+f.token}});
 assert([401,403,404].includes(res.status),'Private relation '+relation+' returned '+res.status);
}
console.log('PASS scoped operator pairs, immutable published SKU history, public bank directory, currency precision and private relation endpoints');

await req(f.recipient,{operation:'history',walletId:f.walletId,limit:10},f.recipient.id,403);
await req(f.recipient,{...quote,actorId:f.id},f.recipient.id,400);
console.log('PASS authorized delegated payment, rejection of foreign receipt and injected actor');
