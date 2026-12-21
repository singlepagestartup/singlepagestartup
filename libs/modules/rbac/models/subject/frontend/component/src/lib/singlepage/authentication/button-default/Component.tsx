import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { Component as SubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import { Component as LogoutButton } from "../logout-button-default";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@sps/shared-ui-shadcn";
import Link from "next/link";
import { Component as Role } from "@sps/rbac/models/role/frontend/component";

export function Component(props: IComponentPropsExtended) {
  const prefix = props.language ? `/${props.language}` : "";
  const ru = props.language === "ru";
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild={true}>
          <Button variant="outline">
            <SubjectsToIdentities
              language={props.language}
              isServer={props.isServer}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "variant",
                        method: "notInArray",
                        value: [...providerIdentityRelationVariants],
                      },
                      {
                        column: "subjectId",
                        method: "eq",
                        value: props.data.id,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data }) => {
                return data?.map((subjectToIdentity) => {
                  return (
                    <Identity
                      language={props.language}
                      key={subjectToIdentity.id}
                      variant="find"
                      apiProps={{
                        params: {
                          filters: {
                            and: [
                              {
                                column: "id",
                                method: "eq",
                                value: subjectToIdentity.identityId,
                              },
                            ],
                          },
                        },
                      }}
                      isServer={props.isServer}
                    >
                      {({ data }) => {
                        return data?.map((identity) => {
                          return (
                            <span
                              key={identity.id}
                              data-module="rbac"
                              data-relation="subjects-to-identities"
                              data-id={subjectToIdentity.id}
                              data-variant={subjectToIdentity.variant}
                            >
                              <span
                                data-module="rbac"
                                data-model="identity"
                                data-id={identity.id}
                                data-variant={identity.variant}
                              >
                                {identity.email}
                              </span>
                            </span>
                          );
                        });
                      }}
                    </Identity>
                  );
                });
              }}
            </SubjectsToIdentities>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="space-y-2">
          <DropdownMenuLabel>
            <SubjectsToRoles
              language={props.language}
              isServer={props.isServer}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "subjectId",
                        method: "eq",
                        value: props.data.id,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data }) => {
                return data?.map((subjectToRole) => {
                  return (
                    <Role
                      language={props.language}
                      key={subjectToRole.id}
                      isServer={props.isServer}
                      variant="find"
                      apiProps={{
                        params: {
                          filters: {
                            and: [
                              {
                                column: "id",
                                method: "eq",
                                value: subjectToRole.roleId,
                              },
                            ],
                          },
                        },
                      }}
                    >
                      {({ data }) => {
                        return data?.map((role) => {
                          return (
                            <div
                              key={role.id}
                              data-module="rbac"
                              data-relation="subjects-to-roles"
                              data-id={subjectToRole.id}
                              data-variant={subjectToRole.variant}
                              className="contents"
                            >
                              <Role
                                language={props.language}
                                isServer={props.isServer}
                                variant="default"
                                data={role}
                              />
                            </div>
                          );
                        });
                      }}
                    </Role>
                  );
                });
              }}
            </SubjectsToRoles>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={`${prefix}/rbac/subjects/settings`}>
              {ru ? "Настройки" : "Settings"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`${prefix}/rbac/subjects/orders`}>
              {ru ? "Заказы" : "Orders"}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`${prefix}/social/chats`}>{ru ? "Чаты" : "Chats"}</Link>
          </DropdownMenuItem>
          <LogoutButton
            language={props.language}
            isServer={props.isServer}
            variant="authentication-logout-button-default"
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
