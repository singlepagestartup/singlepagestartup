import { languages as startupLanguages, defaultLanguageCode } from "./startup";

const singlepageLanguages = [
  {
    title: "Russian",
    code: "ru",
  },
  {
    title: "English",
    code: "en",
  },
];

const languages: typeof singlepageLanguages = Array.from(
  new Map(
    [...singlepageLanguages, ...startupLanguages].map((language) => [
      language.code,
      language,
    ]),
  ).values(),
);

export const configuration = {
  languages,
  defaultLanguage:
    languages.find(({ code }) => code === defaultLanguageCode) ?? languages[0],
};

type TDictionary = Readonly<Record<string, Readonly<Record<string, string>>>>;

export function translate(
  singlepage: TDictionary,
  startup: TDictionary,
  language: string,
  key: string,
) {
  for (const locale of [
    language,
    language.split("-")[0],
    configuration.defaultLanguage.code,
    "en",
  ]) {
    for (const dictionaries of [startup, singlepage]) {
      const dictionary = dictionaries[locale];
      if (dictionary && Object.hasOwn(dictionary, key)) {
        return dictionary[key];
      }
    }
  }
  return "";
}
