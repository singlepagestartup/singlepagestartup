"use client";

import { createContext, useContext, useState } from "react";
import type { IRecordCreation, IRecordCreationProps } from "./interface";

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
