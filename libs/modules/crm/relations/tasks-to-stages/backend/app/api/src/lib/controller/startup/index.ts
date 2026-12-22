import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { Controller as ParentController } from "../singlepage";

@injectable()
@injectFromBase()
export class Controller extends ParentController {}
