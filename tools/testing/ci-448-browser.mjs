import { chromium } from "playwright-core";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const fixture = JSON.parse(await fs.readFile(".nx/issue-448-local/browser-user.json"));
const out = ".nx/issue-448-local/screenshots";
await fs.mkdir(out, { recursive: true });
const host = "http://127.0.0.1:24449";
const browser = await chromium.launch({executablePath:"/usr/bin/google-chrome", args:["--no-sandbox","--disable-dev-shm-usage"]});
let page;
try {
  page = await browser.newPage({viewport:{width:1150,height:890}});
  page.setDefaultTimeout(45000);
  await page.context().addCookies([{name:"rbac.subject.jwt", value:fixture.token, url:host}]);
  let reads = 0;
  const records = [];
  const start = Date.now();
  page.on("websocket", ws => {
    ws.on("framereceived", frame => {
      if (typeof frame.payload !== "string" || records.length >= 100) return;
      try {
        const f=JSON.parse(frame.payload);
        if (f.slug==="revalidation" || f.protocol===1) {
          const info=f.result ?? f;
          records.push([Date.now()-start,"WS",f.slug ?? f.type,typeof info.payload==="string" ? info.payload.split("?")[0] : undefined,info.topics ?? [],f.refs?.length, f.degraded]);
        }
      } catch {}
    });
  });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message.slice(0,200)));
  page.on("response", r => {
    if (new URL(r.url()).pathname.endsWith("/billing-module/accounts")) {
      reads++;
      if (records.length < 100) records.push([Date.now()-start,r.request().postDataJSON()?.data?.operation ?? "overview",r.status()]);
      if (r.status()>=400) errors.push("Wallet HTTP "+r.status());
    }
  });
  const result = await page.goto(host+"/ru/rbac/subjects/wallets", {waitUntil:"domcontentloaded",timeout:720000});
  console.log("Host GET", result?.status(), new URL(page.url()).pathname);
  await page.getByRole("heading",{name:"Счета и валюты",exact:true}).waitFor();
  const selector = page.getByRole("combobox",{name:"Счёт",exact:true});
  await selector.click();
  await page.getByRole("option",{name:"Основной счёт",exact:true}).click();
  await page.getByRole("button",{name:/^USD\b/}).click();
  const cards = page.getByRole("heading",{name:"Валюты счёта"}).locator("..").locator("..").locator("section");
  const heights = await cards.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
  assert.equal(heights.length, 2);
  assert(Math.abs(heights[0]-heights[1])<=1);
  
  // Sample past initial selection and pending hydration requests, through two idle windows.
  await page.waitForTimeout(3000);
  const before = reads;
  await page.waitForTimeout(6000);
  const mid = reads;
  await page.waitForTimeout(6000);
  console.log("Idle read counts", mid-before, reads-mid, "request timeline", JSON.stringify(records));
  const idleStable = reads-mid <= 1 && mid-before <= 2;
  await page.screenshot({path:out+"/host-wallet-desktop.png"});
  const command = async (name, action) => {
    const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith("/billing-module/accounts") && r.request().postDataJSON()?.data?.operation === name), action()]);
    assert.equal(response.status(),200);
    return (await response.json()).data;
  };
  const currencyRow = code => page.getByRole("button",{name:new RegExp("^"+code+"\\b")});
  const cents = async code => Math.round(100 * Number(
    (await currencyRow(code).locator("strong").last().innerText()).replace(/\s/g,"").replace(",",".")
  ));
  const opening = {USD:await cents("USD"),RUB:await cents("RUB")};
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Перевести",exact:true}).click();
  await page.getByLabel("Счёт получателя").fill(fixture.recipientWalletId);
  await page.locator('input[inputmode="decimal"]').fill("29,90");
  await page.getByLabel("Основание").fill("Browser transfer");
  const quote = await command("quote",()=>page.getByRole("button",{name:"Получить котировку"}).click());
  assert.deepEqual([quote.debit.amount,quote.credit.amount],["29.9","29.9"]);
  const term = async (container,label,value) => {
    const dd=container.getByText(label,{exact:true}).locator("..").locator("dd");
    await dd.filter({hasText:value}).waitFor();
    assert.equal((await dd.innerText()).trim(),value);
  };
  const transferTerms=page.locator("dl").filter({has:page.getByText("Спишется",{exact:true})});
  await term(transferTerms,"Спишется","29,9 USD");
  await term(transferTerms,"Поступит","29,9 USD");
  const endpoint = "**/billing-module/accounts";
  const dropped = Promise.withResolvers();
  const dropTimer=setTimeout(()=>dropped.reject(new Error("Timed out waiting for the committed transfer response")),60000);
  dropTimer.unref();
  let firstConfirm;
  const loseFirstConfirmation = async route => {
    const data=route.request().postDataJSON()?.data;
    if (data?.operation !== "confirm" || firstConfirm) return route.continue();
    firstConfirm=data;
    try {
      const posted=await route.fetch();
      assert.equal(posted.status(),200);
      const result=(await posted.json()).data;
      await route.abort("failed");
      dropped.resolve(result);
    } catch (error) {
      dropped.reject(error);
      await route.abort().catch(()=>{});
    }
  };
  await page.route(endpoint,loseFirstConfirmation);
  const [delivered] = await Promise.all([dropped.promise,page.getByRole("button",{name:"Подтвердить"}).click()]);
  clearTimeout(dropTimer);
  await page.locator("form").getByRole("alert").waitFor();
  await page.unroute(endpoint,loseFirstConfirmation);
  const retryClick=page.getByRole("button",{name:"Проверить операцию"});
  const [replay,receipt] = await Promise.all([
    page.waitForRequest(r => r.url().endsWith("/billing-module/accounts") && r.postDataJSON()?.data?.operation === "confirm"),
    command("confirm",()=>retryClick.click())
  ]);
  assert.deepEqual(replay.postDataJSON().data,firstConfirm);
  assert.equal(receipt.receiptId,delivered.receiptId);
  await page.getByRole("button",{name:"Открыть квитанцию"}).click();
  const receiptArticle = id => page.locator("article").filter({has:page.getByRole("heading",{name:"Квитанция № "+id,exact:true})}).last();
  const transferReceipt = receiptArticle(receipt.receiptId);
  await transferReceipt.getByText("Основание · Browser transfer",{exact:true}).waitFor();
  await transferReceipt.getByText("Списано 29,9 · Зачислено 0 · Изменение -29,9",{exact:true}).waitFor();

  await page.getByRole("button",{name:"Обменять",exact:true}).click();
  await page.locator('input[inputmode="decimal"]').fill("10");
  const fx = await command("quote",()=>page.getByRole("button",{name:"Получить котировку"}).click());
  assert.deepEqual([fx.sku,fx.storeId,fx.debit.amount,fx.credit.amount,fx.rate,fx.side],["fx448",fixture.storeId,"10","900","90","bid"]);
  const acceptedTerms=page.locator("dl").filter({has:page.getByText("Курс предложения",{exact:true})});
  for(const [label,value] of [
    ["Исполнитель","Тестовый банк"],["SKU",fx.sku],["Версия предложения",fx.versionId],
    ["Курс предложения","90 RUB / USD"],["Спишется","10 USD"],["Поступит","900 RUB"]
  ]) await term(acceptedTerms,label,value);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
  await acceptedTerms.evaluate(el => el.scrollIntoView({block:"center",behavior:"instant"}));
  for (const label of ["Курс предложения","Спишется","Поступит"]) {
    const rect=await acceptedTerms.getByText(label,{exact:true}).locator("..").boundingBox();
    assert(rect && rect.x>=0 && rect.x+rect.width<=390 && rect.y>=0 && rect.y+rect.height<=844,label+" must be readable in the mobile screenshot");
  }
  await page.screenshot({path:out+"/host-exchange-mobile.png"});
  const fxReceipt=await command("confirm",()=>page.getByRole("button",{name:"Подтвердить"}).click());
  assert(fxReceipt.receiptId && fxReceipt.orderId);
  const resultCard=receiptArticle(fxReceipt.receiptId);
  await resultCard.getByText("Списано 10 USD · Поступило 900 RUB",{exact:true}).waitFor();
  const orderLink=resultCard.getByRole("link",{name:"Заказ на обмен"});
  const orderPath="/ru/rbac/subjects/orders/"+fxReceipt.orderId;
  assert.equal(await orderLink.getAttribute("href"),orderPath);
  await Promise.all([
    page.waitForURL(host+orderPath,{timeout:720000,waitUntil:"domcontentloaded"}),
    orderLink.click({timeout:720000}),
  ]);
  const orderTerms=page.locator("dl").filter({has:page.getByText("Принятый курс",{exact:true})}).first();
  for(const [label,value] of [
    ["Банк",fixture.storeId],["SKU",fx.sku],["Версия предложения",fx.versionId],["Сторона банка","Покупка"],
    ["Принятый курс","90 RUB / USD"],["Списано","10 USD"],["Зачислено","900 RUB"]
  ]) await term(orderTerms,label,value);
  const orderSection=page.getByRole("heading",{name:"Расчёты по заказу"}).locator("..");
  await orderSection.getByText("Квитанция № "+fxReceipt.receiptId,{exact:true}).first().waitFor();
  await orderTerms.screenshot({path:out+"/host-exchange-order.png"});

  // Reopen the wallet from the server and find the posted operation in its history.
  const wallets=await page.goto(host+"/ru/rbac/subjects/wallets",{waitUntil:"domcontentloaded",timeout:720000});
  assert.equal(wallets?.status(),200);
  await selector.click();
  await page.getByRole("option",{name:"Основной счёт",exact:true}).click();
  const historyRow=(kind,amount) => page.getByRole("button").filter({has:page.getByText(kind,{exact:true})}).filter({has:page.getByText(amount,{exact:true})});
  const transferRow=historyRow("Перевод","-29,9 USD");
  await transferRow.waitFor();
  assert.equal(await transferRow.count(),1);
  await transferRow.click();
  await receiptArticle(receipt.receiptId).getByText("Основание · Browser transfer",{exact:true}).waitFor();
  await historyRow("Обмен","-10 USD").filter({has:page.getByText("900 RUB",{exact:true})}).click();
  const historical=receiptArticle(fxReceipt.receiptId);
  for(const line of ["Исполнитель · Тестовый банк","Предложение · "+fixture.fxOfferId,"Версия · "+fx.versionId,"Принятый курс · 90","Принятая сумма · 10"])
    await historical.getByText(line,{exact:true}).waitFor();
  for(const [code,totals] of [["USD","Списано 10 · Зачислено 0 · Изменение -10"],["RUB","Списано 0 · Зачислено 900 · Изменение 900"]]){
    const group=historical.getByText(fixture.walletId+" · "+code,{exact:true}).locator("..");
    await group.getByText(totals,{exact:true}).waitFor();
  }
  assert.equal(await cents("USD"),opening.USD - 2990 - 1000);
  assert.equal(await cents("RUB"),opening.RUB + 90000);
  await historical.screenshot({path:out+"/host-exchange-receipt.png"});
  await fs.writeFile(out+"/host-exchange-receipt.txt",await historical.innerText());
  assert.deepEqual(errors,[]);
  assert(idleStable, "Repeated wallet queries continue while idle");
  console.log("PASS Host desktop/mobile, equal cards",heights,"29.90 transfer and lost response replay, 10 USD exchange at 90, confirmed order, history receipt and balances, idle reads",reads);
} catch (error) {
  if (page) {
    await page.screenshot({path:out+"/host-diagnostic.png",timeout:10000}).catch(()=>{});
    console.log("Visible controls",await page.locator("h1,h2,h3,button,[role=alert]").allTextContents().then(x=>x.slice(0,40)).catch(()=>[]));
  }
  throw error;
} finally { await browser.close(); }
