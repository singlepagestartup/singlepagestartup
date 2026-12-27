import { route as subjectRoute } from "@sps/rbac/models/subject/sdk/model/src/lib/route";
import { Service as ProfileGrants } from "../../../../../startup/social-module/profile/grants";
import { Service as PermissionService } from "@sps/rbac/models/permission/backend/app/api/src/lib/service";
import { Service as RoleService } from "@sps/rbac/models/role/backend/app/api/src/lib/service";
import { Service as RolesToPermissionsService } from "@sps/rbac/relations/roles-to-permissions/backend/app/api/src/lib/service";
import { Service as SubjectsToRolesService } from "@sps/rbac/relations/subjects-to-roles/backend/app/api/src/lib/service";

export interface IEnsureSocialProfileKnowledgeAccessProps {
  ownerRbacSubjectId: string;
  socialModuleProfileId: string;
  employeeChat?: { chatId: string; actorProfileId: string };
}

export interface IKnowledgePermissionDescriptor {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
}

export interface IConstructorProps {
  permission: PermissionService;
  role: RoleService;
  rolesToPermissions: RolesToPermissionsService;
  subjectsToRoles: SubjectsToRolesService;
}

export function getSocialProfileKnowledgePermissionDescriptors(
  props: IEnsureSocialProfileKnowledgeAccessProps,
): IKnowledgePermissionDescriptor[] {
  const chatProfilesPath = [
    subjectRoute,
    props.ownerRbacSubjectId,
    `social-module/profiles/${props.employeeChat?.actorProfileId ?? "[social.profiles.id]"}`,
    `chats/${props.employeeChat?.chatId ?? "[social.chats.id]"}`,
  ].join("/");
  const targetProfilePath = `${chatProfilesPath}/profiles/${props.socialModuleProfileId}`;
  const skillsPath = `${targetProfilePath}/skills`;
  const skillPath = `${skillsPath}/[social.skills.id]`;
  const knowledgeSourcesPath = `${targetProfilePath}/knowledge/sources`;
  const knowledgeSourcePath = `${knowledgeSourcesPath}/[knowledge.sources.id]`;

  return [
    { method: "GET", path: `${chatProfilesPath}/profiles` },
    { method: "PATCH", path: targetProfilePath },
    { method: "POST", path: `${targetProfilePath}/avatar` },
    { method: "GET", path: skillsPath },
    { method: "POST", path: skillsPath },
    { method: "GET", path: `${skillsPath}/available` },
    { method: "POST", path: skillPath },
    { method: "PATCH", path: skillPath },
    { method: "DELETE", path: skillPath },
    { method: "GET", path: knowledgeSourcesPath },
    { method: "POST", path: knowledgeSourcesPath },
    { method: "PATCH", path: knowledgeSourcePath },
    { method: "POST", path: `${knowledgeSourcePath}/reindex` },
    { method: "DELETE", path: knowledgeSourcePath },
    { method: "GET", path: `${knowledgeSourcePath}/files` },
    { method: "POST", path: `${knowledgeSourcePath}/files` },
  ];
}

export class Service {
  protected permission: PermissionService;
  protected role: RoleService;
  protected rolesToPermissions: RolesToPermissionsService;
  protected subjectsToRoles: SubjectsToRolesService;

  constructor(props: IConstructorProps) {
    this.permission = props.permission;
    this.role = props.role;
    this.rolesToPermissions = props.rolesToPermissions;
    this.subjectsToRoles = props.subjectsToRoles;
  }

  protected async findSingle(props: {
    service: {
      find: (props: any) => Promise<any[]>;
    };
    filters: Array<{ column: string; method: "eq"; value: string }>;
    entityName: string;
  }) {
    const entities = await props.service.find({
      params: {
        filters: {
          and: props.filters,
        },
        limit: 2,
      },
    });

    if (entities.length > 1) {
      throw new Error(
        `Data integrity error. Multiple ${props.entityName} records match one social.profile Knowledge access grant.`,
      );
    }

    return entities[0];
  }

  protected async ensureEntity(props: {
    service: {
      create: (props: { data: any }) => Promise<any>;
      find: (props: any) => Promise<any[]>;
    };
    filters: Array<{ column: string; method: "eq"; value: string }>;
    data: Record<string, unknown>;
    entityName: string;
  }) {
    const existing = await this.findSingle(props);

    if (existing) {
      return existing;
    }

    try {
      return await props.service.create({ data: props.data });
    } catch (error) {
      const concurrentlyCreated = await this.findSingle(props);

      if (concurrentlyCreated) {
        return concurrentlyCreated;
      }

      throw error;
    }
  }

  async ensure(props: IEnsureSocialProfileKnowledgeAccessProps) {
    if (!props.ownerRbacSubjectId?.trim()) {
      throw new Error(
        "Validation error. Knowledge access owner rbac.subject id is required.",
      );
    }

    if (!props.socialModuleProfileId?.trim()) {
      throw new Error(
        "Validation error. Knowledge access social.profile id is required.",
      );
    }

    return this.role.withGrantLock(props.ownerRbacSubjectId, () =>
      this.ensureLocked(props),
    );
  }

  private async ensureLocked(props: IEnsureSocialProfileKnowledgeAccessProps) {
    const descriptors = getSocialProfileKnowledgePermissionDescriptors(props);
    const manager = props.ownerRbacSubjectId;
    const grants = new ProfileGrants({
      role: this.role,
      subjectsToRoles: this.subjectsToRoles,
      permission: this.permission,
      rolesToPermissions: this.rolesToPermissions,
    });
    const assigned = await grants.assigned(manager);
    const existing = await grants.exclusive(
      manager,
      assigned
        .filter(
          (item) =>
            item.method === "PATCH" &&
            descriptors.some(
              (d) => d.method === item.method && d.path === item.path,
            ),
        )
        .map((item) => item.roleId),
    );
    const slug = props.employeeChat
      ? `store-employee-chat-${props.employeeChat.chatId}-profile-manager-${manager}`
      : `social-profile-${props.socialModuleProfileId}-knowledge-owner-${manager}`;
    const title = props.employeeChat
      ? `Profile manager for store employee chat ${props.employeeChat.chatId}`
      : `Knowledge owner for social.profile ${props.socialModuleProfileId}`;
    const role =
      existing ??
      (await this.role.create({
        data: {
          title,
          slug,
          variant: "default",
          availableOnRegistration: false,
        },
      }));

    const permissions: Array<Record<string, any>> = [];

    for (const descriptor of descriptors) {
      const permission = await this.ensureEntity({
        service: this.permission,
        filters: [
          { column: "type", method: "eq", value: "HTTP" },
          { column: "method", method: "eq", value: descriptor.method },
          { column: "path", method: "eq", value: descriptor.path },
        ],
        data: {
          type: "HTTP",
          method: descriptor.method,
          path: descriptor.path,
          variant: "default",
        },
        entityName: "rbac.permission",
      });

      permissions.push(permission);

      await this.ensureEntity({
        service: this.rolesToPermissions,
        filters: [
          { column: "roleId", method: "eq", value: role.id },
          {
            column: "permissionId",
            method: "eq",
            value: permission.id,
          },
        ],
        data: {
          roleId: role.id,
          permissionId: permission.id,
          variant: "default",
        },
        entityName: "rbac.roles-to-permissions relation",
      });
    }

    const subjectToRole = await this.ensureEntity({
      service: this.subjectsToRoles,
      filters: [
        {
          column: "subjectId",
          method: "eq",
          value: props.ownerRbacSubjectId,
        },
        { column: "roleId", method: "eq", value: role.id },
      ],
      data: {
        subjectId: props.ownerRbacSubjectId,
        roleId: role.id,
        variant: "default",
      },
      entityName: "rbac.subjects-to-roles relation",
    });

    return {
      role,
      permissions,
      subjectToRole,
    };
  }
}
