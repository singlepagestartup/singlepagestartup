"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";

export interface IRelationSection {
  id: string;
  title: string;
  content: ReactNode;
}

export interface IRelationScope {
  module: string;
  name: string;
  id: string;
  language: string;
}

type ResolveRelations = (
  scope: IRelationScope,
  configured: readonly IRelationSection[],
) => readonly IRelationSection[];

const standaloneRelations: ResolveRelations = (_scope, configured) =>
  configured;
export const AdminRelationsContext = createContext(standaloneRelations);
export const AdminRelationTabTitle = createContext<string | undefined>(
  undefined,
);

function RelationTabs({ sections }: { sections: readonly IRelationSection[] }) {
  const [selected, setSelected] = useState(sections[0]?.id);
  const active = sections.find(({ id }) => id === selected) ?? sections[0];
  if (!active) return null;

  return (
    <Tabs value={active.id} onValueChange={setSelected} className="space-y-4">
      <TabsList
        aria-label="Relations"
        className="h-auto max-w-full flex-wrap justify-start rounded-md border border-slate-300 bg-slate-100 p-1"
      >
        {sections.map(({ id, title }) => (
          <TabsTrigger
            key={id}
            value={id}
            className="w-auto rounded px-4 py-2 text-base data-[state=active]:bg-white"
          >
            {title}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent
        key={active.id}
        value={active.id}
        className="mt-0 rounded-xl border border-slate-300 bg-slate-100 p-5"
      >
        <AdminRelationTabTitle.Provider value={active.title}>
          {active.content}
        </AdminRelationTabTitle.Provider>
      </TabsContent>
    </Tabs>
  );
}

export function AdditionalRelations({
  sections = [],
  standaloneSections = [],
  ...scope
}: IRelationScope & {
  sections?: readonly IRelationSection[];
  /** A standalone model supplies these tables when Host has no relation registry. */
  standaloneSections?: readonly IRelationSection[];
}) {
  const resolve = useContext(AdminRelationsContext);
  const configured =
    resolve === standaloneRelations
      ? [...sections, ...standaloneSections]
      : sections;
  const available = scope.id ? resolve(scope, configured) : [];
  if (!available.length) return null;

  return (
    <section aria-label="Relations" className="space-y-3">
      <h2 className="text-xl font-semibold">Relations</h2>
      <RelationTabs key={scope.id} sections={available} />
    </section>
  );
}

export function FormRelations({
  children,
  sections = [],
  standaloneSections = [],
  ...scope
}: IRelationScope & {
  children?: ReactNode;
  standaloneSections?: readonly IRelationSection[];
  sections?: readonly IRelationSection[];
}) {
  const resolve = useContext(AdminRelationsContext);
  const configured =
    resolve === standaloneRelations
      ? [...sections, ...standaloneSections]
      : sections;
  const available = scope.id ? resolve(scope, configured) : [];
  if (!available.length) return children;

  return (
    <Tabs defaultValue="details" key={scope.id} className="-mt-6">
      <div className="-mx-6 border-b border-border bg-slate-50 px-6 py-4">
        <TabsList
          aria-label="Record"
          className="h-auto w-fit justify-start rounded-md border border-slate-300 bg-slate-100 p-1"
        >
          <TabsTrigger
            value="details"
            className="rounded px-4 py-2 text-base data-[state=active]:bg-white"
          >
            Details
          </TabsTrigger>
          <TabsTrigger
            value="relations"
            className="rounded px-4 py-2 text-base data-[state=active]:bg-white"
          >
            Relations{" "}
            <span className="ml-2 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-sm">
              {available.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="details" className="mt-0 pt-6">
        {children}
      </TabsContent>
      <TabsContent value="relations" className="mt-0 pt-6">
        <RelationTabs sections={available} />
      </TabsContent>
    </Tabs>
  );
}
