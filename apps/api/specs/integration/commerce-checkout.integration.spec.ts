/**
 * BDD Suite: physical checkout and payment recovery.
 * Given an offer with stock and prices in two currencies
 * When a buyer retries cart creation, checkout or payment after an interruption
 * Then each order has one invoice and reduces stock only once.
 * Product, offer and tariff grants also govern whether checkout is available.
 * Nested fixture transactions use real savepoints and always roll back. The
 * observer queue is captured. The fixture defers dummy settlement until the HTTP webhook.
 * The owning HTTP modules are mounted in isolation. Background workers and listeners stay stopped.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

it.each([
  ["checks exact Product and offer permission changes", "permissions"],
  [
    "keeps the accepted cart prices and deducts stock once when the buyer retries checkout",
    "commerce",
  ],
] as const)(
  "%s",
  (_description, scope) => {
    const script = String.raw`
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import { spyOn } from "bun:test";
import { Service as StartupQuantity } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/startup/find-by-id/quantity";
import { Handler as StartupPaymentCheck } from "@sps/ecommerce/models/order/backend/app/api/src/lib/controller/startup/find-by-id/check";
import {Hono} from "hono";
import {sign} from "hono/jwt";
import {getDrizzle,getPostgresClient} from "@sps/shared-backend-database-config";
import {ExceptionFilter,ParseQueryMiddleware,withConsistencyDatabase} from "@sps/shared-backend-api";
import {IsAuthorizedMiddleware} from "@sps/middlewares";
import {consistencyContext} from "./libs/shared/backend/api/src/lib/repository/database/context";
import {DATABASE_OPTIONS,RBAC_JWT_SECRET,RBAC_SECRET_KEY,API_SERVICE_URL,NEXT_PUBLIC_HOST_SERVICE_URL,ALLOWED_BILLING_SERVICE_PROVIDERS} from "@sps/shared-utils";
import {internationalization} from "@sps/shared-configuration";
import {api as subjectApi} from "@sps/rbac/models/subject/sdk/server";
import {api as offerApi} from "@sps/ecommerce/relations/stores-to-products/sdk/server";

assert(["localhost","127.0.0.1","::1"].includes(String(DATABASE_OPTIONS.host)),"Only local PostgreSQL fixtures are allowed");
assert.equal(ALLOWED_BILLING_SERVICE_PROVIDERS,"dummy");
assert.equal(API_SERVICE_URL,"http://commerce-integration.test");
assert(RBAC_JWT_SECRET);
const modules={
 rbac:(await import("@sps/rbac/backend/app/api")).app,
 ecommerce:(await import("@sps/ecommerce/backend/app/api")).app,
 billing:(await import("@sps/billing/backend/app/api")).app,
};
modules.rbac.configureRecordAccess();
const services={};
for(const [module,owner] of Object.entries(modules))for(const entry of owner.apps.apps)services[module+entry.route]=entry.app.controller.service;
const service=resource=>{assert(services[resource],"Missing effective owner: "+resource);return services[resource];};
const subjectService = service("rbac/subjects");
const paymentIntents = subjectService.modules.ecommerce.order.paymentIntent;
const storefront = new Set([
 "billing/currencies","ecommerce/products","ecommerce/stores","ecommerce/stores-to-products",
 "ecommerce/attribute-keys","ecommerce/attributes","ecommerce/attribute-keys-to-attributes",
 "ecommerce/attributes-to-billing-module-currencies","ecommerce/products-to-attributes",
 "ecommerce/stores-to-attributes","ecommerce/stores-to-products-to-attributes",
]);
const create=async(resource,data)=>{
 const row=await service(resource).create({data});
 assert(row?.id,resource+" did not persist an ID");
 if(storefront.has(resource))await subjectService.protectedContent.issueRecordPermissions(["/api/"+resource+"/"+row.id]);
 return row;
};
const find=(resource,and)=>service(resource).find({params:{filters:{and}}});
const eq=(column,value)=>({column,method:"eq",value});
const byId=(resource,id)=>service(resource).findById({id});
const patchAttribute=(id,data,operator=true)=>{
 const form=new FormData();
 form.set("data",JSON.stringify(data));
 return app.request("/api/ecommerce/attributes/"+id,{
  method:"PATCH",body:form,
  headers:operator?{"X-RBAC-SECRET-KEY":RBAC_SECRET_KEY}:{},
 });
};
const suffix=randomUUID(),prefix="issue376-commerce-"+suffix;
const persisted=[];
const remember=(resource,row)=>{persisted.push([resource,row.id]);return row;};
const observer=[],providers=[];
let failObserver = false;
let failedObserverRequests = 0;
const db=getDrizzle({}),pg=getPostgresClient(),transaction=db.transaction;
const rollback=Error("ROLLBACK_COMMERCE_FIXTURE");
let report;
const app=new Hono(),exception=new ExceptionFilter();
app.onError(exception.catch.bind(exception));
app.use(new ParseQueryMiddleware().init());
const authorize=new IsAuthorizedMiddleware({
 dispatchAuthorizationRequest: modules.rbac.dispatchAuthorizationRequest,
}).init();
app.on("PATCH","/api/ecommerce/attributes/:uuid",authorize);
if(process.env.SPS_COMMERCE_TEST_SCOPE === "permissions"){
 app.on("POST","/api/ecommerce/stores-to-products/:uuid/quote",authorize);
 app.on("GET","/api/ecommerce/stores-to-products-to-attributes/:uuid",authorize);
 app.on("GET","/api/ecommerce/stores-to-products-to-stores-to-products/:uuid",authorize);
}
for(const [module,owner] of Object.entries(modules))app.route("/api/"+module,owner.hono);
for (const action of ["check", "providers/dummy"]) {
 const path = "/api/rbac/subjects/ecommerce-module/orders/payment-intents/" + randomUUID() + "/" + action;
 const res = await app.request(path, {method: "POST"});
 assert([401,403].includes(res.status), "Payment operator route must check credentials before reading an intent");
}
assert.equal((await app.request("/api/billing/payment-intents/dummy/webhook", {method:"POST"})).status, 404);
// Only the transport is adapted. Every business read/write still reaches the
// exported production controller/service/repository with its original payload.
globalThis.fetch=async(input,init)=>{
 const request=new Request(input,init),url=new URL(request.url);
 assert.equal(url.origin,API_SERVICE_URL,"Unexpected outbound network destination: "+url.origin);
 if(url.pathname==="/api/broadcast/channels/push-message"){
  if (failObserver) {
   failedObserverRequests++;
   throw Error("checkout-observer-failed");
  }
  const form=await request.formData();observer.push(JSON.parse(String(form.get("data"))));
  return Response.json({data:{id:randomUUID(),slug:"captured-observer-transport"}});
 }
 assert(/^\/api\/(?:rbac|ecommerce|billing)\//.test(url.pathname),"Unexpected notification/provider route: "+url.pathname);
 if(/^\/api\/rbac\/subjects\/ecommerce-module\/orders\/payment-intents\/[^/]+\/providers\/dummy$/.test(url.pathname)){
  const form=await request.clone().formData();providers.push(JSON.parse(String(form.get("data"))));
 }
 return app.fetch(request);
};
try{
 await transaction.call(db,async tx=>withConsistencyDatabase(tx,async()=>{
  // Keep additional owner transactions inside the fixture, including checkout.
  db.transaction=function(operation,config){
   const ambient=consistencyContext.getStore()?.database;
   if(ambient&&ambient!==db)return ambient.transaction(operation,config);
   return transaction.call(db,operation,config);
  };
  const subject=remember("rbac/subjects",await create("rbac/subjects",{slug:prefix+"-guest"}));
  const foreign=remember("rbac/subjects",await create("rbac/subjects",{slug:prefix+"-foreign"}));
  const store=remember("ecommerce/stores",await create("ecommerce/stores",{slug:prefix+"-store",title:{en:"Integration store"}}));
  const product=remember("ecommerce/products",await create("ecommerce/products",{slug:prefix+"-product",type:"one_off",title:{en:"Current integration product"}}));
  const offer=remember("ecommerce/stores-to-products",await create("ecommerce/stores-to-products",{productId:product.id,storeId:store.id,sku:prefix+"-offer"}));
  const stockKeys = await find("ecommerce/attribute-keys", [eq("slug", "stock_quantity")]);
  let stockKey = stockKeys[0];
  if (!stockKey) {
   const createdKey = await create("ecommerce/attribute-keys", {
    slug: "stock_quantity", type: "default", field: "number",
   });
   stockKey = remember("ecommerce/attribute-keys", createdKey);
  }
  const stockAttribute = await create("ecommerce/attributes", {
   slug: prefix + "-stock", number: "20",
  });
  const stock = remember("ecommerce/attributes", stockAttribute);
  await create("ecommerce/attribute-keys-to-attributes", {
   attributeKeyId: stockKey.id, attributeId: stock.id,
  });
  await create("ecommerce/stores-to-products-to-attributes", {
   storesToProductsId: offer.id, attributeId: stock.id,
  });
  const formulaProductLinks=[];
  for(const [slug,field,data] of [["price_formula","formula",{formula:"unit_price * quantity"}],["formula_version","string",{string:{en:"1"}}]]){
   const key=(await find("ecommerce/attribute-keys",[eq("slug",slug)]))[0]||remember("ecommerce/attribute-keys",await create("ecommerce/attribute-keys",{slug,type:"default",field}));
   const value=remember("ecommerce/attributes",await create("ecommerce/attributes",{slug:prefix+"-"+slug,...data}));
   await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:key.id,attributeId:value.id});
   const link = await create("ecommerce/products-to-attributes",{productId:product.id,attributeId:value.id});
   formulaProductLinks.push(link);
  }
  const currencies=[];
  for(const name of ["a","b"])currencies.push(remember("billing/currencies",await create("billing/currencies",{slug:prefix+"-"+name,title:"Integration "+name,symbol:name.toUpperCase()})));
  const priceKeys=await find("ecommerce/attribute-keys",[eq("type","price"),eq("field","number")]);
  const priceKey=priceKeys[0]||remember("ecommerce/attribute-keys",await create("ecommerce/attribute-keys",{slug:prefix+"-price",type:"price",field:"number"}));
  const stringPriceKey=remember("ecommerce/attribute-keys",await create("ecommerce/attribute-keys",{slug:prefix+"-string-price",type:"price",field:"string"}));
  const prices=[],priceProductLinks=[];
  for(let index=0;index<currencies.length;index++){
   const priceValue=index?{string:{ru:"175"}}:{number:"100"};
   const attribute=remember("ecommerce/attributes",await create("ecommerce/attributes",{slug:prefix+"-price-"+index,...priceValue}));prices.push(attribute);
   await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:index?stringPriceKey.id:priceKey.id,attributeId:attribute.id});
   priceProductLinks.push(await create("ecommerce/products-to-attributes",{productId:product.id,attributeId:attribute.id,orderIndex:index}));
   await create("ecommerce/attributes-to-billing-module-currencies",{attributeId:attribute.id,billingModuleCurrencyId:currencies[index].id});
  }
  const workProduct=remember("ecommerce/products",await create("ecommerce/products",{
   slug:prefix+"-work",type:"one_off",kind:"service",
  }));
  const workCurrency=(await find("billing/currencies",[eq("slug","usd")]))[0]||
   remember("billing/currencies",await create("billing/currencies",{slug:"usd",title:"US dollar",symbol:"$"}));
  const workOffer=remember("ecommerce/stores-to-products",await create("ecommerce/stores-to-products",{
   productId:workProduct.id,storeId:store.id,sku:prefix+"-work-offer",
   settings:{standalone:true,workPaymentMode:"metered"},
  }));
  const workPrice=remember("ecommerce/attributes",await create("ecommerce/attributes",{
   slug:prefix+"-work-price",number:"0",
  }));
  await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:priceKey.id,attributeId:workPrice.id});
  await create("ecommerce/stores-to-products-to-attributes",{storesToProductsId:workOffer.id,attributeId:workPrice.id});
  await create("ecommerce/attributes-to-billing-module-currencies",{attributeId:workPrice.id,billingModuleCurrencyId:workCurrency.id});
  const reserveSlug="work_request_reserve_usd";
  const reserveKey=(await find("ecommerce/attribute-keys",[eq("slug",reserveSlug)]))[0]||
    remember("ecommerce/attribute-keys",await create("ecommerce/attribute-keys",{slug:reserveSlug,type:"default",field:"number"}));
  const reserve=remember("ecommerce/attributes",await create("ecommerce/attributes",{slug:prefix+"-reserve",number:"2"}));
  await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:reserveKey.id,attributeId:reserve.id});
  await create("ecommerce/stores-to-attributes",{storeId:store.id,attributeId:reserve.id});
  const currentFormula="provider_usd";
  let workFormula;
  for (const [slug,data] of [["price_formula",{formula:currentFormula}],["formula_version",{string:{en:"1"}}]]) {
   const [key]=await find("ecommerce/attribute-keys",[eq("slug",slug)]);
   const value=remember("ecommerce/attributes",await create("ecommerce/attributes",{
    slug:prefix+"-work-"+slug,...data,
   }));
   await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:key.id,attributeId:value.id});
   await create("ecommerce/stores-to-products-to-attributes",{storesToProductsId:workOffer.id,attributeId:value.id});
   if (slug === "price_formula") {
    workFormula=value;
   }
  }
  const workTariff=async()=>service("ecommerce/stores-to-products").workTariff(workOffer.id);
  assert.equal((await workTariff()).formula,currentFormula);
  const unauthorized=await patchAttribute(workFormula.id,{adminTitle:"Unauthorized update"},false);
  assert([401,403].includes(unauthorized.status),await unauthorized.text());
  for (const formula of ["provider_usd + 1",null]) {
   const response=await patchAttribute(workFormula.id,{formula,string:{en:"",ru:""}});
   assert.equal(response.status,400,await response.text());
   assert.equal((await workTariff()).formula,currentFormula);
  }
  const metadata=await patchAttribute(workFormula.id,{adminTitle:"Metered work formula"});
  assert.equal(metadata.status,200);
  assert.equal((await metadata.json()).data.adminTitle,"Metered work formula");
  const acceptedFormula=currentFormula+" * 2";
  const accepted=await patchAttribute(workFormula.id,{formula:acceptedFormula,string:{en:"",ru:""}});
  assert.equal(accepted.status,200);
  assert.equal((await workTariff()).formula,acceptedFormula);
  // A fixed formula is valid only after the offer leaves metered mode.
  await service("ecommerce/stores-to-products").update({id:workOffer.id,data:{settings:{standalone:true}}});
  const fixed=await patchAttribute(workFormula.id,{formula:"unit_price * quantity"});
  assert.equal(fixed.status,200,await fixed.text());
  assert.equal(await workTariff(),undefined);
  const [ordinaryFormula]=await find("ecommerce/attributes",[eq("slug",prefix+"-price_formula")]);
  const ordinary=await patchAttribute(ordinaryFormula.id,{formula:"unit_price * quantity",string:{en:"",ru:""}});
  assert.equal(ordinary.status,200);
  assert.equal((await ordinary.json()).data.formula,"unit_price * quantity");
  for (const link of formulaProductLinks) {
   await service("ecommerce/products-to-attributes").delete({id:link.id});
  }
  const specificationKey=remember("ecommerce/attribute-keys",await create("ecommerce/attribute-keys",{slug:prefix+"-specification",type:"default",field:"string",title:{en:"Specification"}}));
  const specification=remember("ecommerce/attributes",await create("ecommerce/attributes",{slug:prefix+"-specification",string:{[internationalization.defaultLanguage.code]:"Current saved specification"}}));
  await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:specificationKey.id,attributeId:specification.id});
  const specificationLink=await create("ecommerce/products-to-attributes",{productId:product.id,attributeId:specification.id,orderIndex:2});
  const token=await sign({subject:{id:subject.id},exp:Math.floor(Date.now()/1000)+3600},RBAC_JWT_SECRET);
  const foreignToken=await sign({subject:{id:foreign.id},exp:Math.floor(Date.now()/1000)+3600},RBAC_JWT_SECRET);
  const options={headers:{Authorization:"Bearer "+token,"Cache-Control":"no-store"}};
  const ownerProps={id:subject.id,options};
  const foreignProps={id:foreign.id,options:{headers:{Authorization:"Bearer "+foreignToken,"Cache-Control":"no-store"}}};
  const carts=(props=ownerProps)=>subjectApi.ecommerceModuleOrderList({...props,params:{includeCartDetails:true}});
  const createCart=(props=ownerProps)=>subjectApi.ecommerceModuleOrderCreate({...props,data:{productId:product.id,offerId:offer.id,storeId:store.id,quantity:2,billingModule:{currency:{id:currencies[0].id}}}});
  if(process.env.SPS_COMMERCE_TEST_SCOPE === "permissions"){
   await create("rbac/permissions",{type:"HTTP",method:"POST",path:"/api/ecommerce/stores-to-products/"+offer.id+"/quote"});
  }
  const storefrontQuote=await offerApi.quote({data:{offerId:offer.id,quantity:2,currencyId:currencies[1].id},options});
  assert.equal(storefrontQuote.amount,"350.00");
  assert.deepEqual(storefrontQuote.issues,[]);
  assert.deepEqual(storefrontQuote.currencyIds,[...currencies.map(({id})=>id)].sort());
  if(process.env.SPS_COMMERCE_TEST_SCOPE === "permissions") {
  // Visible retail records also require permission on their pricing links.
  // Granting or revoking these links controls both GET and the calculated tariff.
  const [existingRub]=await find("billing/currencies",[eq("slug","rub")]);
  const rub=existingRub||
   remember("billing/currencies",await create("billing/currencies",{slug:"rub",title:"Russian ruble",symbol:"₽"}));
  if(!existingRub)await subjectService.protectedContent.issueRecordPermissions(["/api/billing/currencies/"+rub.id]);
  const [formulaKey]=await find("ecommerce/attribute-keys",[eq("slug","price_formula")]);
  assert.equal(formulaKey.field,"formula");
  const quoteStore=remember("ecommerce/stores",await create("ecommerce/stores",{slug:prefix+"-private-tariff-store"}));
  const tariffOffer=async({slug,kind,settings,price,quantity,expected})=>{
   const product=remember("ecommerce/products",await create("ecommerce/products",{slug:prefix+"-"+slug,kind,type:"one_off",...(kind==="service"&&{singleUnitPerOrder:true})}));
   const offer=remember("ecommerce/stores-to-products",await create("ecommerce/stores-to-products",{productId:product.id,storeId:quoteStore.id,sku:product.slug,settings}));
   const productPath="/api/ecommerce/products/"+product.id;
   const offerPath="/api/ecommerce/stores-to-products/"+offer.id;
   await subjectService.protectedContent.issueRecordPermissions([productPath,offerPath]);
   await create("rbac/permissions",{type:"HTTP",method:"POST",path:offerPath+"/quote"});
   const linkPaths=[];
   for(const [key,value] of [[formulaKey,{formula:"unit_price * quantity"}],[priceKey,{number:price}]]){
    const attribute=remember("ecommerce/attributes",await create("ecommerce/attributes",value));
    await create("ecommerce/attribute-keys-to-attributes",{attributeKeyId:key.id,attributeId:attribute.id});
    if(key.id===priceKey.id)await create("ecommerce/attributes-to-billing-module-currencies",{attributeId:attribute.id,billingModuleCurrencyId:rub.id});
    const link=remember("ecommerce/stores-to-products-to-attributes",await create("ecommerce/stores-to-products-to-attributes",{storesToProductsId:offer.id,attributeId:attribute.id}));
    linkPaths.push("/api/ecommerce/stores-to-products-to-attributes/"+link.id);
   }
   const data={offerId:offer.id,quantity,currencyId:rub.id};
   const internal=await service("ecommerce/stores-to-products").quote(data);
   assert.equal(internal.amount,expected,"The stored native tariff must be valid");
   const expectTariff=async(available)=>{
    for(const path of linkPaths)assert.equal((await app.request(path,options)).status,available?200:403,slug+" tariff link access");
    const discovery=await offerApi.quote({data:{...data,currencyId:""},options});
    assert.deepEqual(discovery.currencyIds,available?[rub.id]:[],slug+" available currencies follow its tariff grants");
    const priced=await offerApi.quote({data,options});
    assert.equal(priced.amount,available?expected:null,slug+" price follows its tariff grants");
    if(available)assert.deepEqual(priced.issues,[]);
    else assert(priced.issues.length>0,slug+" must report an unavailable tariff");
   };
   await subjectService.protectedContent.removeRecordPermissions(linkPaths);
   await expectTariff(false);
   await subjectService.protectedContent.issueRecordPermissions(linkPaths);
   await expectTariff(true);
   await subjectService.protectedContent.removeRecordPermissions(linkPaths);
   await expectTariff(false);
   await subjectService.protectedContent.issueRecordPermissions(linkPaths);
   await expectTariff(true);
   return {offer,product,offerPath,data};
  };
  const deposit=await tariffOffer({slug:"deposit",kind:"digital",settings:{walletDeposit:true},price:"0.01",quantity:10000,expected:"100.00"});
  const fixed=await tariffOffer({slug:"fixed-result",kind:"service",settings:{standalone:true,workPaymentMode:"fixed-result"},price:"500",quantity:1,expected:"500.00"});

  // A linked service option still needs its own visible offer and product.
  const optionLink=remember("ecommerce/stores-to-products-to-stores-to-products",await create("ecommerce/stores-to-products-to-stores-to-products",{sourceStoresToProductsId:deposit.offer.id,targetStoresToProductsId:fixed.offer.id,variant:"add-on"}));
  const optionPath="/api/ecommerce/stores-to-products-to-stores-to-products/"+optionLink.id;
  await subjectService.protectedContent.issueRecordPermissions([optionPath]);
  assert.equal((await app.request(optionPath,options)).status,200);
  const internalOptions=await service("ecommerce/stores-to-products").quote(deposit.data);
  assert(internalOptions.serviceOptions.some(option=>option.offerId===fixed.offer.id),"The saved option must be eligible for the selected currency");
  const withOption=await offerApi.quote({data:deposit.data,options});
  assert(withOption.serviceOptions.some(option=>option.offerId===fixed.offer.id),"A visible linked option should be available");
  await subjectService.protectedContent.removeRecordPermissions([fixed.offerPath]);
  const withoutOption=await offerApi.quote({data:deposit.data,options});
  assert.equal(withoutOption.amount,"100.00");
  assert(!withoutOption.serviceOptions.some(option=>option.offerId===fixed.offer.id),"A closed option must not appear in the quote");
  await assert.rejects(offerApi.quote({data:fixed.data,options}));

  const productPath="/api/ecommerce/products/"+product.id;
  const offerPath="/api/ecommerce/stores-to-products/"+offer.id;
  const readExtended=async(requestOptions)=>app.request(productPath+"/extended",requestOptions);
  assert.equal((await readExtended(options)).status,200);
  await subjectService.protectedContent.removeRecordPermissions([productPath]);
  assert.equal((await readExtended(options)).status,404);
  await assert.rejects(offerApi.quote({data:{offerId:offer.id, quantity:1, currencyId:currencies[0].id},options}));
  await assert.rejects(createCart());
  const accessRole=remember("rbac/roles",await create("rbac/roles",{title:prefix+"-checkout-role",slug:prefix+"-checkout-role"}));
  remember("rbac/subjects-to-roles",await create("rbac/subjects-to-roles",{subjectId:subject.id,roleId:accessRole.id}));
  await subjectService.protectedContent.issueRecordPermissions([productPath,offerPath],[accessRole.id]);
  assert.equal((await readExtended(options)).status,200);
  assert.equal((await readExtended(foreignProps.options)).status,404);
  assert.equal((await offerApi.quote({data:{offerId:offer.id,quantity:1,currencyId:currencies[0].id},options})).amount,"100.00");
  await assert.rejects(createCart(foreignProps));
  await subjectService.protectedContent.removeRecordPermissions([offerPath]);
  await assert.rejects(offerApi.quote({data:{offerId:offer.id,quantity:1,currencyId:currencies[0].id},options}));
  await assert.rejects(createCart());
  await subjectService.protectedContent.removeRecordPermissions([productPath]);
  await subjectService.protectedContent.issueRecordPermissions([productPath,offerPath]);
  const restored=await offerApi.quote({data:{offerId:offer.id,quantity:1,currencyId:currencies[0].id},options});
  report={restoredAmount:restored.amount};
  throw rollback;
  }
  await createCart();
  await assert.rejects(createCart(),/Product is already in the cart/);
  let cartList=await carts();assert.equal(cartList.length,1);
  const removedCart=remember("ecommerce/orders",cartList[0]);
  const projectQuantity = spyOn(StartupQuantity.prototype, "execute").mockResolvedValue(37);
  try {
    const quantityResponse = await app.request("/api/ecommerce/orders/" + removedCart.id + "/quantity");
    assert.equal(quantityResponse.status, 200);
    assert.equal((await quantityResponse.json()).data, 37);
    const subjectQuantity = await app.request("/api/rbac/subjects/" + subject.id + "/ecommerce-module/orders/" + removedCart.id + "/quantity",{headers:options.headers});
    assert.equal(subjectQuantity.status, 200);
    assert.equal((await subjectQuantity.json()).data, 37);
  } finally {
    projectQuantity.mockRestore();
  }

  const projectCheck = spyOn(StartupPaymentCheck.prototype, "execute").mockResolvedValue(Response.json({ data: "project-check" }));
  try {
    const response = await app.request("/api/ecommerce/orders/" + removedCart.id + "/check", { method: "POST" });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data, "project-check");
  } finally {
    projectCheck.mockRestore();
  }
  const removedLine=cartList[0].cartDetails.lines[0];
  assert.equal(cartList[0].type,"cart");assert.equal(cartList[0].status,"new");
  assert.deepEqual(cartList[0].cartDetails.availableCurrencyIds,storefrontQuote.currencyIds);
  assert.equal(cartList[0].cartDetails.unpriced?.length??0,0);
  assert.deepEqual(cartList[0].cartDetails.storeIds,[store.id]);
  assert.equal(removedLine.offerId,offer.id);assert(removedLine.quoteVersion);assert(removedLine.quoteExpiresAt);assert.equal(removedLine.orderId,removedCart.id);assert.equal(removedLine.productId,product.id);assert.equal(removedLine.quantity,2);assert.equal(removedLine.product.id,product.id);
  const cartOwnerLink=(await find("rbac/subjects-to-ecommerce-module-orders",[eq("ecommerceModuleOrderId",removedCart.id)]))[0];assert.equal(cartOwnerLink.subjectId,subject.id);
  const cartCurrencyLink=(await find("ecommerce/orders-to-billing-module-currencies",[eq("orderId",removedCart.id)]))[0];assert.equal(cartCurrencyLink.billingModuleCurrencyId,currencies[0].id);
  await subjectApi.ecommerceModuleOrderUpdate({...ownerProps,orderId:removedCart.id,data:{ordersToProducts:[{id:removedLine.id,quantity:4}]}});
  cartList=await carts();assert.equal(cartList[0].id,removedCart.id);assert.equal(cartList[0].cartDetails.lines[0].id,removedLine.id);assert.equal(cartList[0].cartDetails.lines[0].quantity,4);
  assert.equal((await byId("ecommerce/orders-to-products",removedLine.id)).productId,product.id);
  assert.equal((await byId("ecommerce/orders-to-billing-module-currencies",cartCurrencyLink.id)).billingModuleCurrencyId,currencies[0].id);
  const mutateOrder=async(props,method,data)=>{
   const form=new FormData();if(data)form.set("data",JSON.stringify(data));
   return app.request(API_SERVICE_URL+"/api/rbac/subjects/"+props.id+"/ecommerce-module/orders/"+removedCart.id,{method,headers:props.options.headers,...(data?{body:form}:{})});
  };
  assert.equal((await mutateOrder(foreignProps,"PATCH",{ordersToProducts:[{id:removedLine.id,quantity:99}]})).status,403);
  assert.equal((await mutateOrder(foreignProps,"DELETE")).status,403);
  await createCart(foreignProps);
  const foreignCarts=await carts(foreignProps);
  assert.equal(foreignCarts.length,1);
  const foreignCart=remember("ecommerce/orders",foreignCarts[0]);
  const foreignLine=foreignCart.cartDetails.lines[0];
  assert.equal((await mutateOrder(ownerProps,"PATCH",{ordersToProducts:[{id:foreignLine.id,quantity:99}]})).status,403);
  assert.equal((await byId("ecommerce/orders-to-products",removedLine.id)).quantity,4);
  assert.equal((await byId("ecommerce/orders-to-products",foreignLine.id)).quantity,2);
  await subjectApi.ecommerceModuleOrderDelete({...ownerProps,orderId:removedCart.id});
  assert.equal((await carts()).length,0);
  // Archiving the cart retains its own lines and currency for restoration.
  assert(!(await byId("ecommerce/orders",removedCart.id)));
  const archived = await service("ecommerce/orders").findById({id:removedCart.id,params:{deleted:"only"}});
  assert(archived?.deletedAt);
  assert.equal((await byId("ecommerce/orders-to-products",removedLine.id)).orderId,removedCart.id);
  assert.equal((await byId("rbac/subjects-to-ecommerce-module-orders",cartOwnerLink.id)).ecommerceModuleOrderId,removedCart.id);
  assert.equal((await byId("ecommerce/orders-to-billing-module-currencies",cartCurrencyLink.id)).orderId,removedCart.id);
  await createCart();cartList=await carts();assert.equal(cartList.length,1);
  const checkoutCart=remember("ecommerce/orders",cartList[0]);assert.notEqual(checkoutCart.id,removedCart.id);
  const checkoutLine=cartList[0].cartDetails.lines[0];
  await subjectApi.ecommerceModuleOrderUpdate({...ownerProps,orderId:checkoutCart.id,data:{ordersToProducts:[{id:checkoutLine.id,quantity:4}]}});
  const checkoutCurrency=(await find("ecommerce/orders-to-billing-module-currencies",[eq("orderId",checkoutCart.id)]))[0];
  assert.notEqual(checkoutCurrency.id,cartCurrencyLink.id);
  assert.notEqual(checkoutLine.id,removedLine.id);
  assert.equal(checkoutLine.quantity,2);
  await service("ecommerce/attributes").update({id:prices[0].id,data:{number:"125"}});
  await service("ecommerce/attributes").update({id:prices[1].id,data:{string:{ru:"225"}}});
  const email=prefix+"@example.test";
  const identity=remember("rbac/identities",await create("rbac/identities",{provider:"email",email}));
  await create("rbac/subjects-to-identities",{subjectId:subject.id,identityId:identity.id});
  const checkoutAttributes=await service("ecommerce/orders").findByIdCheckoutAttributesByCurrency({id:checkoutCart.id,billingModuleCurrencyId:currencies[0].id});assert.equal(checkoutAttributes.type,"one_off");assert.equal(checkoutAttributes.interval,undefined);assert.equal(Number(checkoutAttributes.amount),500);
  const observersBeforeReprice=observer.length;
  await assert.rejects(subjectApi.ecommerceModuleOrderCheckout({...ownerProps,data:{email,provider:"dummy",ecommerceModule:{orders:[{id:checkoutCart.id}]}}}),/Checkout price changed/);
  assert.equal(observer.length,observersBeforeReprice,"A rejected price change must not register observers");
  assert.equal((await find("ecommerce/orders-to-billing-module-payment-intents",[eq("orderId",checkoutCart.id)])).length,0,"A changed price must not create a payment attempt");
  const refreshed=(await carts()).find(order=>order.id===checkoutCart.id);assert(refreshed);
  const refreshedLine=refreshed.cartDetails.lines.find(line=>line.id===checkoutLine.id);assert(refreshedLine);
  const selection={offerId:offer.id,quantity:4,currencyId:currencies[0].id,destination:refreshedLine.destination,services:[]};
  const preview=await subjectApi.ecommerceModuleOrderSelection({...ownerProps,orderId:checkoutCart.id,data:{action:"preview",lineId:checkoutLine.id,selections:[selection]}});
  assert.equal(preview.quotes[0].amount,"500.00");
  await subjectApi.ecommerceModuleOrderSelection({...ownerProps,orderId:checkoutCart.id,data:{action:"apply",lineId:checkoutLine.id,selections:[selection],expectedVersions:preview.quotes.map(quote=>quote.version),expectedSelectionUpdatedAt:new Date(refreshedLine.selectionUpdatedAt).toISOString()}});
  // Explicit selections are all-or-nothing. Reject stale or foreign lines before
  // creating any claim, attaching a comment or asking the provider for payment.
  const selectedOrder = { id: checkoutCart.id, lineIds: [checkoutLine.id] };
  const foreignSelection = { id: foreignCart.id, lineIds: [foreignLine.id] };
  const readCheckoutState = async id => ({
   order: await byId("ecommerce/orders", id),
   payments: await find("ecommerce/orders-to-billing-module-payment-intents", [eq("orderId", id)]),
  });
  const ownBefore = await readCheckoutState(checkoutCart.id);
  const foreignBefore = await readCheckoutState(foreignCart.id);
  const refusedCheckout = (orders, expected) => assert.rejects(
   subjectApi.ecommerceModuleOrderCheckout({
    ...ownerProps,
    data: { email, provider: "dummy", comment: "Not approved", ecommerceModule: { orders } },
   }), expected,
  );
  await refusedCheckout([{ id: foreignCart.id }], /No ecommerce module orders found/);
  await refusedCheckout([selectedOrder, foreignSelection], /selected cart order is unavailable/);
  await refusedCheckout([{ id: checkoutCart.id, lineIds: [removedLine.id] }], /selected cart items changed/);
  assert.deepEqual(await readCheckoutState(checkoutCart.id), ownBefore);
  assert.deepEqual(await readCheckoutState(foreignCart.id), foreignBefore);
  assert.equal(providers.length, 0);
  // Dummy normally settles inside create. Pause after issuing each real invoice
  // so the test can interrupt settlement and replay through the mounted webhook.
  const deferredSettlement = spyOn(paymentIntents, "settlePayment").mockImplementation(input=>byId("billing/invoices",input.invoiceId));
  // A legacy request without line IDs can contain stale rows from another tab.
  // Only the buyer's surviving order may receive the comment, invoice and hold.
  const checkout = await subjectApi.ecommerceModuleOrderCheckout({
   ...ownerProps,
   data: {
    email,
    provider: "dummy",
    comment: "Saved cart checkout",
    ecommerceModule: { orders: [{id: checkoutCart.id}, {id: removedCart.id}, {id: foreignCart.id}] },
   },
  });
  assert.equal(checkout.billingModule.invoices.length, 1);
  assert.deepEqual(await readCheckoutState(foreignCart.id), foreignBefore);
  assert.equal((await byId("ecommerce/orders-to-products",foreignLine.id)).quantity, 2);
  assert.equal(providers.length, 1);
  await subjectApi.ecommerceModuleOrderDelete({...foreignProps,orderId:foreignCart.id});
  const verifyCheckout=async({result,orderId,currencyId,quantity,amount,lineId,comment})=>{
   const invoice=remember("billing/invoices",result.billingModule.invoices[0]);
   assert.equal(invoice.provider,"dummy");assert.equal(invoice.status,"open");assert.equal(Number(invoice.amount),amount);assert(invoice.providerId);assert.equal(invoice.paymentUrl,NEXT_PUBLIC_HOST_SERVICE_URL);
   const savedInvoice=await byId("billing/invoices",invoice.id);assert.equal(Number(savedInvoice.amount),amount);assert.equal(savedInvoice.paymentUrl,NEXT_PUBLIC_HOST_SERVICE_URL);
   const order=await byId("ecommerce/orders",orderId);assert.equal(order.type,"history");assert.equal(order.status,"paying");assert.equal(order.comment,comment);
   const lines=await find("ecommerce/orders-to-products",[eq("orderId",orderId)]);assert.equal(lines.length,1);assert.equal((await find("ecommerce/orders-to-products-to-stores-to-products",[eq("orderLineId",lines[0].id),eq("variant","selected")]))[0].offerId,offer.id);assert.equal(lines[0].productId,product.id);assert.equal(lines[0].quantity,quantity);if(lineId)assert.equal(lines[0].id,lineId);
   assert.equal((await find("ecommerce/stores-to-orders",[eq("orderId",orderId)]))[0].storeId,store.id);
   assert.equal((await find("ecommerce/orders-to-billing-module-currencies",[eq("orderId",orderId)]))[0].billingModuleCurrencyId,currencyId);
   assert.equal((await find("rbac/subjects-to-ecommerce-module-orders",[eq("ecommerceModuleOrderId",orderId)]))[0].subjectId,subject.id);
   const orderIntent=(await find("ecommerce/orders-to-billing-module-payment-intents",[eq("orderId",orderId)]));assert.equal(orderIntent.length,1);
   const intent=remember("billing/payment-intents",await byId("billing/payment-intents",orderIntent[0].billingModulePaymentIntentId));assert.equal(Number(intent.amount),amount);assert.equal(intent.type,"one_off");
   const intentCurrency=await find("billing/payment-intents-to-currencies",[eq("paymentIntentId",intent.id)]);assert.equal(intentCurrency.length,1);assert.equal(intentCurrency[0].currencyId,currencyId);
   const intentInvoice=await find("billing/payment-intents-to-invoices",[eq("paymentIntentId",intent.id)]);assert.equal(intentInvoice.length,1);assert.equal(intentInvoice[0].invoiceId,invoice.id);
   const payload=providers.find(value=>value.currencyId===currencyId);assert(payload,"Real provider request must include selected currency");assert.equal(payload.provider,"dummy");
   const metadataOrder=payload.metadata.ecommerceModule.orders.find(value=>value.id===orderId);assert(metadataOrder);assert.equal(metadataOrder.ordersToProducts[0].id,lines[0].id);assert.equal(metadataOrder.ordersToProducts[0].quantity,quantity);
   const metadataProduct=metadataOrder.ordersToProducts[0].products[0];assert.equal(metadataProduct.id,product.id);
   const attributes=metadataProduct.productsToAttributes;assert(attributes.some(value=>value.id===specificationLink.id&&value.attributes[0].id===specification.id&&value.attributes[0].string[internationalization.defaultLanguage.code]==="Current saved specification"));
   for (let index=0;index<prices.length;index++) {
    const price=attributes.find(value=>value.id===priceProductLinks[index].id)?.attributes[0];
    assert.equal(price.id,prices[index].id);
    assert.equal(index?price.string.ru:price.number,index?"225":"125");
   }
   const snapshot=orderIntent[0].purchaseSnapshot;
   assert(!Object.hasOwn(snapshot,"currencyId"));
   assert.equal(snapshot.charge.amount,amount.toFixed(2));
   assert.equal((await find("ecommerce/orders-to-billing-module-payment-intents-to-stores-to-products",[eq("orderPaymentAllocationId",orderIntent[0].id),eq("variant","accepted")]))[0].offerId,offer.id);
   assert.equal((await find("ecommerce/orders-to-billing-module-payment-intents-to-orders-to-products",[eq("orderPaymentAllocationId",orderIntent[0].id),eq("variant","accepted")]))[0].orderLineId,lines[0].id);
   assert.equal(snapshot.charge.formula,"unit_price * quantity");
   assert.equal(snapshot.charge.formulaVersion,"1");
   assert.deepEqual(snapshot.charge.inputs,{quantity:String(quantity),unit_price:String(amount/quantity)});
   return invoice;
  };
  const cartInvoice=await verifyCheckout({result:checkout,orderId:checkoutCart.id,currencyId:currencies[0].id,quantity:4,amount:500,lineId:checkoutLine.id,comment:"Saved cart checkout"});
  assert.equal((await byId("ecommerce/orders-to-billing-module-currencies",checkoutCurrency.id)).billingModuleCurrencyId,currencies[0].id);
  assert.equal((await carts()).length,0,"Checked-out cart must leave the active cart list");
  const ownedBefore=new Set((await find("rbac/subjects-to-ecommerce-module-orders",[eq("subjectId",subject.id)])).map(value=>value.ecommerceModuleOrderId));
  const quick=await subjectApi.ecommerceModuleProductCheckout({...ownerProps,productId:product.id,data:{provider:"dummy",quantity:3,storeId:store.id,billingModule:{currency:{id:currencies[1].id}},comment:"One click checkout"}});
  const quickLinks=(await find("rbac/subjects-to-ecommerce-module-orders",[eq("subjectId",subject.id)])).filter(value=>!ownedBefore.has(value.ecommerceModuleOrderId));assert.equal(quickLinks.length,1);
  const quickOrder=remember("ecommerce/orders",await byId("ecommerce/orders",quickLinks[0].ecommerceModuleOrderId));
  const quickInvoice=await verifyCheckout({result:quick,orderId:quickOrder.id,currencyId:currencies[1].id,quantity:3,amount:675,comment:"One click checkout"});
  assert.notEqual(quickInvoice.id,cartInvoice.id);assert.notEqual(quickOrder.id,checkoutCart.id);
  assert.equal((await find("rbac/subjects-to-identities",[eq("subjectId",subject.id)])).length,1,"Existing identity must be reused without notification");
  const notifications=observer.map(message=>JSON.parse(message.payload));
  const subjectCheck="/api/rbac/subjects/"+subject.id+"/check";
  const hasNotification=(method,path,checks)=>notifications.some(({trigger,pipe})=>
   trigger.method===method&&trigger.url.endsWith(path)&&checks.every(check=>pipe.some(request=>request.method==="POST"&&request.url.endsWith(check)))
  );
  for(const orderId of [checkoutCart.id,quickOrder.id]){
   const orderPath="/api/ecommerce/orders/"+orderId;
   assert(hasNotification("POST","/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook",[orderPath+"/check",subjectCheck]));
   assert(hasNotification("PATCH",orderPath,[subjectCheck]));
   assert(hasNotification("POST",orderPath+"/check",[subjectCheck]));
  }
  assert.equal(providers.length,2,"Both actual provider handlers must be called");
  deferredSettlement.mockRestore();
  assert.equal((await byId("billing/invoices",cartInvoice.id)).status,"open");assert.equal((await byId("billing/invoices",quickInvoice.id)).status,"open");
  const sendWebhook = (invoiceId) => app.request("/api/rbac/subjects/ecommerce-module/orders/payment-intents/dummy/webhook", {
   method: "POST",
   headers: {
    "Content-Type": "application/json",
    "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
   },
   body: JSON.stringify({ data: { id: invoiceId } }),
  });
  const reservations = service("ecommerce/orders-to-billing-module-payment-intents");
  const interrupted = spyOn(reservations, "settleReservations")
   .mockRejectedValueOnce(Error("fixture-settlement-interrupted"));
  try {
   const failed = await sendWebhook(cartInvoice.id);
   assert(failed.status >= 400);
   assert.match(await failed.text(), /fixture-settlement-interrupted/);
   assert.equal((await byId("billing/invoices", cartInvoice.id)).status, "open");
   const [allocation] = await find("ecommerce/orders-to-billing-module-payment-intents", [eq("orderId", checkoutCart.id)]);
   assert.equal(allocation.reservationStatus, "held");
   assert.equal(Number((await byId("ecommerce/attributes", stock.id)).number), 20);
  } finally {
   interrupted.mockRestore();
  }
  for (const invoice of [cartInvoice, quickInvoice]) {
   for (let attempt = 0; attempt < 2; attempt++) {
    const response = await sendWebhook(invoice.id);
    const responseBody = await response.text();
    assert.equal(response.status, 200, responseBody);
   }
   const paidInvoice = await byId("billing/invoices", invoice.id);
   assert.equal(paidInvoice.status, "paid");
  }
  for (const orderId of [checkoutCart.id, quickOrder.id]) {
   const allocations = await find("ecommerce/orders-to-billing-module-payment-intents", [
    eq("orderId", orderId),
   ]);
   assert.equal(allocations.length, 1);
   const allocation = allocations[0];
   const settledIntent = await byId("billing/payment-intents", allocation.billingModulePaymentIntentId);
   assert.equal(allocation.reservationStatus, "consumed", "Mounted Billing callbacks must consume the commerce hold");
   assert.equal(settledIntent.status, "succeeded");
  }
  const settledStock = await byId("ecommerce/attributes", stock.id);
  assert.equal(Number(settledStock.number), 13, "Duplicate callbacks must deduct each checkout quantity once");

  assert.deepEqual(await carts(), [], "Paid orders must stay out of the active cart");
  await createCart();
  const nextCarts = await carts();
  assert.equal(nextCarts.length, 1);
  assert.equal(nextCarts[0].status, "new");
  assert.equal(nextCarts[0].type, "cart");
  assert.deepEqual(nextCarts[0].cartDetails.lines.map(line=>line.quantity), [2]);
  assert(![checkoutCart.id, quickOrder.id].includes(nextCarts[0].id));
  const failedCart = remember("ecommerce/orders", nextCarts[0]);
  const checkoutAgain = () => subjectApi.ecommerceModuleOrderCheckout({
   ...ownerProps,
   data: {
    email,
    provider: "dummy",
    ecommerceModule: { orders: [{ id: failedCart.id, lineIds: [failedCart.cartDetails.lines[0].id] }] },
   },
  });
  failObserver = true;
  try {
   await assert.rejects(checkoutAgain());
  } finally {
   failObserver = false;
  }
  assert(failedObserverRequests > 0, "Checkout must reach the failing notification transport");
  const failedAllocations = await find("ecommerce/orders-to-billing-module-payment-intents", [
   eq("orderId", failedCart.id),
  ]);
  assert.equal(failedAllocations.length, 1, "Failed checkout must preserve its committed payment attempt");
  const failedAllocation = failedAllocations[0];
  const failedIntent = remember("billing/payment-intents", await byId("billing/payment-intents", failedAllocation.billingModulePaymentIntentId));
  const failedInvoiceLinks = await find("billing/payment-intents-to-invoices", [
   eq("paymentIntentId", failedAllocation.billingModulePaymentIntentId),
  ]);
  assert.equal(failedAllocation.reservationStatus, "held");
  assert.equal(failedIntent.status, "requires_payment_method");
  assert.equal(failedInvoiceLinks.length, 0);
  assert.equal(providers.length, 2, "Observer failure must stop checkout before the payment provider");
  assert.equal(Number((await byId("ecommerce/attributes", stock.id)).number), 13);

  // The attempt was saved before dispatch. Retry the same order after recovery.
  const recovered=await checkoutAgain();
  const recoveredInvoices=recovered.billingModule.invoices;
  assert.equal(recoveredInvoices.length,1);
  const links=await find("billing/payment-intents-to-invoices",[eq("paymentIntentId",failedIntent.id)]);
  assert.deepEqual(links.map(link=>link.invoiceId),[recoveredInvoices[0].id]);
  const finalAllocations=await find("ecommerce/orders-to-billing-module-payment-intents",[eq("orderId",failedCart.id)]);
  assert.equal(finalAllocations.length,1);
  assert.equal(finalAllocations[0].id,failedAllocation.id);
  assert.equal(finalAllocations[0].reservationStatus,"consumed");
  assert.equal((await byId("billing/payment-intents",failedIntent.id)).status,"succeeded");
  assert.equal(providers.length,3,"Only the retry may reach the provider");
  const invoice = remember("billing/invoices", await byId("billing/invoices", recoveredInvoices[0].id));
  report = {
   invoiceStatus: invoice.status,
   remainingStock: Number((await byId("ecommerce/attributes", stock.id)).number),
  };
  throw rollback;
 }));
 throw Error("Commerce fixture unexpectedly committed");
}catch(error){if(error!==rollback)throw error;}
finally{
 // This child process keeps its deny-by-default transport until exit.
 db.transaction=transaction;
 try {
  for(const [resource,id] of persisted)assert(!(await byId(resource,id)),"Commerce fixture must roll back: "+resource);
 } finally {
  await pg.end();
 }
}
console.log(JSON.stringify(report));
process.exit(0);
`;
    const result = spawnSync(
      "bun",
      [
        "--tsconfig-override",
        "tsconfig.base.json",
        "--env-file=apps/api/.env",
        "--eval",
        script,
      ],
      {
        cwd: resolve(__dirname, "../../../.."),
        encoding: "utf8",
        timeout: 90000,
        maxBuffer: 10 * 1024 * 1024,
        env: {
          ...process.env,
          SPS_COMMERCE_TEST_SCOPE: scope,
          API_SERVICE_URL: "http://commerce-integration.test",
          NEXT_PUBLIC_API_SERVICE_URL: "http://commerce-integration.test",
          NEXT_PUBLIC_HOST_SERVICE_URL: "http://commerce-return.test",
          ALLOWED_BILLING_SERVICE_PROVIDERS: "dummy",
          RBAC_JWT_SECRET: "issue376-isolated-commerce-jwt",
          RBAC_SECRET_KEY: "issue376-isolated-commerce-operator",
          BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
          BUG_SERVICE_TELEGRAM_CHAT_ID: "",
          BUG_SERVICE_PROJECT: "",
        },
      },
    );
    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      throw new Error(
        result.stderr ||
          result.stdout ||
          `Bun exited with ${result.signal || result.status}`,
      );
    }
    const report = result.stdout.trim().split(/\r?\n/).at(-1);
    if (!report) throw new Error("Missing result after rollback");
    if (scope === "permissions") {
      expect(JSON.parse(report)).toEqual({ restoredAmount: "100.00" });
    } else {
      expect(JSON.parse(report)).toEqual({
        invoiceStatus: "paid",
        remainingStock: 11,
      });
    }
  },
  100000,
);
