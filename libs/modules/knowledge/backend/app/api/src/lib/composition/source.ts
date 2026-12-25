import { serviceBootstrap as chunkOwner } from "@sps/knowledge/models/chunk/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as sourcesToChunksOwner } from "@sps/knowledge/relations/sources-to-chunks/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as sourcesToFilesOwner } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/bootstrap";
import { serviceBootstrap as fileOwner } from "@sps/file-storage/models/file/backend/app/api/src/lib/bootstrap";
import {
  createChildAppAssembly,
  withConsistencyDatabase,
  type IAppAssembly,
  type IRepository,
  type IServiceBootstrap,
} from "@sps/shared-backend-api";
import type { Service as SourceService } from "@sps/knowledge/models/source/backend/app/api/src/lib/service";
import { Repository as SourceRepository } from "@sps/knowledge/models/source/backend/app/api/src/lib/repository";
import type { Service as ChunkService } from "@sps/knowledge/models/chunk/backend/app/api/src/lib/service";
import type { Service as SourcesToChunksService } from "@sps/knowledge/relations/sources-to-chunks/backend/app/api/src/lib/service";
import type { Service as SourcesToFilesService } from "@sps/knowledge/relations/sources-to-file-storage-module-files/backend/app/api/src/lib/service";
import type { Service as FileStorageFileService } from "@sps/file-storage/models/file/backend/app/api/src/lib/service";
import { readUserContext } from "../service/utils";

type PrepareStoredFileSource = Parameters<
  SourceService["configure"]
>[0]["prepareStoredFileSource"];

export interface IKnowledgeServices {
  source: SourceService;
  chunk: ChunkService;
  sourcesToChunks: SourcesToChunksService;
  sourcesToFileStorageModuleFiles: SourcesToFilesService;
  fileStorageFile: FileStorageFileService;
}

export function createKnowledgeAssembly(
  parent: IAppAssembly,
  sourceOwner: IServiceBootstrap<SourceService>,
  getGraph: () => IKnowledgeServices,
): IAppAssembly {
  return createChildAppAssembly(parent, ({ overrideServiceWith }) => {
    overrideServiceWith(sourceOwner, () => getGraph().source);
    overrideServiceWith(chunkOwner, () => getGraph().chunk);
    overrideServiceWith(sourcesToChunksOwner, () => getGraph().sourcesToChunks);
    overrideServiceWith(
      sourcesToFilesOwner,
      () => getGraph().sourcesToFileStorageModuleFiles,
    );
    overrideServiceWith(fileOwner, () => getGraph().fileStorageFile);
  });
}

interface ITransactionService<T> {
  repository: IRepository;
  withRepository(repository: IRepository, assembly: IAppAssembly): T;
}

function bindTransaction<T>(
  service: ITransactionService<T>,
  tx: unknown,
  assembly: IAppAssembly,
): T {
  const repository = Object.assign(
    Object.create(Object.getPrototypeOf(service.repository)),
    service.repository,
    { db: tx },
  );
  return service.withRepository(repository, assembly);
}

export function configureSource(
  graph: IKnowledgeServices,
  scope: IKnowledgeServices,
  processing: boolean,
  inTransaction: boolean,
  sourceOwner: IServiceBootstrap<SourceService>,
  rootAssembly: IAppAssembly,
): void {
  const prepareStoredFileSource: PrepareStoredFileSource = async (
    source,
    files,
  ) => {
    if (!processing) {
      return;
    }
    const { Service: MaterialService } = await import("../service/materials");
    const materials = new MaterialService({ source: scope.source });
    const content = await materials.prepare(
      source.id,
      readUserContext(source.content),
      files,
    );
    const { KnowledgeIndexer } = await import("../indexer");
    const chunks = await new KnowledgeIndexer({
      source: scope.source,
    }).prepareChunks(content);
    return { content, chunks };
  };
  const createTransactionGraph = (tx: unknown) => {
    let transactionGraph: IKnowledgeServices;
    const assembly = createKnowledgeAssembly(
      rootAssembly,
      sourceOwner,
      () => transactionGraph,
    );
    transactionGraph = {
      source: bindTransaction(graph.source, tx, assembly),
      chunk: bindTransaction(graph.chunk, tx, assembly),
      sourcesToChunks: bindTransaction(graph.sourcesToChunks, tx, assembly),
      sourcesToFileStorageModuleFiles: bindTransaction(
        graph.sourcesToFileStorageModuleFiles,
        tx,
        assembly,
      ),
      fileStorageFile: bindTransaction(graph.fileStorageFile, tx, assembly),
    };
    configureSource(
      graph,
      transactionGraph,
      processing,
      true,
      sourceOwner,
      rootAssembly,
    );
    configureFiles(transactionGraph, true);
    return transactionGraph;
  };

  scope.source.configure({
    inTransaction,
    prepareStoredFileSource,
    readSnapshot(operation) {
      return (graph.source.repository as SourceRepository).readSnapshot(
        async (tx) => operation(createTransactionGraph(tx).source),
      );
    },
    async transaction(operation) {
      return (scope.source.repository as SourceRepository).transaction((tx) =>
        withConsistencyDatabase(tx, () =>
          operation(createTransactionGraph(tx).source),
        ),
      );
    },
  });
  // The owning graph supplies reverse effects to its dependencies.
  if (!inTransaction) {
    scope.chunk.configureOwnership(SourceRepository.chunkOwnership);
    scope.fileStorageFile.configureAttachmentInvalidation((fileId) =>
      scope.source.invalidateFileSources(fileId),
    );
  }
}

export function configureFiles(
  scope: IKnowledgeServices,
  inTransaction: boolean,
): void {
  scope.sourcesToFileStorageModuleFiles.configure({
    inTransaction,
    async mutate(operation) {
      const mutation = await scope.source.mutateFileRelation(operation);
      return mutation.relation;
    },
  });
}

export function configureScopedKnowledgeSource(
  source: SourceService,
  assembly: IAppAssembly,
  sourceOwner: IServiceBootstrap<SourceService>,
): void {
  const graph: IKnowledgeServices = {
    source,
    get chunk() {
      return chunkOwner.createService(assembly);
    },
    get sourcesToChunks() {
      return source.module.sourcesToChunks;
    },
    get sourcesToFileStorageModuleFiles() {
      return source.module.sourcesToFileStorageModuleFiles;
    },
    get fileStorageFile() {
      return fileOwner.createService(assembly);
    },
  };
  configureSource(graph, graph, true, false, sourceOwner, assembly);
}
