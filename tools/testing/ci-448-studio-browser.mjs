import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = process.env.STUDIO_URL || "http://127.0.0.1:4320";
const out = ".nx/issue-448-local/studio-screenshots";
const profile = "modules-rbac-models-widget-singlepage-subject-me-profile-settings--default";
const overview = "modules-rbac-models-widget-singlepage-subject-me-wallets-preview--overview";
const account = "modules-rbac-models-widget-singlepage-subject-me-wallet-accounts";
const order = "modules-ecommerce-order-wallet-settlement";
const metrics = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

function story(id) { return origin + "/iframe.html?id=" + id + "&viewMode=story"; }
const button = (page, name) => page.getByRole("button", { name, exact: true });
const region = (page, name) => page.getByRole("region", { name, exact: true });
const combo = (page, name) => page.getByRole("combobox", { name, exact: true });
async function select(page, name, label) {
  await combo(page, name).click();
  await page.getByRole("option", { name: label, exact: true }).click();
}
async function changeAccountByKeyboard(page, from, to, key) {
  const trigger = combo(page, "Счёт");
  const list = page.getByRole("listbox");
  const focused = page.locator(":focus");
  await trigger.filter({hasText: from}).focus();
  await page.keyboard.press("Space");
  // Radix focuses the selected item after positioning, then moves focus
  // asynchronously on Home/End. Enter activates the item that has focus.
  await list.getByRole("option", {name: from, exact: true}).and(focused).waitFor();
  await page.keyboard.press(key);
  await list.getByRole("option", {name: to, exact: true}).and(focused).waitFor();
  await page.keyboard.press("Enter");
  await list.waitFor({state: "hidden"});
  await trigger.filter({hasText: to}).and(focused).waitFor();
}
async function textIncludes(locator, expected) {
  await locator.filter({hasText: expected}).waitFor();
  const actual = (await locator.innerText()).replace(/\s+/gu, " ");
  assert(actual.includes(expected), JSON.stringify({actual, expected}));
}
async function term(box, name, value) {
  const row = box.getByText(name, {exact:true}).locator("..");
  await textIncludes(row,value);
}

async function startFromProfile(page, width) {
  await page.goto(story(profile));
  await page.locator('[data-ds-block="rbac.widget.subject-me-profile-settings"]').waitFor({timeout:120000});
  if (width === 390) {
    await select(page, "Раздел настроек", "Переводы");
  } else {
    await page.getByRole("link", {name:"Переводы",exact:true}).click();
  }
  await page.waitForURL((url) => url.searchParams.get("path") === "/story/"+overview);
  await page.frameLocator("#storybook-preview-iframe").getByRole("heading",{name:"Счета и валюты",exact:true}).waitFor();
  // Test the same rendered story at the exact viewport without the manager sidebar.
  await page.goto(story(overview));
  await page.getByRole("heading",{name:"Счета и валюты",exact:true}).waitFor();
}

async function checkLayout(page,width) {
  const names = ["Остаток счёта","Валюты счёта","Последние операции","Курсы банка"];
  const boxes = await Promise.all(names.map(async name => {
    const {x,y,width,height}=await region(page,name).boundingBox();
    return {name,x,y,width,height};
  }));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth));
  for (const [left,right] of [[boxes[0],boxes[1]],[boxes[2],boxes[3]]]) {
    if (width === 1150) {
      assert(Math.abs(left.y-right.y)<=1);
      assert(Math.abs(left.height-right.height)<=1, JSON.stringify(boxes));
      assert(left.x+left.width <= right.x+1);
    } else {
      assert(Math.abs(left.x-right.x)<=1);
      assert(right.y >= left.y+left.height-1, JSON.stringify(boxes));
    }
  }
  const radii = await Promise.all(["Перевести","Обменять"].map(name=>button(page,name).evaluate(el=>parseFloat(getComputedStyle(el).borderTopLeftRadius))));
  assert(radii.every(r => r>=2 && r<=10), "Unexpected button corner radii "+radii);
  metrics.push({width, boxes, radii});
  await page.screenshot({path:out+"/accounts-"+width+".png",fullPage:true});
}

async function accountFlow(page,width) {
  const history=region(page,"Последние операции");
  const detail=region(page,"Детали операции");
  const balance=region(page,"Остаток счёта");
  await checkLayout(page,width);
  const selector=combo(page,"Счёт");
  // Exercise Radix focus, listbox and activation solely through keyboard events.
  assert.equal(await selector.evaluate(el=>el.tagName),"BUTTON");
  const personal = "Личный счёт · 4821";
  const reserve = "Резервный счёт · 2064";
  await changeAccountByKeyboard(page, personal, reserve, "End");
  await balance.getByText("Без обслуживающего банка",{exact:true}).waitFor();
  assert(await button(page,"Перевести").isDisabled());
  await changeAccountByKeyboard(page, reserve, personal, "Home");
  await balance.getByText("Банк А",{exact:true}).waitFor();

  await region(page,"Валюты счёта").getByRole("button",{name:/EUR/}).click();
  assert(await button(page,"Обменять").isDisabled());
  await region(page,"Валюты счёта").getByRole("button",{name:/RUB/}).click();
  await button(page,"Перевести").click();
  await select(page,"Получатель","Счёт в USD");
  await page.getByLabel("Основание").fill("Возврат за билеты");
  await button(page,"Получить котировку").click();
  await textIncludes(detail.getByRole("alert"),"принимает только USD");
  await select(page,"Получатель","Борис К.");
  await select(page,"Сумма операции","Получить ровно");
  await page.getByLabel("Сумма",{exact:true}).fill("999999");
  await button(page,"Получить котировку").click();
  await textIncludes(detail.getByRole("alert"),"недостаточно");
  await page.getByLabel("Сумма",{exact:true}).fill("100,00");
  await button(page,"Получить котировку").click();
  await term(detail,"Спишется","102,00 RUB");
  await term(detail,"Поступит","100,00 RUB");
  await term(detail,"Комиссия","2,00 RUB");
  await term(detail,"Плательщик комиссии","Отправитель");
  await term(detail,"Получатель комиссии","Банк А");
  await page.screenshot({path:out+"/transfer-quote-"+width+".png",fullPage:true});
  // Advance Date only. Real keyboard, pointer, request and animation timers stay active.
  await page.clock.setFixedTime(new Date(Date.now()+65000));
  await button(page,"Подтвердить").click();
  await textIncludes(detail.getByRole("alert"),"истёк");
  await button(page,"Получить котировку").click();
  await button(page,"Подтвердить").click();
  await detail.getByRole("heading",{name:/Квитанция №/}).waitFor();
  const paidId = (await detail.getByRole("heading",{name:/Квитанция №/}).innerText()).split("№ ")[1];
  await button(page,"Закрыть детали").click();
  await textIncludes(balance,"126 378,50");
  await history.getByRole("button",{name:/Возврат за билеты/}).click();
  await detail.getByRole("heading",{name:"Квитанция № "+paidId}).waitFor();
  await term(detail,"Списано","102,00 RUB");
  await button(page,"Закрыть детали").click();
  await region(page,"Валюты счёта").getByRole("button",{name:/USD/}).click();
  await button(page,"Обменять").click();
  await page.getByLabel("Сумма",{exact:true}).fill("10");
  await button(page,"Получить котировку").click();
  await term(detail,"Предложение","USD/RUB · версия 24");
  await term(detail,"Курс предложения","90,00 ₽ за 1 $");
  await term(detail,"Поступит","900,00 RUB");
  await button(page,"Подтвердить").click();
  await page.getByText("Заказ на обмен",{exact:true}).click();
  await textIncludes(detail,"версия 24 · курс 90,00 ₽ за 1 $");
  await page.screenshot({path:out+"/fx-receipt-"+width+".png",fullPage:true});
}

async function extraStates(page) {
  await page.goto(story(account+"--bid-only"));
  await page.getByText("Банк временно не продаёт USD.").waitFor();
  assert(await button(page,"Обменять").isDisabled());
  await region(page,"Валюты счёта").getByRole("button",{name:/USD/}).click();
  assert(await button(page,"Обменять").isEnabled());
  await page.goto(story(account+"--lost-response"));
  await button(page,"Перевести").click();
  await page.getByLabel("Основание").fill("Один перевод");
  await button(page,"Получить котировку").click();
  await button(page,"Подтвердить").click();
  await textIncludes(page.getByRole("alert"),"Ответ банка не получен");
  await button(page,"Проверить операцию").click();
  await region(page,"Детали операции").getByRole("heading",{name:/Квитанция №/}).waitFor();
  assert.equal(await region(page,"Последние операции").getByRole("button",{name:/Один перевод/}).count(),1);
  await textIncludes(region(page,"Остаток счёта"),"126 380,50");
}

async function settlements(page,width) {
  await page.goto(story(order+"--external-only"));
  await combo(page,"Способ оплаты").click();
  await page.getByRole("option", {name: "Банковская карта", exact: true}).waitFor();
  assert.equal(await page.getByRole("option").count(),1);
  await page.keyboard.press("Escape");
  await page.goto(story(order+"--internal"));
  await select(page,"Способ оплаты","С кошелька");
  await select(page,"Счёт","Резерв · 2064");
  await button(page,"Оплатить").click();
  await textIncludes(page.getByRole("alert"),"недостаточно");
  await select(page,"Счёт","Личный счёт · 4821");
  await select(page,"Банковская услуга","PAY-SENDER · 2 ₽ с покупателя");
  await page.getByText("Итого к оплате 102,00 ₽",{exact:true}).waitFor();
  await button(page,"Оплатить").click();
  await page.getByText(/Квитанция № 4101/).waitFor();
  await page.getByLabel("Сумма возврата").fill("20");
  await button(page,"Вернуть часть оплаты").click();
  await page.getByText("Осталось к возврату 80,00 ₽",{exact:true}).waitFor();
  await page.getByLabel("Сумма возврата").fill("81");
  await button(page,"Вернуть часть оплаты").click();
  await textIncludes(page.getByRole("alert"),"превышает доступный остаток");
  await page.screenshot({path:out+"/refund-"+width+".png",fullPage:true});
  await select(page,"Кабинет","Покупатель");
  assert.equal(await button(page,"Вернуть часть оплаты").count(),0);
  await page.goto(story(order+"--operator"));
  await select(page,"Цена услуги","Процент");
  await select(page,"База расчёта","Сумма зачисления");
  await page.getByLabel("Ставка, %").fill("-1");
  await button(page,"Опубликовать условия").click();
  await textIncludes(page.getByRole("alert"),"Проверьте ставку");
  await page.getByLabel("Ставка, %").fill("1,5");
  await button(page,"Опубликовать условия").click();
  await page.getByText("Версия 2 · 1,5 %",{exact:true}).waitFor();
  await page.screenshot({path:out+"/operator-"+width+".png",fullPage:true});
}

try {
  for (const width of [1150,390]) {
    const page = await browser.newPage({viewport:{width,height:width===390?844:900},locale:"ru-RU"});
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(120000);
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    try {
      await startFromProfile(page,width);
      await accountFlow(page,width);
      await extraStates(page);
      await settlements(page,width);
      assert.deepEqual(errors,[]);
      console.log("PASS Studio account, transfer, FX, retry, checkout, refund and operator at",width);
    } catch (error) {
      await page.screenshot({path:out+"/failure-"+width+".png",fullPage:true}).catch(()=>{});
      const accessibility = await page.locator("body").ariaSnapshot().catch(String);
      await writeFile(out+"/failure-"+width+".yaml",accessibility);
      console.error("Focused control", await page.evaluate(() => {
        const el = document.activeElement;
        return el && {
          role: el.getAttribute("role") || el.tagName,
          label: el.getAttribute("aria-label"),
          text: el.textContent?.trim().slice(0,200),
        };
      }).catch(String));
      console.error("Studio errors",errors);
      throw error;
    } finally {await page.close();}
  }
} finally {
  await writeFile(out+"/measurements.json",JSON.stringify(metrics,null,2));
  await browser.close();
}
