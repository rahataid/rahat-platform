export const JOBS = {
    CHECK_ABILITY: 'auth.check_ability',
    GET_USER_ROLES: 'auth.get_user_roles',
};

export const EVENTS = {
    INVALIDATE_ABILITY_CACHE: 'invalidate_ability_cache',
    INVALIDATE_ABILITY_CACHE_BY_ROLE: 'invalidate_ability_cache_by_role',
}

/** `UserRole.xrefId` of a role held on every project, including future ones. */
export const ALL_PROJECTS = '*';

/** The one role that reaches every project without being assigned to it. */
export const ADMIN_ROLE = 'Admin';

/**
 * `UserRole` rows that count inside a project: that project's, `*`, and Admin.
 * Other rows without a project do not apply there.
 */
export const projectRoleFilter = (projectId: string) => [
    { xrefId: { in: [projectId, ALL_PROJECTS] } },
    { xrefId: null, Role: { name: ADMIN_ROLE } },
];
