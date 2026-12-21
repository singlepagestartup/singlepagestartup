"use client";

import "client-only";
import { selectInputVariant } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/variants";
import { Component as SinglepageSelectInput } from "./src/lib/singlepage/admin-v2/select-input/client";
import { variants as startupVariants } from "./src/lib/startup/variants";

export const Component = selectInputVariant(
  SinglepageSelectInput,
  startupVariants,
);
