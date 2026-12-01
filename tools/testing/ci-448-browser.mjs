import { chromium } from "playwright-core";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const fixture = JSON.parse(await fs.readFile(".nx/issue-448-local/browser-user.json"));
const out = ".nx/issue-448-local/screenshots";
await fs.mkdir(out, { recursive: true });
const host = "http://127.0.0.1:24449";
const browser = await chromium.launch({executablePath:"/usr/bin/google-chrome", args:["--no-sandbox","--disable-dev-shm-usage"]});
try {
  const page = await browser.newPage({viewport:{width:1150,height:890}});
  page.setDefaultTimeout(45000);
  await page.context().addCookies([{name:"rbac.subject.jwt", value:fixture.token, url:host}]);
  let reads = 0;
  const errors = [];
  page.on("pageerror", e => errors.push(e.message.slice(0,200)));
  page.on("response", r => {
    if (new URL(r.url()).pathname.endsWith("/billing-module/accounts")) {
      reads++;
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
  await page.screenshot({path:out+"/host-wallet-desktop.png"});
  const before = reads;
  await page.waitForTimeout(3000);
  assert(reads - before <= 2, "Wallet queries should settle while idle");
  const command = async (name, action) => {
    const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith("/billing-module/accounts") && r.request().postDataJSON()?.data?.operation === name), action()]);
    assert.equal(response.status(),200);
    return (await response.json()).data;
  };
  await page.getByRole("button",{name:"Перевести",exact:true}).click();
  await page.getByLabel("Счёт получателя").fill(fixture.recipientWalletId);
  await page.locator('input[inputmode="decimal"]').fill("1,23");
  await page.getByLabel("Основание").fill("Browser transfer");
  const quote = await command("quote",()=>page.getByRole("button",{name:"Получить котировку"}).click());
  assert.equal(quote.credit.amount,"1.23");
  const receipt = await command("confirm",()=>page.getByRole("button",{name:"Подтвердить"}).click());
  assert(receipt.receiptId);
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button",{name:"Обменять",exact:true}).click();
  await page.locator('input[inputmode="decimal"]').fill("1.11");
  const fx = await command("quote",()=>page.getByRole("button",{name:"Получить котировку"}).click());
  assert.equal(fx.credit.amount,"99.9");
  assert.equal(fx.rate,"90");
  await page.getByRole("button",{name:"Подтвердить"}).waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({path:out+"/host-exchange-mobile.png"});
  assert((await command("confirm",()=>page.getByRole("button",{name:"Подтвердить"}).click())).receiptId);
  assert.deepEqual(errors,[]);
  console.log("PASS Host browser 1150px/390px, equal cards",heights,"transfer 1.23, exchange 1.11, idle reads",reads);
} finally { await browser.close(); }
