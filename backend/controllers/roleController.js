const Role = require("../models/Role");
const User = require("../models/User");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const rbac = require("../services/rbac");
const P = require("../config/adminPermissions");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const COLORS = /^#[0-9a-fA-F]{6}$/;

const accessPayload = (req) => {
  const a = req.access;
  const perms = [...a.perms];
  const modules = {};
  for (const m of P.MODULES) {
    modules[m.key] = { view: a.has(m.key, "view"), manage: !m.viewOnly && a.has(m.key, "manage") };
  }
  return {
    isSuperAdmin: a.isSuper,
    hasPanelAccess: a.panel,
    role: a.role,
    permissions: a.isSuper ? P.MODULES.flatMap((m) => [P.keyOf(m.key, "view"), ...(m.viewOnly ? [] : [P.keyOf(m.key, "manage")])]) : perms,
    modules,
    // lets the frontend map any /admin URL to its module (route guard + sidebar) without duplicating the catalogue
    catalog: P.MODULES.map(({ key, label, group, paths, exact, viewOnly }) => ({ key, label, group, paths, exact: !!exact, viewOnly: !!viewOnly })),
  };
};

/** Any logged-in user: what can I open in /admin? */
exports.myAccess = catchAsync(async (req, res) => {
  res.status(200).json({ status: "success", data: accessPayload(req) });
});

/** Permission catalogue + starter templates (drives the role editor). */
exports.catalog = catchAsync(async (req, res) => {
  res.status(200).json({
    status: "success",
    data: {
      groups: P.GROUPS,
      modules: P.MODULES,
      templates: P.TEMPLATES.map((t) => ({ name: t.name, description: t.description, permissions: P.modulesToPermissions(t.modules) })),
    },
  });
});

exports.listRoles = catchAsync(async (req, res) => {
  const [roles, counts] = await Promise.all([
    Role.find().sort({ createdAt: 1 }).lean(),
    User.aggregate([{ $match: { adminRole: { $ne: null } } }, { $group: { _id: "$adminRole", n: { $sum: 1 } } }]),
  ]);
  const byRole = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  const superAdmins = await User.countDocuments({ role: "admin", adminRole: null, isActive: { $ne: false } });
  res.status(200).json({
    status: "success",
    results: roles.length,
    data: { roles: roles.map((r) => ({ ...r, userCount: byRole[String(r._id)] || 0 })), superAdmins },
  });
});

const cleanInput = (body, { partial } = {}) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (!name) throw new AppError("Role name is required", 400);
    out.name = name;
  }
  if (body.description !== undefined) out.description = String(body.description || "").trim().slice(0, 300);
  if (body.color !== undefined && COLORS.test(body.color)) out.color = body.color;
  if (body.isActive !== undefined) out.isActive = !!body.isActive;
  if (body.permissions !== undefined) out.permissions = P.normalizePermissions(body.permissions);
  return out;
};

exports.createRole = catchAsync(async (req, res, next) => {
  const data = cleanInput(req.body);
  data.slug = Role.slugify(data.name);
  if (!data.slug) return next(new AppError("Role name must contain letters or numbers", 400));
  if (await Role.exists({ slug: data.slug })) return next(new AppError("A role with this name already exists", 409));
  const role = await Role.create({ ...data, permissions: data.permissions || [], createdBy: req.user._id, updatedBy: req.user._id });
  res.status(201).json({ status: "success", data: { role: { ...role.toObject(), userCount: 0 } } });
});

exports.updateRole = catchAsync(async (req, res, next) => {
  const role = await Role.findById(req.params.id);
  if (!role) return next(new AppError("Role not found", 404));
  const data = cleanInput(req.body, { partial: true });
  if (data.name && data.name !== role.name) {
    const slug = Role.slugify(data.name);
    if (!slug) return next(new AppError("Role name must contain letters or numbers", 400));
    if (await Role.exists({ slug, _id: { $ne: role._id } })) return next(new AppError("A role with this name already exists", 409));
    role.slug = slug;
  }
  Object.assign(role, data, { updatedBy: req.user._id });
  await role.save();
  rbac.invalidate(role._id);
  const userCount = await User.countDocuments({ adminRole: role._id });
  res.status(200).json({ status: "success", data: { role: { ...role.toObject(), userCount } } });
});

exports.duplicateRole = catchAsync(async (req, res, next) => {
  const src = await Role.findById(req.params.id).lean();
  if (!src) return next(new AppError("Role not found", 404));
  let name = `${src.name} (copy)`;
  let slug = Role.slugify(name);
  for (let i = 2; await Role.exists({ slug }); i++) {
    name = `${src.name} (copy ${i})`;
    slug = Role.slugify(name);
  }
  const role = await Role.create({
    name,
    slug,
    description: src.description,
    color: src.color,
    permissions: src.permissions,
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });
  res.status(201).json({ status: "success", data: { role: { ...role.toObject(), userCount: 0 } } });
});

exports.deleteRole = catchAsync(async (req, res, next) => {
  const role = await Role.findById(req.params.id);
  if (!role) return next(new AppError("Role not found", 404));
  const n = await User.countDocuments({ adminRole: role._id });
  if (n > 0) {
    return next(new AppError(`${n} user${n === 1 ? " is" : "s are"} still assigned to this role. Reassign or remove them first.`, 409));
  }
  await role.deleteOne();
  rbac.invalidate(role._id);
  res.status(204).json({ status: "success", data: null });
});

exports.roleMembers = catchAsync(async (req, res, next) => {
  const role = await Role.findById(req.params.id).select("_id");
  if (!role) return next(new AppError("Role not found", 404));
  const users = await User.find({ adminRole: role._id }).select("name email avatar role createdAt").sort({ name: 1 }).lean();
  res.status(200).json({ status: "success", results: users.length, data: { users } });
});

/** Search users to assign a role to. */
exports.assignableUsers = catchAsync(async (req, res) => {
  const q = String(req.query.search || "").trim();
  const filter = { isActive: { $ne: false } };
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const users = await User.find(filter)
    .select("name email avatar role adminRole")
    .populate({ path: "adminRole", select: "name color" })
    .sort({ name: 1 })
    .limit(25)
    .lean();
  res.status(200).json({ status: "success", results: users.length, data: { users } });
});

/** Assign (or remove, with roleId=null) a custom role. */
exports.assignRole = catchAsync(async (req, res, next) => {
  const { userId, roleId } = req.body || {};
  if (!userId) return next(new AppError("userId is required", 400));
  if (String(userId) === String(req.user._id)) return next(new AppError("You cannot change your own access", 400));

  const user = await User.findById(userId).select("name email role adminRole");
  if (!user) return next(new AppError("User not found", 404));

  let role = null;
  if (roleId) {
    role = await Role.findById(roleId);
    if (!role) return next(new AppError("Role not found", 404));
    if (!role.isActive) return next(new AppError("This role is disabled. Enable it before assigning.", 400));
  }

  // never leave the system without an unrestricted admin
  const wasSuper = user.role === "admin" && !user.adminRole;
  if (wasSuper && role) {
    const others = await User.countDocuments({ _id: { $ne: user._id }, role: "admin", adminRole: null, isActive: { $ne: false } });
    if (others === 0) return next(new AppError("This is the last super admin. Create another admin before restricting them.", 400));
  }

  await User.updateOne({ _id: user._id }, { $set: { adminRole: role ? role._id : null } });
  res.status(200).json({
    status: "success",
    data: { user: { _id: user._id, name: user.name, email: user.email, role: user.role, adminRole: role ? { _id: role._id, name: role.name, color: role.color } : null } },
  });
});
