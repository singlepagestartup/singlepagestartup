import { Component as RbacModuleSubject } from "./Preview/components/rbac/subject/index";
import { Component as HostModuleLayout } from "./Preview/components/host/layout/index";
import { Component as EcommerceModuleOrder } from "./Preview/components/ecommerce/order/index";

import { AccountProvider } from "./Preview/components/rbac/subject/singlepage/account/Account";
import { aiChatAccount } from "../../../../utils/products/ai-chat-account-fixture";

const pageContent = {
  "sections": {
    "hero": {
      "title": "Пополнение счёта",
      "paragraphs": [
        "Для работы с агентами пополните счёт в рублях, затем обменяйте нужную сумму на доллары."
      ],
      "items": [],
      "links": []
    },
    "deposit": {
      "title": "Зачисление рублей",
      "paragraphs": [
        "Выберите свой счёт и укажите сумму пополнения в рублях. После подтверждения оплаты банком эта сумма появится в остатке RUB."
      ],
      "items": [],
      "links": []
    },
    "exchange": {
      "title": "Обмен RUB на USD",
      "paragraphs": [
        "Откройте мультивалютный счёт и выберите покупку USD. Перед подтверждением банк покажет курс, комиссию, сколько рублей спишется и сколько долларов поступит."
      ],
      "items": [],
      "links": []
    },
    "work": {
      "title": "Оплата работы агента",
      "paragraphs": [
        "Тариф указан при оформлении услуги. После заказа опишите задачу в чате. Оплата спишется с вашего счёта в USD по фактическому расходу модели. Магазин перечисляет агенту стоимость работы модели и оставляет себе согласованную наценку. Например, при расходе 0,12 USD и наценке 20% клиент платит 0,144 USD, из них 0,024 USD остаётся магазину."
      ],
      "items": [],
      "links": []
    }
  },
  "labels": {
    "wallet": "Открыть счета и обмен",
    "wallet-href": "/rbac/subjects/wallets",
    "services": "Каталог агентов",
    "services-href": "/framework/services"
  }
};

export default function Tokens({ text }: { text?: string } = {}) {
  return (
    <AccountProvider account={aiChatAccount}>
      <HostModuleLayout
        variant="ai-chat-dashboard"
        page="tokens"
        subjectAccount={({ onNavigate }) => (
          <RbacModuleSubject
            variant="account"
            page="tokens"
            onNavigate={onNavigate}
          />
        )}
      >
        <EcommerceModuleOrder
          variant="checkout-tokens-ai-chat"
          copy={pageContent}
        />
      </HostModuleLayout>
    </AccountProvider>
  );
}
