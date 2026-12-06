import * as XLSX from "xlsx";

import {
  ModuleApi,
  ProjectCategoriesApi,
  TicketProjectsApi,
  UserApi,
  WorkCompanyApi,
} from "api/generated";
import getConfiguration from "confiuration";
import {
  PROJECT_IMPORT_TEMPLATE_FILE_NAME,
  buildProjectImportWorkbook,
  type NamedLookup,
  type SourceProjectLookup,
  type UserLookup,
} from "./projectImportTemplate";

const asList = <T>(value: unknown): T[] => (Array.isArray(value) ? value : []);

const toNamedLookup = (id?: string | null, name?: string | null): NamedLookup | null => {
  const guidId = id?.trim();
  if (!guidId) return null;
  return { guidId, name: name?.trim() || "" };
};

export const downloadProjectImportTemplate = async () => {
  const configuration = getConfiguration();
  const [companiesResponse, categoriesResponse, modulesResponse, projectsResponse, usersResponse] =
    await Promise.all([
      new WorkCompanyApi(configuration).apiWorkCompanyGetAssingListGet(),
      new ProjectCategoriesApi(configuration).apiProjectCategoriesGet(),
      new ModuleApi(configuration).apiModuleGetActiveModulesGet(),
      new TicketProjectsApi(configuration).apiTicketProjectsGetActiveProjectsOnlyNameGet(),
      new UserApi(configuration).apiUserGetAllUsersNameIdOnlyGet(),
    ]);

  const companies = asList<{ id?: string | null; name?: string | null }>(companiesResponse.data)
    .map((item) => toNamedLookup(item.id, item.name))
    .filter((item): item is NamedLookup => item !== null);

  const categories = asList<{ id?: string | null; name?: string | null }>(categoriesResponse.data)
    .map((item) => toNamedLookup(item.id, item.name))
    .filter((item): item is NamedLookup => item !== null);

  const modules = asList<{ id?: string | null; name?: string | null }>(modulesResponse.data)
    .map((item) => toNamedLookup(item.id, item.name))
    .filter((item): item is NamedLookup => item !== null);

  const users = asList<{
    id?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    userName?: string | null;
  }>(usersResponse.data)
    .map((item) => {
      const named = toNamedLookup(item.id, `${item.firstName ?? ""} ${item.lastName ?? ""}`);
      if (!named) return null;
      const user: UserLookup = { ...named, userName: item.userName?.trim() || "" };
      return user;
    })
    .filter((item): item is UserLookup => item !== null);

  const sourceProjects = asList<{
    id?: string | null;
    name?: string | null;
    subProjectName?: string | null;
  }>(projectsResponse.data)
    .map((item) => {
      const named = toNamedLookup(item.id, item.name);
      if (!named) return null;
      const project: SourceProjectLookup = {
        ...named,
        subProjectName: item.subProjectName?.trim() || "",
      };
      return project;
    })
    .filter((item): item is SourceProjectLookup => item !== null);

  const workbook = buildProjectImportWorkbook({
    companies,
    categories,
    modules,
    users,
    sourceProjects,
  });

  XLSX.writeFile(workbook, PROJECT_IMPORT_TEMPLATE_FILE_NAME);
};
