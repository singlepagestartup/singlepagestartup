import "reflect-metadata";

import fs from "node:fs/promises";
import path from "node:path";
import {getDrizzle,getPostgresClient} from "@sps/shared-backend-database-config";
import {defaultAppAssembly,withConsistencyTransaction} from "@sps/shared-backend-api";
import {createServices} from "@sps/rbac/backend/app/api/src/lib/services";
import {signJwt} from "@sps/backend-utils";
const r=createServices(defaultAppAssembly),s=r.subject,c=s.modules.ecommerce,b=s.modules.billing;
const out=path.resolve("../../.nx/issue-448-local");
const filter=(column:string,value:string)=>({params:{filters:{and:[{column,method:"eq",value}]}}});
const [user]=await r.role.find(filter("slug","user"));if(!user)throw Error("User role missing");
const file=path.join(out,"browser-user.json");
if(!await Bun.file(file).exists()){
const fixture=await withConsistencyTransaction(getDrizzle({}),async()=>{
 const person=async(label:string)=>{
   const subject=await s.create({data:{variant:"default"}});
   const identity=await r.identity.create({data:{provider:"email",email:label+"-"+subject.id+"@example.invalid"}});
   await s.module.subjectsToIdentities.create({data:{identityId:identity.id,subjectId:subject.id}});
   await s.module.subjectsToRoles.create({data:{roleId:user.id,subjectId:subject.id}});
   return {id:subject.id,token:await signJwt({subjectId:subject.id,type:"access",lifetimeInSeconds:86400},process.env.RBAC_JWT_SECRET!)};
 };
 const buyer=await person("wallet"),payee=await person("recipient"),operator=await person("bank");
 const store=await c.store.create({data:{slug:"bank-448",title:{ru:"Тестовый банк",en:"Test Bank"}}});
 await s.module.subjectsToEcommerceModuleStores.create({data:{subjectId:operator.id,ecommerceModuleStoreId:store.id,variant:"owner"}});
 const currency=async(slug:string,symbol:string,title:string)=>(await b.currency.find(filter("slug",slug)))[0]??await b.currency.create({data:{slug,symbol,title,minorUnitDigits:2}});
 const usd=await currency("usd","$","US Dollar"),rub=await currency("rub","₽","Рубль");
 const source=await b.currency.configureRateSource({baseCurrencyId:usd.id,quoteCurrencyId:rub.id,provider:"simulated",enabled:false,intervalSeconds:86400});
 const product=await c.product.create({data:{kind:"service",type:"one_off",slug:"banking-service-448"}});
 async function offer(sku:string){return c.storesToProducts.create({data:{storeId:store.id,productId:product.id,sku,settings:{standalone:true}}});}
 const fx=await offer("fx448"),transfer=await offer("transfer448");
 const publish={actorId:operator.id,storeId:store.id,fees:[],quoteSeconds:1800};
 await c.storesToProducts.bank.publish({...publish,offerId:fx.id,pairId:source.pairId,bid:"90",ask:"92"});
 await c.storesToProducts.bank.publish({...publish,offerId:transfer.id,currencyId:usd.id});
 const wallet=async(p:typeof buyer,title:string,mode:"single"|"multi",currencyIds:string[])=>{
  const {id}=await s.walletAccounts.execute(p.id,p.token,{operation:"create",title,mode,currencyIds}) as {id:string};
  await s.walletAccounts.execute(p.id,p.token,{operation:"assign",storeId:store.id,walletId:id,role:"servicing"});
  return id;
 };
 const walletId=await wallet(buyer,"Основной счёт","multi",[usd.id,rub.id]);
 const savingsId=await wallet(buyer,"Накопительный счёт","single",[usd.id]);
 const recipientWalletId=await wallet(payee,"Счёт получателя","single",[usd.id]);
 const bankWallet=await wallet(operator,"Расчётный счёт банка","multi",[usd.id,rub.id]);
 for(const currencyId of [rub.id,usd.id])await s.walletAccounts.execute(operator.id,operator.token,{operation:"assign",walletId:bankWallet,storeId:store.id,currencyId,role:"bank-settlement"});
 await b.walletsToCurrencies.applyDelta(walletId,usd.id,"250");
 await b.walletsToCurrencies.applyDelta(bankWallet,rub.id,"100000");
 return {...buyer,recipient:payee,operator,walletId,savingsId,recipientWalletId,storeId:store.id,usdId:usd.id,rubId:rub.id,fxOfferId:fx.id,transferOfferId:transfer.id};
});
await fs.writeFile(file,JSON.stringify(fixture),{mode:0o600});
}
await getPostgresClient().end();
process.exit(0);
