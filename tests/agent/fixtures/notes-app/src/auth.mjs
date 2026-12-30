const permissions = {
  admin: ['read', 'write', 'delete'],
  editor: ['read', 'write'],
  viewer: ['read'],
};

export function can(user, action) {
  return permissions[user?.role]?.includes(action) ?? false;
}
