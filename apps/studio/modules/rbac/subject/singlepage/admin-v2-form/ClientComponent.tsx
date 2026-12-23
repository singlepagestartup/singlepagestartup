"use client";

import { useState } from "react";
import { FormRelations } from "@sps/shared-frontend-components";
import { ChevronRight } from "lucide-react";
import {
  Button,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sps/shared-ui-shadcn";
import type { IComponentPropsExtended } from "./interface";

export function Component({ subject, variant }: IComponentPropsExtended) {
  const { id } = subject;
  const [selectedId, setSelectedId] = useState<string>();
  const links = [
    {
      id: "identities",
      title: "Identities",
      name: "Identity",
      model: "identity",
      value: subject.email,
      record: subject.identityId,
      attribute: "Provider",
      detail: "email_and_password",
    },
    {
      id: "roles",
      title: "Roles",
      name: "Role",
      model: "role",
      value: subject.role,
      record: subject.roleId,
      attribute: "Slug",
      detail: subject.role.toLowerCase(),
    },
  ];
  const selected = links.find((link) => link.record === selectedId);
  return (
    <section
      className="flex h-full min-h-0 w-full flex-col bg-slate-50 text-foreground"
      data-module="rbac"
      data-model="subject"
      data-id={id}
      data-variant={variant}
    >
      <header className="border-b border-border bg-white px-6 pb-4 pt-6">
        <h2 className="text-3xl font-bold tracking-tight">Subject</h2>
        <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
          {id}
        </p>
      </header>
      <div className="flex-1 overflow-y-auto p-6">
        <FormRelations
          id={id}
          name="subject"
          module="rbac"
          language="en"
          sections={links.map((link) => ({
            id: link.id,
            title: link.title,
            content: (
              <div className="@container overflow-hidden rounded-lg border border-border bg-white">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border">
                      <TableHead>{link.name}</TableHead>
                      <TableHead className="hidden @sm:table-cell">
                        {link.attribute}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow className="border-border">
                      <TableCell>
                        <Button
                          type="button"
                          className="h-auto w-auto max-w-full gap-1 px-1 text-sm"
                          variant="ghost"
                          onClick={() => setSelectedId(link.record)}
                        >
                          <span className="truncate">{link.value}</span>
                          <ChevronRight aria-hidden="true" size={14} />
                        </Button>
                        <div className="mt-1 px-1 text-xs text-muted-foreground @sm:hidden">
                          {link.attribute} · {link.detail}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs @sm:table-cell">
                        {link.detail}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            ),
          }))}
        >
          <dl className="grid gap-2 text-sm">
            <dt className="font-medium">ID</dt>
            <dd className="break-all font-mono text-xs">{id}</dd>
            <dt className="font-medium">Variant</dt>
            <dd>default</dd>
          </dl>
        </FormRelations>
      </div>
      {selected && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open) setSelectedId(undefined);
          }}
        >
          <SheetContent
            side="right"
            className="w-full border-border bg-slate-50 p-0 text-foreground sm:max-w-3xl"
            data-module="rbac"
            data-model={selected.model}
            data-id={selected.record}
            data-variant="admin-v2-form"
            overlayClassName="bg-foreground/15"
          >
            <div className="border-b border-border bg-white px-6 py-4">
              <Button
                type="button"
                variant="ghost"
                className="h-7 w-auto px-1 text-xs text-muted-foreground"
                onClick={() => setSelectedId(undefined)}
              >
                Subject
              </Button>
              <ChevronRight className="mx-1 inline size-3" />
              {selected.name}
            </div>
            <header className="border-b border-border bg-white px-6 pb-4 pt-6">
              <SheetTitle className="text-3xl font-bold tracking-tight">
                {selected.name}
              </SheetTitle>
              <SheetDescription className="mt-2 break-all font-mono text-xs">
                {selected.record}
              </SheetDescription>
            </header>
            <dl className="grid gap-2 p-6 text-sm">
              <dt className="font-medium">{selected.name}</dt>
              <dd>{selected.value}</dd>
              <dt className="font-medium">{selected.attribute}</dt>
              <dd>{selected.detail}</dd>
            </dl>
          </SheetContent>
        </Sheet>
      )}
    </section>
  );
}
