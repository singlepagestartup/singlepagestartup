import { useEffect, useState } from "react";
import { SeoFields, type Seo } from "../../../../shared/SeoFields";
import { MetadataEditor } from "../../../../shared/metadata-editor";
import { Text, slugify, s } from "../../../../shared/store-fields";
import type { Offer } from "../../../store/shared/catalog";

export function OfferSeo({
  en,
  item,
  patch,
  validate,
}: {
  en: boolean;
  item: Offer;
  patch: (change: Partial<Offer>) => void;
  validate: (valid: boolean) => void;
}) {
  const lang = en ? "en" : "ru";
  const [coverSrc, setCoverSrc] = useState<string>();
  const { seo = {}, ...other } = item.metadata;
  const [words, setWords] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!item.seoCover) {
      setCoverSrc(undefined);
      return;
    }
    const src = URL.createObjectURL(item.seoCover);
    setCoverSrc(src);
    return () => URL.revokeObjectURL(src);
  }, [item.seoCover]);
  const ru = lang === "ru" ? item : item.translations.ru;
  const english = lang === "en" ? item : item.translations.en;
  const localized: Seo = {
    ru: { title: seo.title?.ru, description: seo.description?.ru },
    en: { title: seo.title?.en, description: seo.description?.en },
  };
  return (
    <>
      <SeoFields
        language={lang}
        locale={lang}
        pathPrefix="ecommerce/products"
        slug={item.slug.trim() || slugify(item.title)}
        title={{ ru: ru?.title ?? "", en: english?.title ?? "" }}
        subtitle={{
          ru: ru?.shortDescription || ru?.description || "",
          en: english?.shortDescription || english?.description || "",
        }}
        locked={false}
        seo={localized}
        onSeoChange={(value) =>
          patch({
            metadata: {
              ...other,
              seo: {
                ...seo,
                title: {
                  ...seo.title,
                  ru: value.ru?.title ?? "",
                  en: value.en?.title ?? "",
                },
                description: {
                  ...seo.description,
                  ru: value.ru?.description ?? "",
                  en: value.en?.description ?? "",
                },
              },
            },
          })
        }
        keywords={(locale) => (
          <Text
            label={en ? "Keywords" : "Ключевые слова"}
            placeholder={en ? "Separate with commas" : "Через запятую"}
            lang={locale}
            value={words[locale] ?? seo.keywords?.[locale]?.join(", ") ?? ""}
            onChange={(v) => {
              setWords({ ...words, [locale]: v });
              const keywords = [
                ...new Set(
                  v
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                ),
              ];
              patch({
                metadata: {
                  ...other,
                  seo: {
                    ...seo,
                    keywords: { ...seo.keywords, [locale]: keywords },
                  },
                },
              });
            }}
          />
        )}
        coverSrc={coverSrc}
        onCoverChange={(file) => patch({ seoCover: file ?? undefined })}
      />
      <details className={s.panel}>
        <summary className="cursor-pointer text-sm font-semibold">
          {en ? "Additional metadata" : "Дополнительные метаданные"}
        </summary>
        <div className="mt-4">
          <MetadataEditor
            language={lang}
            value={other}
            onChange={(v) => patch({ metadata: { ...v, seo } })}
            onValidityChange={validate}
          />
        </div>
      </details>
    </>
  );
}
