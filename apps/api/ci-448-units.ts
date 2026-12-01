import "reflect-metadata";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { defaultAppAssembly, withConsistencyTransaction } from "@sps/shared-backend-api";
import { getDrizzle,getPostgresClient } from "@sps/shared-backend-database-config";
import { createServices } from "@sps/rbac/backend/app/api/src/lib/services";
import { walletCommand } from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/wallet-accounts";
import type { IWalletCommand } from "@sps/rbac/models/subject/sdk/model";
const f=JSON.parse(await readFile("../../.nx/issue-448-local/browser-user.json","utf8"));
const s=createServices(defaultAppAssembly).subject;
const {ecommerce:e,billing:b}=s.modules;
const cmd=(actor:any,data:IWalletCommand)=>walletCommand({id:actor.id,host:process.env.API_SERVICE_URL,data,options:{headers:{Authorization:"Bearer "+actor.token}}}) as Promise<any>;
const account=async(actor:any,currencyId:string)=>{
 const w=await cmd(actor,{operation:"create",title:"Precision SDK",mode:"single",currencyIds:[currencyId]});
 await cmd(actor,{operation:"assign",walletId:w.id,storeId:f.storeId,role:"servicing"});return w.id;
};
const product=await e.product.create({data:{slug:"sdk-units-"+randomUUID(),kind:"service",type:"one_off"}});
try {
 for(const digits of [0,2,8,18]){
  const c=await b.currency.create({data:{title:"Precision "+digits,slug:"t448p"+digits,symbol:"P"+digits,minorUnitDigits:digits}});
  const offer=await e.storesToProducts.create({data:{storeId:f.storeId,productId:product.id,sku:"precision-"+digits,settings:{standalone:true}}});
  const terms={operation:"publish" as const,storeId:f.storeId,offerId:offer.id,currencyId:c.id,quoteSeconds:600};
  await cmd(f.operator,{...terms,fees:[]});
  const from=await account(f,c.id),to=await account(f.recipient,c.id);
  const unit=digits===0?"1":"0."+"0".repeat(digits-1)+"1";
  await withConsistencyTransaction(getDrizzle({}),()=>b.walletsToCurrencies.applyDelta(from,c.id,unit));
  const command={operation:"quote" as const,kind:"transfer" as const,mode:"credit" as const,walletId:from,recipientWalletId:to,offerId:offer.id,currencyId:c.id,targetCurrencyId:c.id,purpose:"SDK minimum denomination"};
  const post=async(quantity:string,expectedDebit:string)=>{
   const q=await cmd(f,{...command,quantity});
   assert.deepEqual([q.credit.amount,q.debit.amount],[quantity,expectedDebit]);
   const confirm={operation:"confirm" as const,walletId:from,quoteId:q.id,operationKey:randomUUID()};
   const receipt=await cmd(f,confirm);
   assert.equal((await cmd(f,confirm)).receiptId,receipt.receiptId);
   const h=await cmd(f,{operation:"history",walletId:from,limit:10});
   const row=h.items.find((r:any)=>r.id===receipt.receiptId);
   assert(row.totals.some((t:any)=>t.walletId===from && t.debited===expectedDebit));
  };
  await post(unit,unit);
  if(digits===18){
   const fee=await account(f.operator,c.id);
   await cmd(f.operator,{operation:"assign",role:"commission",storeId:f.storeId,walletId:fee,currencyId:c.id});
   await cmd(f.operator,{...terms,fees:[{kind:"fixed",value:unit,basis:"source",payer:"sender",refundable:true}]});
   await withConsistencyTransaction(getDrizzle({}),()=>b.walletsToCurrencies.applyDelta(from,c.id,"123456789.000000000000000002"));
   await post("123456789.000000000000000001","123456789.000000000000000002");
  }
  console.log("PASS signed SDK and PostgreSQL precision",digits,unit);
 }
} finally { await getPostgresClient().end(); }
process.exit(0);
