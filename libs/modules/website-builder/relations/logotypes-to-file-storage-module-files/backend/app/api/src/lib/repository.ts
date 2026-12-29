import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { PublicationRepository } from "@sps/website-builder/backend/app/api/src/lib/publication-repository";
import { Table } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/backend/repository/database";

@injectable()
@injectFromBase()
export class Repository extends PublicationRepository<typeof Table> {}
