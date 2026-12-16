/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Component } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

const mockRequest = jest.fn();
const mockVerify = jest.fn();

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    identityChangeEmailRequest: () => ({ mutateAsync: mockRequest }),
    identityChangeEmailVerify: () => ({ mutateAsync: mockVerify }),
  },
}));
jest.mock("@sps/ui-adapter", () => ({
  Icon: () => null,
}));

it("uses the form language to send and resend codes to both email addresses", async () => {
  mockRequest.mockResolvedValue({ challengeId: "challenge" });
  mockVerify.mockResolvedValue({
    stage: "current-verified",
    verificationId: "verified-current",
  });
  const identity = {
    id: "identity",
    email: "current@example.com",
  } as IComponentPropsExtended["identity"];
  render(
    <Component
      data={{ id: "owner" } as IComponentPropsExtended["data"]}
      identity={identity}
      isServer={false}
      language="ru"
      variant="me-identity-change-email"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Изменить почту" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Отправить код подтверждения" }),
  );
  const code = (await screen.findByLabelText(
    "Код подтверждения",
  )) as HTMLInputElement;
  fireEvent.click(
    screen.getByRole("button", { name: "Отправить код ещё раз" }),
  );
  await waitFor(() => {
    expect(mockRequest.mock.calls).toEqual([
      [{ id: "owner", identityId: "identity", data: { language: "ru" } }],
      [{ id: "owner", identityId: "identity", data: { language: "ru" } }],
    ]);
  });
  fireEvent.change(code, { target: { value: "031502" } });
  fireEvent.submit(code.form!);

  const email = await screen.findByLabelText("Новая почта");
  fireEvent.change(email, { target: { value: "new@example.com" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Подтвердите новую почту" }),
  );
  await screen.findByLabelText("Код подтверждения");
  fireEvent.click(
    screen.getByRole("button", { name: "Отправить код ещё раз" }),
  );
  const newAddress = {
    id: "owner",
    identityId: "identity",
    data: {
      email: "new@example.com",
      verificationId: "verified-current",
      language: "ru",
    },
  };
  await waitFor(() => {
    expect(mockRequest.mock.calls.slice(2)).toEqual([
      [newAddress],
      [newAddress],
    ]);
  });
});
