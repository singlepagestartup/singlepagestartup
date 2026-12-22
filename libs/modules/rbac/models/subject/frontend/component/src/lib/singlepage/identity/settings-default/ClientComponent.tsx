"use client";

import { internationalization } from "@sps/shared-configuration";
import { Button } from "@sps/shared-ui-shadcn";
import type {
  IClientComponentProps,
  IComponentPropsExtended,
} from "./interface";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import type { IModel as IIdentity } from "@sps/rbac/models/identity/sdk/model";
import { memo } from "react";
import { Component as ChangePassword } from "./actions/ChangePassword";
import { Component as ChangeEmail } from "./actions/ChangeEmail";
import { LinkSignInMethods } from "./actions/LinkSignInMethods";

export function Component(props: IClientComponentProps) {
  const language = props.language || internationalization.defaultLanguage.code;
  const ru = language === "ru";
  const methods = props.methods;

  if (methods.isPending) {
    return (
      <p role="status">
        {ru ? "Загрузка способов входа…" : "Loading sign-in methods…"}
      </p>
    );
  }
  if (methods.isError) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p>
          {ru
            ? "Не удалось загрузить способы входа."
            : "Couldn't load your sign-in methods."}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void methods.refetch()}
        >
          {ru ? "Повторить" : "Try again"}
        </Button>
      </div>
    );
  }

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className="grid gap-4"
    >
      {(methods.data ?? []).map((identity) => (
        <SignInMethod
          key={identity.id}
          language={language}
          subject={props.data}
          identity={identity}
        />
      ))}
      <LinkSignInMethods
        subjectId={props.data.id}
        identities={methods.data ?? []}
        language={language}
        onChanged={() => void methods.refetch()}
      />
    </div>
  );
}

interface ISignInMethodProps {
  language: string;
  subject: IComponentPropsExtended["data"];
  identity: IIdentity;
}

const SignInMethod = memo(function SignInMethod({
  language,
  subject,
  identity,
}: ISignInMethodProps) {
  return (
    <Identity
      language={language}
      isServer={false}
      variant="settings-item-default"
      dataSource="props"
      data={identity}
      actions={
        identity.provider === "email_and_password" ? (
          <>
            <ChangeEmail
              language={language}
              isServer={false}
              variant="identity-settings-default"
              data={subject}
              identity={identity}
            />
            <ChangePassword
              language={language}
              isServer={false}
              variant="identity-settings-default"
              data={subject}
              identity={identity}
            />
          </>
        ) : undefined
      }
    />
  );
});
