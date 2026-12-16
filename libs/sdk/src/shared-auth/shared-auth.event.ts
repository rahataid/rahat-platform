export const JOBS = {
    CHECK_ABILITY: 'auth.check_ability',
    // Returns the user's raw ability rules (global, or global + project)
    GET_USER_RULES: 'auth.get_user_rules',
};

export const EVENTS = {
    INVALIDATE_ABILITY_CACHE: 'invalidate_ability_cache',
    INVALIDATE_ABILITY_CACHE_BY_ROLE: 'invalidate_ability_cache_by_role',
}