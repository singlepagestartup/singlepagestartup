"use client";

import { internationalization } from "@sps/shared-configuration";
import { Badge, Button } from "@sps/shared-ui-shadcn";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type { IComponentPropsExtended } from "./interface";
import { Component as ChangePassword } from "./actions/ChangePassword";
import { Component as ChangeEmail } from "./actions/ChangeEmail";
import { LinkSignInMethods } from "./actions/LinkSignInMethods";

export function Component(props: IComponentPropsExtended) {
  const language = props.language || internationalization.defaultLanguage.code;
  const ru = language === "ru";
  const methods = api.identityFind({
    id: props.data.id,
    options: {
      ...props.apiProps?.options,
      next: { ...props.apiProps?.options?.next },
    },
    reactQueryOptions: { retry: false },
  });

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
        <div
          key={identity.id}
          data-module="rbac"
          data-model="identity"
          data-id={identity.id}
          data-variant={props.variant}
          className="grid min-w-0 items-center gap-3 md:grid-cols-[auto_1fr_auto]"
        >
          <Badge className="w-fit" variant="outline">
            {identity.provider === "email_and_password"
              ? ru
                ? "Почта и пароль"
                : "Email and password"
              : identity.provider === "oauth_google"
                ? "Google"
                : identity.provider === "ethereum_virtual_machine"
                  ? "EVM"
                  : identity.provider}
          </Badge>
          <p className="min-w-0 break-all text-sm font-medium">
            {identity.email}
          </p>
          <div className="flex flex-wrap gap-2">
            {identity.provider === "email_and_password" && (
              <>
                <ChangeEmail {...props} identity={identity} />
                <ChangePassword {...props} identity={identity} />
              </>
            )}
          </div>
        </div>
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
