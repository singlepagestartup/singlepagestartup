import "reflect-metadata";
import { PgTableWithColumns } from "drizzle-orm/pg-core";
import { ZodObject } from "zod";
import { getOperators } from "drizzle-orm";
import { injectable } from "inversify";
// import { Config as DrizzleConfig } from "drizzle-kit";

export interface QueryBuilderFilterMethods extends ReturnType<
  typeof getOperators
> {}

export interface ISeedResult {
  module: string;
  name: string;
  type: "model" | "relation";
  seeds: {
    new: any;
    dump: any;
    old?: any;
  }[];
}

export interface IDumpResult {
  module: string;
  name: string;
  type: "model" | "relation";
  dumps: any[];
}

export interface ITransform {
  field: string;
  transform: (data: {
    seeds: ISeedResult[];
    entity: {
      db?: any[];
      dump: any;
    };
  }) => any;
}

export interface IFilter {
  column: string;
  method: keyof QueryBuilderFilterMethods;
  value: (data: {
    seeds: ISeedResult[];
    entity: {
      db?: any[];
      dump: any;
    };
  }) => any;
}

/** Only left-to-right edges explicitly enabled by their owning operation. */
export interface ICascadeConfiguration {
  owner: string;
  child: string;
  mode: "off" | "owned" | "link" | "reference";
  variants?: readonly string[];
  childVariants?: readonly string[];
}

export interface IRepositoryConfiguration {
  cascade?: ICascadeConfiguration;
  type: "database";
  Table: PgTableWithColumns<any>;
  insertSchema: ZodObject<any>;
  selectSchema: ZodObject<any>;
  /** Issue initial GET grants for newly published records. */
  recordRoute?: string;
  /** Applies a model-specific projection to responses. */
  outputSchema?: ZodObject<any>;
  /** Restrict generic queries, errors and responses to public fields for every caller. */
  sensitive?: boolean;
  dump: {
    active: boolean;
    type: "json";
    directory: string;
  };
  seed: {
    active: boolean;
    module: string;
    name: string;
    type: "model" | "relation";
    transformers?: ITransform[];
    filters?: IFilter[];
  };
}

export interface IConfiguration {
  repository: IRepositoryConfiguration;
  getConfiguration: () => {
    repository: IRepositoryConfiguration;
  };
}

@injectable()
export class Configuration implements IConfiguration {
  repository: IRepositoryConfiguration;

  constructor(props: { repository: IRepositoryConfiguration }) {
    this.repository = props.repository;
  }

  getConfiguration() {
    return {
      repository: this.repository,
    };
  }
}
