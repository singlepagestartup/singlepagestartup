interface IContentSignals {
  search: boolean | null;
  aiInput: boolean | null;
  aiTrain: boolean | null;
}

export const contentSignals: IContentSignals = {
  search: true,
  aiInput: true,
  aiTrain: true,
};
