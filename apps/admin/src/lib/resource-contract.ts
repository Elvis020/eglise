export type ResourceAudience = 'facilitator' | 'school_facilitator';

export type RoleResource = {
  id: string;
  name: string;
  audience: ResourceAudience;
};

export const maxResourceSize = 5 * 1024 * 1024;
export const maxResourceSizeLabel = `${maxResourceSize / (1024 * 1024)} MiB`;

export function isResourceAudience(value: unknown): value is ResourceAudience {
  return value === 'facilitator' || value === 'school_facilitator';
}

export function canUploadRoleResources(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}
