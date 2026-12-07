const Role = require("../models/Role");
const { keyOf } = require("../config/adminPermissions");

const TTL_MS = 10 * 1000; // short TTL so edits propagate across instances quickly
const cache = new Map(); // roleId -> { at, role|null }

const getRole = async (id) => {
  const key = String(id);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.role;
  const role = await Role.findById(id).select("name slug color permissions isActive").lean();
  cache.set(key, { at: Date.now(), role });
  return role;
};

const invalidate = (id) => (id ? cache.delete(String(id)) : cache.clear());

/**
 * Access descriptor attached to every authenticated request as req.access.
 *  - isSuper : a legacy `admin` with no custom role → unrestricted (existing behaviour preserved)
 *  - staff   : user holds a custom role → only that role's permissions apply
 */
const buildAccess = (user, role) => {
  const isSuper = user.role === "admin" && !user.adminRole;
  const staff = !!user.adminRole;
  const perms = new Set(staff && role && role.isActive ? role.permissions : []);
  const has = (module, action = "view") => isSuper || perms.has(keyOf(module, action));
  const hasAny = (modules, action = "view") => isSuper || [].concat(modules).some((m) => perms.has(keyOf(m, action)));
  return {
    isSuper,
    staff,
    role: staff && role ? { _id: role._id, name: role.name, slug: role.slug, color: role.color, isActive: role.isActive } : null,
    perms,
    has,
    hasAny,
    /** can open the admin panel at all */
    panel: isSuper || perms.size > 0,
  };
};

module.exports = { getRole, invalidate, buildAccess };
