"use client";

import { createContext, useContext, useState } from "react";
import type { IRecordCreation, IRecordCreationProps } from "./interface";

const PublicReadPermissionContext = createContext<
  ((record: { route: string; id: string }) => Promise<void>) | null
>(null);
export const PublicReadPermissionProvider =
  PublicReadPermissionContext.Provider;

export function usePublicReadPermission() {
  return useContext(PublicReadPermissionContext);
}

const RecordCreation = createContext<IRecordCreation | null>(null);

export function useRecordCreation() {
  return useContext(RecordCreation);
}

export function RecordCreationProvider(props: IRecordCreationProps) {
  const [publicRead, setPublicRead] = useState(props.defaultPublicRead ?? true);
  const route = props.route;
  return (
    <RecordCreation.Provider
      value={route ? { route, publicRead, setPublicRead } : null}
    >
      {props.children}
    </RecordCreation.Provider>
  );
}
