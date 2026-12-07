"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Card from "@mui/material/Card";
import TextField from "@mui/material/TextField";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import Skeleton from "@mui/material/Skeleton";
import Autocomplete from "@mui/material/Autocomplete";
import Avatar from "@mui/material/Avatar";
import Divider from "@mui/material/Divider";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import PersonAddAlt1RoundedIcon from "@mui/icons-material/PersonAddAlt1Rounded";
import PersonRemoveRoundedIcon from "@mui/icons-material/PersonRemoveRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { api } from "@/lib/api";
import { useAdminAccess } from "@/lib/adminAccess";

/* ───────── types ───────── */
interface CatalogModule {
  key: string;
  label: string;
  group: string;
  description: string;
  viewOnly?: boolean;
}
interface Template {
  name: string;
  description: string;
  permissions: string[];
}
interface RoleRow {
  _id: string;
  name: string;
  description?: string;
  color?: string;
  permissions: string[];
  isActive: boolean;
  userCount: number;
  updatedAt?: string;
}
interface Member {
  _id: string;
  name: string;
  email: string;
  role?: string;
  avatar?: string;
  adminRole?: { _id: string; name: string; color?: string } | null;
}
type Level = "none" | "view" | "manage";

const COLORS = ["#2563eb", "#7c3aed", "#db2777", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#475569"];

const authHeaders = (): HeadersInit => {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${api.baseURL}${path}`, { method, headers: authHeaders(), body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return json as T;
}

const levelOf = (perms: Set<string>, key: string): Level => (perms.has(`${key}:manage`) ? "manage" : perms.has(`${key}:view`) ? "view" : "none");
const toPermissions = (levels: Record<string, Level>) =>
  Object.entries(levels).flatMap(([k, l]) => (l === "manage" ? [`${k}:view`, `${k}:manage`] : l === "view" ? [`${k}:view`] : []));

/* ───────── page ───────── */
export default function RolesPage() {
  const { isSuper, loading: accessLoading, reload: reloadAccess } = useAdminAccess();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [superAdmins, setSuperAdmins] = useState(0);
  const [modules, setModules] = useState<CatalogModule[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; severity: "success" | "error" } | null>(null);

  const [editing, setEditing] = useState<RoleRow | "new" | null>(null);
  const [membersOf, setMembersOf] = useState<RoleRow | null>(null);
  const [deleting, setDeleting] = useState<RoleRow | null>(null);

  const notify = (msg: string, severity: "success" | "error" = "success") => setToast({ msg, severity });

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([request("GET", api.endpoints.roles.list), request("GET", api.endpoints.roles.catalog)]);
      setRoles(r.data.roles);
      setSuperAdmins(r.data.superAdmins);
      setModules(c.data.modules);
      setGroups(c.data.groups);
      setTemplates(c.data.templates);
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuper) load();
  }, [isSuper, load]);

  const duplicate = async (role: RoleRow) => {
    try {
      await request("POST", api.endpoints.roles.duplicate(role._id));
      notify("Role duplicated");
      load();
    } catch (e: any) {
      notify(e.message, "error");
    }
  };

  const toggleActive = async (role: RoleRow) => {
    try {
      await request("PATCH", api.endpoints.roles.byId(role._id), { isActive: !role.isActive });
      notify(role.isActive ? "Role disabled — its members lose admin access" : "Role enabled");
      load();
    } catch (e: any) {
      notify(e.message, "error");
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await request("DELETE", api.endpoints.roles.byId(deleting._id));
      notify("Role deleted");
      setDeleting(null);
      load();
    } catch (e: any) {
      notify(e.message, "error");
      setDeleting(null);
    }
  };

  if (accessLoading) return null;
  if (!isSuper) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">Only a super admin can manage roles and access.</Alert>
      </Box>
    );
  }

  const moduleLabel = (key: string) => modules.find((m) => m.key === key)?.label || key;

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, bgcolor: "#f8fafc", minHeight: "100%" }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" }, flexDirection: { xs: "column", sm: "row" }, gap: 1.5, mb: 2.5 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, color: "#0f172a", fontSize: "1.25rem" }}>
            Roles &amp; Access
          </Typography>
          <Typography variant="body2" sx={{ color: "#64748b", mt: 0.25 }}>
            Create roles, choose which /admin sections each can open, then assign them to any user. {superAdmins} super admin{superAdmins === 1 ? "" : "s"} (full access, no role needed).
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditing("new")}>
          New role
        </Button>
      </Box>

      {loading ? (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" } }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rounded" height={190} />
          ))}
        </Box>
      ) : roles.length === 0 ? (
        <Card sx={{ p: 5, textAlign: "center" }}>
          <GroupRoundedIcon sx={{ fontSize: 40, color: "#cbd5e1" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            No roles yet
          </Typography>
          <Typography variant="body2" sx={{ color: "#64748b", mb: 2 }}>
            Create a role such as “Marketing Manager”, tick the sections it can open, then assign it to a team member.
          </Typography>
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEditing("new")}>
            Create your first role
          </Button>
        </Card>
      ) : (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)", xl: "repeat(3, 1fr)" } }}>
          {roles.map((role) => {
            const perms = new Set(role.permissions);
            const visible = modules.filter((m) => perms.has(`${m.key}:view`));
            return (
              <Card key={role._id} sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.25, opacity: role.isActive ? 1 : 0.65 }}>
                <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
                  <Box sx={{ display: "flex", gap: 1.25, minWidth: 0 }}>
                    <Box sx={{ width: 10, borderRadius: "3px", bgcolor: role.color || "#2563eb", flexShrink: 0 }} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: "0.95rem" }} noWrap>
                        {role.name}
                      </Typography>
                      <Typography variant="body2" sx={{ color: "#64748b" }} noWrap>
                        {role.description || "No description"}
                      </Typography>
                    </Box>
                  </Box>
                  <Tooltip title={role.isActive ? "Enabled — click to disable" : "Disabled — click to enable"}>
                    <Switch size="small" checked={role.isActive} onChange={() => toggleActive(role)} />
                  </Tooltip>
                </Box>

                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, minHeight: 52, alignContent: "flex-start" }}>
                  {visible.length === 0 && <Typography variant="caption">No sections selected</Typography>}
                  {visible.slice(0, 8).map((m) => (
                    <Chip
                      key={m.key}
                      size="small"
                      label={`${m.label.replace("CRM · ", "")}${perms.has(`${m.key}:manage`) ? "" : " (view)"}`}
                      variant={perms.has(`${m.key}:manage`) ? "filled" : "outlined"}
                      sx={{ bgcolor: perms.has(`${m.key}:manage`) ? "#eff6ff" : "transparent", color: "#1e293b" }}
                    />
                  ))}
                  {visible.length > 8 && <Chip size="small" label={`+${visible.length - 8} more`} />}
                </Box>

                <Divider />
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <Button size="small" startIcon={<GroupRoundedIcon fontSize="small" />} onClick={() => setMembersOf(role)}>
                    {role.userCount} member{role.userCount === 1 ? "" : "s"}
                  </Button>
                  <Box>
                    <Tooltip title="Edit permissions">
                      <IconButton size="small" onClick={() => setEditing(role)}>
                        <EditRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Duplicate">
                      <IconButton size="small" onClick={() => duplicate(role)}>
                        <ContentCopyRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={role.userCount ? "Remove its members first" : "Delete"}>
                      <span>
                        <IconButton size="small" color="error" disabled={role.userCount > 0} onClick={() => setDeleting(role)}>
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                </Box>
              </Card>
            );
          })}
        </Box>
      )}

      {editing && (
        <RoleEditor
          role={editing === "new" ? null : editing}
          modules={modules}
          groups={groups}
          templates={templates}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            notify(msg);
            load();
            reloadAccess();
          }}
          onError={(m) => notify(m, "error")}
        />
      )}

      {membersOf && (
        <MembersDialog
          role={membersOf}
          roles={roles}
          onClose={() => {
            setMembersOf(null);
            load();
          }}
          notify={notify}
        />
      )}

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete role?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            “{deleting?.name}” will be permanently removed. It has no members, so nobody loses access.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={confirmDelete}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity={toast.severity} onClose={() => setToast(null)} variant="filled">
            {toast.msg}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}

/* ───────── role editor (permission matrix) ───────── */
function RoleEditor({
  role,
  modules,
  groups,
  templates,
  onClose,
  onSaved,
  onError,
}: {
  role: RoleRow | null;
  modules: CatalogModule[];
  groups: string[];
  templates: Template[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState(role?.name || "");
  const [description, setDescription] = useState(role?.description || "");
  const [color, setColor] = useState(role?.color || COLORS[0]);
  const [levels, setLevels] = useState<Record<string, Level>>(() => {
    const set = new Set(role?.permissions || []);
    return Object.fromEntries(modules.map((m) => [m.key, levelOf(set, m.key)]));
  });
  const [saving, setSaving] = useState(false);
  const [tplAnchor, setTplAnchor] = useState<HTMLElement | null>(null);

  const setLevel = (key: string, level: Level) => setLevels((p) => ({ ...p, [key]: level }));
  const setGroup = (group: string, level: Level) =>
    setLevels((p) => {
      const next = { ...p };
      for (const m of modules.filter((x) => x.group === group)) next[m.key] = level === "manage" && m.viewOnly ? "view" : level;
      return next;
    });
  const applyTemplate = (t: Template) => {
    const set = new Set(t.permissions);
    setLevels(Object.fromEntries(modules.map((m) => [m.key, levelOf(set, m.key)])));
    if (!role) {
      setName((n) => n || t.name);
      setDescription((d) => d || t.description);
    }
    setTplAnchor(null);
  };

  const selected = useMemo(() => Object.values(levels).filter((l) => l !== "none").length, [levels]);

  const save = async () => {
    if (!name.trim()) return onError("Give the role a name");
    setSaving(true);
    try {
      const body = { name: name.trim(), description, color, permissions: toPermissions(levels) };
      if (role) await request("PATCH", api.endpoints.roles.byId(role._id), body);
      else await request("POST", api.endpoints.roles.list, body);
      onSaved(role ? "Role updated — changes apply to members within seconds" : "Role created");
    } catch (e: any) {
      onError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle sx={{ fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {role ? `Edit role · ${role.name}` : "New role"}
        <Button size="small" startIcon={<AutoAwesomeRoundedIcon fontSize="small" />} onClick={(e) => setTplAnchor(e.currentTarget)}>
          Start from a template
        </Button>
        <Menu anchorEl={tplAnchor} open={!!tplAnchor} onClose={() => setTplAnchor(null)}>
          {templates.map((t) => (
            <MenuItem key={t.name} onClick={() => applyTemplate(t)} sx={{ display: "block", maxWidth: 340, whiteSpace: "normal" }}>
              <Typography variant="subtitle2">{t.name}</Typography>
              <Typography variant="caption">{t.description}</Typography>
            </MenuItem>
          ))}
        </Menu>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, mb: 2 }}>
          <TextField label="Role name" size="small" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} autoFocus />
          <TextField label="Description (optional)" size="small" value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
          <Typography variant="body2" sx={{ color: "#64748b", mr: 0.5 }}>
            Colour
          </Typography>
          {COLORS.map((c) => (
            <Box
              key={c}
              onClick={() => setColor(c)}
              sx={{ width: 20, height: 20, borderRadius: "50%", bgcolor: c, cursor: "pointer", outline: color === c ? `2px solid ${c}` : "none", outlineOffset: 2 }}
            />
          ))}
        </Box>

        <Alert severity="info" sx={{ mb: 2 }}>
          <b>View</b> lets the member open the page and read data. <b>Manage</b> also allows creating, editing and deleting. Sections set to <b>No access</b> disappear from their sidebar and are blocked on the server too.
        </Alert>

        {groups.map((group) => {
          const items = modules.filter((m) => m.group === group);
          if (!items.length) return null;
          return (
            <Box key={group} sx={{ mb: 2.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.75 }}>
                <Typography variant="overline" sx={{ fontWeight: 700, color: "#475569", letterSpacing: "0.08em" }}>
                  {group}
                </Typography>
                <Box>
                  <Button size="small" onClick={() => setGroup(group, "none")}>
                    None
                  </Button>
                  <Button size="small" onClick={() => setGroup(group, "view")}>
                    All view
                  </Button>
                  <Button size="small" onClick={() => setGroup(group, "manage")}>
                    All manage
                  </Button>
                </Box>
              </Box>
              <Card variant="outlined" sx={{ borderRadius: 1.5 }}>
                {items.map((m, i) => (
                  <Box
                    key={m.key}
                    sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, px: 1.5, py: 1, borderTop: i ? "1px solid #f1f5f9" : "none", flexWrap: "wrap" }}
                  >
                    <Box sx={{ minWidth: 200, flex: 1 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: "0.8125rem" }}>{m.label}</Typography>
                      <Typography variant="caption">{m.description}</Typography>
                    </Box>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={levels[m.key]}
                      onChange={(_, v) => v && setLevel(m.key, v)}
                    >
                      <ToggleButton value="none" sx={{ px: 1.5, textTransform: "none" }}>
                        No access
                      </ToggleButton>
                      <ToggleButton value="view" sx={{ px: 1.5, textTransform: "none" }}>
                        View
                      </ToggleButton>
                      <ToggleButton value="manage" disabled={m.viewOnly} sx={{ px: 1.5, textTransform: "none" }}>
                        Manage
                      </ToggleButton>
                    </ToggleButtonGroup>
                  </Box>
                ))}
              </Card>
            </Box>
          );
        })}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5, justifyContent: "space-between" }}>
        <Typography variant="caption">{selected} section{selected === 1 ? "" : "s"} selected</Typography>
        <Box sx={{ display: "flex", gap: 1 }}>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" onClick={save} disabled={saving}>
            {saving ? "Saving…" : role ? "Save changes" : "Create role"}
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
}

/* ───────── members: assign / remove users ───────── */
function MembersDialog({ role, roles, onClose, notify }: { role: RoleRow; roles: RoleRow[]; onClose: () => void; notify: (m: string, s?: "success" | "error") => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [options, setOptions] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  const loadMembers = useCallback(async () => {
    try {
      const r = await request("GET", api.endpoints.roles.members(role._id));
      setMembers(r.data.users);
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [role._id, notify]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const r = await request("GET", `${api.endpoints.roles.assignableUsers}?search=${encodeURIComponent(search)}`);
        setOptions(r.data.users);
      } catch {
        setOptions([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const assign = async (userId: string, roleId: string | null) => {
    setBusy(true);
    try {
      await request("POST", api.endpoints.roles.assign, { userId, roleId });
      notify(roleId ? "Role assigned — they can open the admin panel now" : "Access removed");
      setPicked(null);
      await loadMembers();
    } catch (e: any) {
      notify(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const otherRole = picked?.adminRole && picked.adminRole._id !== role._id ? picked.adminRole : null;
  const pickedIsAdmin = picked?.role === "admin" && !picked?.adminRole;

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Members · {role.name}</DialogTitle>
      <DialogContent dividers>
        {!role.isActive && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            This role is disabled, so it can’t be assigned and current members have no admin access.
          </Alert>
        )}
        <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
          Add a user
        </Typography>
        <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
          <Autocomplete
            fullWidth
            size="small"
            options={options.filter((o) => !members.some((m) => m._id === o._id))}
            value={picked}
            onChange={(_, v) => setPicked(v)}
            onInputChange={(_, v) => setSearch(v)}
            filterOptions={(x) => x}
            getOptionLabel={(o) => `${o.name} · ${o.email}`}
            isOptionEqualToValue={(a, b) => a._id === b._id}
            noOptionsText="No users found"
            renderOption={(props, o) => (
              <li {...props} key={o._id}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {o.name}
                  </Typography>
                  <Typography variant="caption">
                    {o.email} · {o.role}
                    {o.adminRole ? ` · has role “${o.adminRole.name}”` : ""}
                  </Typography>
                </Box>
              </li>
            )}
            renderInput={(params) => <TextField {...params} placeholder="Search any user by name or email" />}
          />
          <Button variant="contained" startIcon={<PersonAddAlt1RoundedIcon />} disabled={!picked || busy || !role.isActive} onClick={() => picked && assign(picked._id, role._id)} sx={{ whiteSpace: "nowrap" }}>
            Assign
          </Button>
        </Box>
        {otherRole && (
          <Alert severity="info" sx={{ mt: 1 }}>
            This user currently has “{otherRole.name}”. Assigning will replace it (one role per user).
          </Alert>
        )}
        {pickedIsAdmin && (
          <Alert severity="warning" sx={{ mt: 1 }}>
            This user is a full admin. Assigning a role will <b>restrict</b> them to this role’s sections.
          </Alert>
        )}

        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
          Current members ({members.length})
        </Typography>
        {loading ? (
          <Skeleton variant="rounded" height={60} />
        ) : members.length === 0 ? (
          <Typography variant="body2" sx={{ color: "#64748b", py: 1 }}>
            Nobody has this role yet.
          </Typography>
        ) : (
          members.map((m) => (
            <Box key={m._id} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 0.75, gap: 1 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
                <Avatar src={m.avatar || undefined} sx={{ width: 30, height: 30, fontSize: 13, bgcolor: role.color || "#2563eb" }}>
                  {m.name?.charAt(0).toUpperCase()}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                    {m.name}
                  </Typography>
                  <Typography variant="caption" noWrap>
                    {m.email}
                  </Typography>
                </Box>
              </Box>
              <Tooltip title="Remove access">
                <span>
                  <IconButton size="small" color="error" disabled={busy} onClick={() => assign(m._id, null)}>
                    <PersonRemoveRoundedIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          ))
        )}
        <Typography variant="caption" sx={{ display: "block", mt: 1.5, color: "#94a3b8" }}>
          {roles.length} role{roles.length === 1 ? "" : "s"} exist. Removing access returns the user to their normal account (an admin goes back to full admin).
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}
