type TSelectInputVariant<T, Startup extends object> = Startup extends {
  "admin-v2-select-input": infer Override;
}
  ? Override
  : T;

export function selectInputVariant<T, Startup extends object>(
  singlepage: T,
  startup: Startup,
): TSelectInputVariant<T, Startup> {
  const variants = {
    ...{ "admin-v2-select-input": singlepage },
    ...startup,
  };

  return variants["admin-v2-select-input"] as TSelectInputVariant<T, Startup>;
}
