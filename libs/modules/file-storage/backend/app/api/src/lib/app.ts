import "reflect-metadata";
import {
  DI,
  ModuleApp,
  type IAppAssembly,
  type IExceptionFilter,
} from "@sps/shared-backend-api";
import { inject, injectable } from "inversify";
import { Hono } from "hono";
import { createService as createFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";
import { Handler as PublicAsset } from "@sps/file-storage/models/file/backend/app/api/src/lib/controller/singlepage/public-asset";
import { Apps } from "./apps";

@injectable()
export class App extends ModuleApp<Apps> {
  readonly publicFiles = new Hono();

  constructor(
    @inject(DI.IExceptionFilter) exceptionFilter: IExceptionFilter,
    @inject(DI.IAppAssembly) assembly: IAppAssembly,
  ) {
    super(exceptionFilter, () => new Apps(assembly));
    const asset = new PublicAsset(createFileService(assembly));
    this.publicFiles.on(["GET", "HEAD"], "/:name{.+}", (c) => asset.execute(c));
  }
}
