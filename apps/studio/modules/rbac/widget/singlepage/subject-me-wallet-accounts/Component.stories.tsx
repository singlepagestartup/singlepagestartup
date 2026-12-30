import type { Meta, StoryObj } from "@storybook/react";
import type { ComponentProps } from "react";
import { Component as Widget } from "../..";
const meta = {
  title: "Modules/RBAC/Widget/Singlepage/subject-me-wallet-accounts",
  id: "modules-rbac-models-widget-singlepage-subject-me-wallet-accounts",
  component: Widget,
  args: { variant: "subject-me-wallet-accounts" },
  parameters: { layout: "fullscreen" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Widget>,
    { variant: "subject-me-wallet-accounts" }
  >
>;

export default meta;
export const Default: StoryObj<typeof meta> = { name: "Обзор счёта" };

export const BidOnly: StoryObj<typeof meta> = {
  name: "Банк покупает только USD",
  args: { scenario: "bid-only" },
};
export const LostResponse: StoryObj<typeof meta> = {
  name: "Потерянный ответ на подтверждение",
  args: { scenario: "lost-response" },
};

export const FirstOwner: StoryObj<typeof meta> = {
  name: "Счёт магазина · Анна К.",
  args: { scenario: "first-owner" },
};

export const SecondOwner: StoryObj<typeof meta> = {
  name: "Счёт магазина · Борис К.",
  args: { scenario: "second-owner" },
};

export const AccessRevoked: StoryObj<typeof meta> = {
  name: "Отзыв доступа во время перевода",
  args: { scenario: "access-revoked" },
};

export const AccessDenied: StoryObj<typeof meta> = {
  name: "Доступ к счёту закрыт",
  args: { scenario: "access-denied" },
};

export const HistoryOnly: StoryObj<typeof meta> = {
  name: "История без подтверждения переводов",
  args: { scenario: "history-only" },
};
export const List: StoryObj<typeof meta> = { args: { view: "list" } };
export const NoBank: StoryObj<typeof meta> = { args: { view: "no-bank" } };
export const Empty: StoryObj<typeof meta> = { args: { empty: true } };
export const English: StoryObj<typeof meta> = { args: { language: "en" } };
