import {
  Body,
  Container,
  Head,
  Preview,
  Section,
  Tailwind,
  Text,
} from "react-email";
import type { IComponentPropsExtended, IMessageProps } from "./interface";

const introductions = {
  ru: {
    registration:
      "Введите код на странице регистрации, чтобы подтвердить адрес почты и создать аккаунт.",
    "add-password":
      "Введите код в настройках аккаунта, чтобы добавить вход с паролем.",
    "email-change":
      "Введите код в настройках аккаунта, чтобы подтвердить адрес почты.",
  },
  en: {
    registration:
      "Enter this code on the registration page to verify your email address and create your account.",
    "add-password":
      "Enter this code in your account settings to add password sign-in.",
    "email-change":
      "Enter this code in your account settings to verify your email address.",
  },
};

export function Component({
  data,
  template,
  language,
  Message = StandardMessage,
}: IComponentPropsExtended) {
  const ru = language?.split("-")[0].toLowerCase() === "ru";
  const { code, purpose, expiresInMinutes } = data;
  const content =
    template.content?.trim() || introductions[ru ? "ru" : "en"][purpose];
  const codeInContent = content.match(/[0-9]+/g)?.includes(code) ?? false;
  const minutes = expiresInMinutes === 1 ? "minute" : "minutes";
  const expiry = ru
    ? `Код действует ${expiresInMinutes} мин.`
    : `This code expires in ${expiresInMinutes} ${minutes}.`;

  const paragraphs = content
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph, paragraphIndex) => (
      <Text
        key={paragraphIndex}
        className="m-0 mb-[16px] text-[16px] leading-[24px]"
      >
        {paragraph.split(/\r?\n/).map((line, lineIndex) => (
          <span key={lineIndex}>
            {lineIndex > 0 && <br />}
            {line}
          </span>
        ))}
      </Text>
    ));
  return (
    <Tailwind>
      <Head>{template.title && <title>{template.title}</title>}</Head>
      <Preview>{expiry}</Preview>
      <Message
        title={template.title}
        content={paragraphs}
        code={codeInContent ? null : code}
        codeLabel={ru ? "Одноразовый код" : "One-time code"}
        expiry={expiry}
        notice={
          ru
            ? "Если вы не запрашивали код, проигнорируйте это письмо."
            : "If you didn’t request this code, you can ignore this email."
        }
      />
    </Tailwind>
  );
}

function StandardMessage({
  content,
  code,
  codeLabel,
  expiry,
  notice,
}: IMessageProps) {
  return (
    <Body className="m-0 bg-[#f5f6f7] px-[16px] py-[32px] font-sans text-[#182329]">
      <Container className="mx-auto max-w-[560px] rounded-[16px] border border-solid border-[#e4e7e9] bg-white px-[24px] py-[28px]">
        {content}
        {code && (
          <Section className="rounded-[12px] border border-solid border-[#efdf9b] bg-[#fff9df] px-[12px] py-[16px] text-center">
            <Text className="m-0 mb-[4px] text-[14px] leading-[20px] text-[#584912]">
              {codeLabel}
            </Text>
            <Text
              dir="ltr"
              className="m-0 font-mono text-[32px] font-bold leading-[40px] tracking-[0.2em]"
            >
              {code}
            </Text>
          </Section>
        )}
        <Text className="m-0 mt-[16px] text-[15px] leading-[24px]">
          {expiry}
        </Text>
        <Text className="m-0 mt-[12px] text-[14px] leading-[22px] text-[#52616a]">
          {notice}
        </Text>
      </Container>
    </Body>
  );
}
