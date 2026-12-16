import {
  Body,
  Column,
  Container,
  Heading,
  Row,
  Section,
  Text,
} from "react-email";
import type { IMessageProps } from "../email-verification-code/interface";

// The five rows of the brand's pixel S stay visible with remote images disabled.
function Wordmark() {
  const pixels = ["00110", "01001", "01110", "10010", "01100"];
  return (
    <table
      role="presentation"
      cellPadding="0"
      cellSpacing="0"
      className="mx-auto"
    >
      <tbody>
        <tr>
          <td
            aria-hidden="true"
            className="rounded-[10px] bg-[#111111] p-[5px]"
          >
            <table role="presentation" cellPadding="0" cellSpacing="0">
              <tbody>
                {pixels.map((row) => (
                  <tr key={row}>
                    {row.split("").map((pixel, index) => (
                      <td
                        key={index}
                        height="5"
                        width="5"
                        className={pixel === "1" ? "bg-white" : "bg-[#111111]"}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </td>
          <td className="pl-[10px] text-[20px] font-bold leading-[26px] tracking-[-0.7px] text-[#18232a]">
            SinglePageStartup
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function Component({
  title,
  content,
  code,
  codeLabel,
  expiry,
  notice,
}: IMessageProps) {
  return (
    <Body className="m-0 bg-[#f4f6f8] font-sans text-[#18232a]">
      <Section>
        <Row>
          <Column className="px-[12px] py-[36px]">
            <Container className="mx-auto w-full max-w-[548px]">
              <Wordmark />
              <Section className="mt-[26px] rounded-[20px] border border-solid border-[#dce2e6] bg-white">
                <Row>
                  <Column className="px-[24px] py-[30px] sm:px-[36px] sm:py-[36px]">
                    <Section className="m-0 mb-[18px] h-[4px] w-[48px] rounded-full bg-[#bfef61]">
                      <Row>
                        <Column height="4" />
                      </Row>
                    </Section>
                    {title && (
                      <Heading className="m-0 mb-[12px] text-[26px] font-bold leading-[32px] tracking-[-0.7px] text-[#18232a] sm:text-[30px] sm:leading-[36px]">
                        {title}
                      </Heading>
                    )}
                    <Section className="text-[#485861]">{content}</Section>
                    {code && (
                      <Section className="mt-[8px] rounded-[16px] bg-[#18232a] text-center">
                        <Row>
                          <Column className="px-[8px] py-[22px]">
                            <Text className="m-0 mb-[6px] text-[14px] font-medium leading-[20px] text-white">
                              {codeLabel}
                            </Text>
                            <Text
                              dir="ltr"
                              className="m-0 pl-[0.14em] font-mono text-[36px] font-bold leading-[48px] tracking-[0.14em] text-[#bfef61] sm:text-[44px] sm:leading-[54px]"
                            >
                              {code}
                            </Text>
                          </Column>
                        </Row>
                      </Section>
                    )}
                    <Text className="m-0 mt-[16px] text-center text-[15px] leading-[22px] text-[#485861]">
                      {expiry}
                    </Text>
                  </Column>
                </Row>
              </Section>
              <Text className="mx-auto mb-0 mt-[20px] max-w-[336px] px-[12px] text-center text-[14px] leading-[21px] text-[#5b6870]">
                {notice}
              </Text>
            </Container>
          </Column>
        </Row>
      </Section>
    </Body>
  );
}
