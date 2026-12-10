import {
  supportedMcpServerIdentifiers,
  type TSupportedMcpServerIdentifier,
} from "@sps/social/models/profile/backend/repository/database";

export type { TSupportedMcpServerIdentifier } from "@sps/social/models/profile/backend/repository/database";

export interface IMcpServerDescriptor {
  id: TSupportedMcpServerIdentifier;
  title: string;
  description: string;
  assignedWorkOnly?: true;
}

export interface IResolvedMcpServerConfiguration {
  supported: IMcpServerDescriptor[];
  stale: string[];
}

export const supportedMcpServerDescriptors: IMcpServerDescriptor[] = [
  {
    id: "singlepagestartup",
    title: "SinglePageStartup MCP",
    description:
      "Local MCP server connected to this SinglePageStartup instance.",
  },
  {
    id: "exa",
    title: "Web search · Exa",
    description:
      "Find public sources while replying in an assigned order, consultation, or employee training chat. Exa receives the search terms and requires no API key. Deciding whether to search may incur a separate model charge.",
    assignedWorkOnly: true,
  },
];

const russianServerCopy = {
  singlepagestartup: {
    title: "SinglePageStartup MCP",
    description: "Локальный сервер MCP для этой установки SinglePageStartup.",
  },
  exa: {
    title: "Поиск в интернете · Exa",
    description:
      "Ищет общедоступные источники для ответов в чатах заказов, консультаций и обучения сотрудника. Exa получает поисковые запросы. Ключ API не нужен. Система может сделать отдельный платный вызов модели, чтобы решить, нужен ли поиск.",
  },
} satisfies Record<
  TSupportedMcpServerIdentifier,
  Pick<IMcpServerDescriptor, "title" | "description">
>;

export function getMcpServerDisplay(
  server: IMcpServerDescriptor,
  language?: string,
) {
  return language === "ru" ? russianServerCopy[server.id] : server;
}

const supportedMcpServerIdentifierSet = new Set<string>(
  supportedMcpServerIdentifiers,
);

export function isSupportedMcpServerIdentifier(
  identifier: string,
): identifier is TSupportedMcpServerIdentifier {
  return supportedMcpServerIdentifierSet.has(identifier);
}

export function resolveMcpServerConfiguration(
  configuredIdentifiers: readonly string[],
): IResolvedMcpServerConfiguration {
  const uniqueIdentifiers = [...new Set(configuredIdentifiers)];

  return {
    supported: supportedMcpServerDescriptors.filter((descriptor) =>
      uniqueIdentifiers.includes(descriptor.id),
    ),
    stale: uniqueIdentifiers.filter(
      (identifier) => !isSupportedMcpServerIdentifier(identifier),
    ),
  };
}

export function setMcpServerEnabled(
  configuredIdentifiers: readonly string[],
  identifier: TSupportedMcpServerIdentifier,
  enabled: boolean,
): TSupportedMcpServerIdentifier[] {
  const nextIdentifiers = configuredIdentifiers.filter(
    (
      configuredIdentifier,
    ): configuredIdentifier is TSupportedMcpServerIdentifier =>
      isSupportedMcpServerIdentifier(configuredIdentifier) &&
      configuredIdentifier !== identifier,
  );

  if (enabled) {
    nextIdentifiers.push(identifier);
  }

  return [...new Set(nextIdentifiers)];
}
