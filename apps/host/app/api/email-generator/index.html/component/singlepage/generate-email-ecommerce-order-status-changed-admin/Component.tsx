import { orderStatusLabel } from "@sps/ecommerce/models/order/sdk/model";
import { internationalization } from "@sps/shared-configuration";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import {
  ADMIN_BASE_PATH,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from "react-email";
import type { IComponentPropsExtended } from "./interface";

const copy = {
  ru: {
    title: "Статус заказа изменился",
    amount: "Сумма заказа",
    orderId: "Номер заказа",
    items: "Позиции заказа",
    item: "Позиция заказа",
    comment: "Комментарий к заказу",
    open: "Открыть заказы в админке",
  },
  en: {
    title: "Order status changed",
    amount: "Order total",
    orderId: "Order ID",
    items: "Order items",
    item: "Order item",
    comment: "Order comment",
    open: "Open orders in admin",
  },
};

export function Component({
  data,
  language,
  template,
}: IComponentPropsExtended) {
  const defaultLanguage = internationalization.defaultLanguage.code;
  const requestedLanguage = (language ?? defaultLanguage).toLowerCase();
  const locale = requestedLanguage.split("-")[0] === "ru" ? "ru" : "en";
  const labels = copy[locale];
  const { order } = data.ecommerce;
  const title = template.title?.trim() || labels.title;
  const content = template.content?.trim();
  const status = orderStatusLabel(order.status, locale);
  const comment = order.comment?.trim() || data.comment?.trim();
  const currency =
    order.ordersToBillingModuleCurrencies[0]?.billingModuleCurrency;
  const checkout = order.checkoutAttributesByCurrency;
  const amount = currency?.symbol
    ? formatCurrencyAmount(checkout.exactAmount ?? checkout.amount, locale) +
      "\u00a0" +
      currency.symbol
    : undefined;
  const adminUrl = new URL(
    `/${locale}${ADMIN_BASE_PATH}/ecommerce/order`,
    NEXT_PUBLIC_HOST_SERVICE_URL,
  );
  return (
    <Tailwind>
      <Head>
        <title>{title}</title>
      </Head>
      <Preview>{status}</Preview>
      <Body lang={locale} className="m-0 bg-[#f4f6f8] font-sans text-[#18232a]">
        <Section>
          <Row>
            <Column className="px-[12px] py-[36px]">
              <Container className="mx-auto w-full max-w-[548px]">
                <Text className="m-0 mb-[18px] text-[20px] font-bold leading-[26px] tracking-[-0.7px] text-[#18232a]">
                  SinglePageStartup
                </Text>
                <Section className="rounded-[20px] border border-solid border-[#dce2e6] bg-white">
                  <Row>
                    <Column className="px-[22px] py-[28px] sm:px-[34px] sm:py-[34px]">
                      <Heading className="m-0 mb-[20px] text-[26px] font-bold leading-[32px] tracking-[-0.7px] text-[#18232a] sm:text-[30px] sm:leading-[36px]">
                        {title}
                      </Heading>
                      {content && (
                        <Text className="m-0 mb-[20px] whitespace-pre-line break-words text-[15px] leading-[23px] text-[#485861]">
                          {content}
                        </Text>
                      )}

                      <Section className="rounded-[16px] bg-[#18232a] text-white">
                        <Row>
                          <Column className="px-[18px] py-[20px] sm:px-[24px] sm:py-[24px]">
                            <Text className="m-0 text-[15px] font-semibold leading-[22px] text-[#bfef61]">
                              {status}
                            </Text>
                            {amount && (
                              <>
                                <Text className="m-0 mt-[12px] text-[13px] leading-[20px] text-[#d0dce2]">
                                  {labels.amount}
                                </Text>
                                <Text className="m-0 break-words text-[32px] font-bold leading-[39px]">
                                  {amount}
                                </Text>
                              </>
                            )}
                          </Column>
                        </Row>
                      </Section>

                      <Text className="m-0 mt-[22px] text-[13px] leading-[20px] text-[#53636d]">
                        {labels.orderId}
                      </Text>
                      <Text className="m-0 break-all text-[14px] font-medium leading-[22px]">
                        {order.id}
                      </Text>

                      {order.ordersToProducts.length > 0 && (
                        <Section className="mt-[20px] border-0 border-t border-solid border-[#dce2e6]">
                          <Heading
                            as="h2"
                            className="m-0 mt-[14px] text-[16px] font-bold leading-[24px]"
                          >
                            {labels.items}
                          </Heading>
                          {order.ordersToProducts.map(({ id, product }) => (
                            <Text
                              key={id}
                              className="m-0 mt-[6px] break-words text-[15px] leading-[22px]"
                            >
                              {product.title?.[requestedLanguage] ||
                                product.title?.[locale] ||
                                product.title?.[defaultLanguage] ||
                                Object.values(product.title ?? {}).find(
                                  (value) => value.trim(),
                                ) ||
                                product.slug ||
                                labels.item}
                            </Text>
                          ))}
                        </Section>
                      )}

                      {comment && (
                        <Section className="mt-[20px] border-0 border-t border-solid border-[#dce2e6]">
                          <Heading
                            as="h2"
                            className="m-0 mt-[14px] text-[16px] font-bold leading-[24px]"
                          >
                            {labels.comment}
                          </Heading>
                          <Text className="m-0 mt-[6px] whitespace-pre-line break-words text-[15px] leading-[22px] text-[#485861]">
                            {comment}
                          </Text>
                        </Section>
                      )}

                      <Button
                        href={adminUrl.href}
                        className="mt-[24px] rounded-[10px] bg-[#bfef61] px-[16px] py-[12px] text-[15px] font-semibold leading-[21px] text-[#18232a]"
                      >
                        {labels.open}
                      </Button>
                    </Column>
                  </Row>
                </Section>
              </Container>
            </Column>
          </Row>
        </Section>
      </Body>
    </Tailwind>
  );
}
