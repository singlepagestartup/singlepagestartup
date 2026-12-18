export interface IMetadataSocialText {
  /** null explicitly inherits the search value for this locale. */
  title?: Record<string, string | null>;
  description?: Record<string, string | null>;
}

export interface IEntityMetadata {
  seo?: {
    title?: Record<string, string>;
    description?: Record<string, string>;
    keywords?: Record<string, string[]>;
    openGraph?: IMetadataSocialText;
    twitter?: IMetadataSocialText;
  };
  [section: string]: unknown;
}

export interface IMetadataReference {
  source: string;
  relations: string[];
  target: string;
  path: string[];
}

export interface IMetadataTemplateOptions {
  language: string;
  list?: boolean;
  resolve: (reference: IMetadataReference) => unknown | Promise<unknown>;
}
