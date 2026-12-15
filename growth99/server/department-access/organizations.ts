import { departmentRecord, inOrganization, organizationDirectory, organizationId, organizationIds } from "../organizations.ts";
import { DepartmentAccess, type DepartmentAccessDeps } from "./service.ts";

export function organizationDepartments(deps: DepartmentAccessDeps) {
  const services = new Map<string, DepartmentAccess>();
  function active() {
    const id = organizationId();
    const existing = services.get(id);
    if (existing) return existing;
    const service = new DepartmentAccess({
      ...deps,
      dataDir: organizationDirectory(deps.dataDir, id),
      store: {
        get bots() { return deps.store.bots.filter(departmentRecord); },
        get sections() { return deps.store.sections; },
        patchBot: (botId, patch) => deps.store.patchBot(botId, patch),
        onChange: listener => deps.store.onChange(event => {
          if (organizationId() === id) listener(event);
        }),
      },
    });
    services.set(id, service);
    service.start();
    return service;
  }
  for (const id of organizationIds()) inOrganization(id, active);
  return { active, close: () => { for (const service of services.values()) service.close(); } };
}
