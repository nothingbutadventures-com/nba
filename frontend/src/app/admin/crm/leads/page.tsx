"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import InputAdornment from "@mui/material/InputAdornment";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TablePagination from "@mui/material/TablePagination";
import Checkbox from "@mui/material/Checkbox";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Badge from "@mui/material/Badge";
import Menu from "@mui/material/Menu";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import LinearProgress from "@mui/material/LinearProgress";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import PhoneRoundedIcon from "@mui/icons-material/PhoneRounded";
import UnsubscribeRoundedIcon from "@mui/icons-material/UnsubscribeRounded";
import { crm, Lead, STAGES, STAGE_META, SOURCE_LABELS, fmtMoney, timeAgo, initials } from "@/lib/crm";
import { PageShell, PageHeader, StageChip, ScoreBadge, EmptyState, TableSkeleton, ConfirmDialog, useToast } from "@/components/admin/crm/common";
import LeadFormDialog from "@/components/admin/crm/LeadFormDialog";
import ImportLeadsDialog from "@/components/admin/crm/ImportLeadsDialog";
import TagsInput from "@/components/admin/crm/TagsInput";
import LostReasonDialog from "@/components/admin/crm/LostReasonDialog";
import { useCrmMeta, CustomFieldDef } from "@/components/admin/crm/useCrmMeta";
import DuplicatesDialog from "@/components/admin/crm/DuplicatesDialog";
import CustomFieldInput, { formatCustomValue } from "@/components/admin/crm/CustomFieldInput";
import { crmGetAbortable, isAbort } from "@/lib/crmAbort";

interface Filters {
  stages: string[];
  sources: string[];
  owner: string;
  tags: string[];
  temperature: string;
  hasPhone: boolean;
  subscribed: string;
  destination: string;
  createdAfter: string;
  createdBefore: string;
  cf: Record<string, string>;
}

const EMPTY: Filters = { stages: [], sources: [], owner: "", tags: [], temperature: "", hasPhone: false, subscribed: "", destination: "", createdAfter: "", createdBefore: "", cf: {} };

const toApi = (f: Filters, search: string) => ({
  search: search || undefined,
  stages: f.stages,
  sources: f.sources,
  owner: f.owner || undefined,
  tags: f.tags,
  temperature: f.temperature || undefined,
  hasPhone: f.hasPhone ? true : undefined,
  subscribed: f.subscribed || undefined,
  destination: f.destination || undefined,
  createdAfter: f.createdAfter || undefined,
  createdBefore: f.createdBefore ? `${f.createdBefore}T23:59:59` : undefined,
  // custom-field filters travel as cf_<key>=value (also valid inside saved segments)
  ...Object.fromEntries(Object.entries(f.cf).filter(([, v]) => v !== "").map(([k, v]) => [`cf_${k}`, v])),
});

const activeCount = (f: Filters) => [f.stages.length, f.sources.length, f.owner, f.tags.length, f.temperature, f.hasPhone, f.subscribed, f.destination, f.createdAfter, f.createdBefore, ...Object.values(f.cf)].filter(Boolean).length;

type BulkKind = "assign" | "stage" | "add_tag" | "remove_tag" | "enroll" | null;

function LeadsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const { meta } = useCrmMeta();

  const [filters, setFilters] = useState<Filters>(() => ({
    ...EMPTY,
    stages: sp.get("stage") ? [sp.get("stage") as string] : [],
    temperature: sp.get("temperature") || "",
    sources: sp.get("source") ? [sp.get("source") as string] : [],
  }));
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(25);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(activeCount(filters) > 0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [segments, setSegments] = useState<any[]>([]);
  const [segMenu, setSegMenu] = useState<HTMLElement | null>(null);
  const [saveSegOpen, setSaveSegOpen] = useState(false);
  const [segName, setSegName] = useState("");
  const [bulk, setBulk] = useState<BulkKind>(null);
  const [bulkValue, setBulkValue] = useState("");
  const [bulkTags, setBulkTags] = useState<string[]>([]);
  const [lostOpen, setLostOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "delete" | "archive" | "unsubscribe">(null);
  const [automations, setAutomations] = useState<any[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const query = useMemo(() => toApi(filters, debounced), [filters, debounced]);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctl = new AbortController();
    abortRef.current = ctl;
    setLoading(true);
    try {
      const res = await crmGetAbortable("/leads", { ...query, sort, page: page + 1, limit }, ctl.signal);
      setLeads(res.data.leads);
      setTotal(res.total ?? res.data.leads.length);
      setLoading(false);
    } catch (e: any) {
      if (isAbort(e)) return; // superseded by a newer request; keep the spinner for it
      toast(e.message, "error");
      setLoading(false);
    }
  }, [query, sort, page, limit, toast]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  useEffect(() => {
    setPage(0);
    setSelected(new Set());
    setAllMatching(false);
  }, [query, sort, limit]);

  const loadSegments = useCallback(() => crm.get("/segments").then((r) => setSegments(r.data.segments)).catch(() => {}), []);
  useEffect(() => {
    loadSegments();
  }, [loadSegments]);

  const setF = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));

  const pageIds = leads.map((l) => l._id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const count = allMatching ? total : selected.size;

  const toggleAll = () => {
    setAllMatching(false);
    setSelected((s) => {
      const n = new Set(s);
      if (allOnPage) pageIds.forEach((id) => n.delete(id));
      else pageIds.forEach((id) => n.add(id));
      return n;
    });
  };

  const openLead = useCallback((id: string) => router.push(`/admin/crm/leads/${id}`), [router]);
  const toggleOne = useCallback((id: string) => {
    setAllMatching(false);
    setSelected((s) => {
      const x = new Set(s);
      x.has(id) ? x.delete(id) : x.add(id);
      return x;
    });
  }, []);

  const runBulk = async (action: string, value?: any, extra: any = {}) => {
    setBulkBusy(true);
    try {
      const body: any = { action, value, ...extra };
      if (allMatching) body.filters = { ...query, archived: undefined };
      else body.ids = Array.from(selected);
      const res = await crm.post("/leads/bulk", body);
      toast(`${res.data.affected} lead${res.data.affected === 1 ? "" : "s"} updated`);
      setBulk(null);
      setConfirm(null);
      setLostOpen(false);
      setSelected(new Set());
      setAllMatching(false);
      load();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBulkBusy(false);
    }
  };

  const openBulk = (k: BulkKind) => {
    setBulk(k);
    setBulkValue("");
    setBulkTags([]);
    if (k === "enroll")
      crm.get("/automations").then((r) => setAutomations(r.data.automations)).catch(() => {});
  };

  const confirmBulkDialog = () => {
    if (bulk === "assign") return runBulk("assign", bulkValue || null);
    if (bulk === "stage") {
      if (!bulkValue) return;
      if (bulkValue === "lost") return setLostOpen(true);
      return runBulk("stage", bulkValue);
    }
    if (bulk === "add_tag" || bulk === "remove_tag") {
      if (!bulkTags.length) return;
      return (async () => {
        // API takes one tag per call
        setBulkBusy(true);
        try {
          for (const t of bulkTags) {
            const body: any = { action: bulk, value: t };
            if (allMatching) body.filters = { ...query };
            else body.ids = Array.from(selected);
            await crm.post("/leads/bulk", body);
          }
          toast(`Tags updated on ${count} leads`);
          setBulk(null);
          setSelected(new Set());
          setAllMatching(false);
          load();
        } catch (e: any) {
          toast(e.message, "error");
        } finally {
          setBulkBusy(false);
        }
      })();
    }
    if (bulk === "enroll" && bulkValue) return runBulk("enroll", bulkValue);
  };

  const saveSegment = async () => {
    if (!segName.trim()) return;
    try {
      await crm.post("/segments", { name: segName.trim(), filters: { ...toApi(filters, debounced) } });
      toast("Segment saved");
      setSaveSegOpen(false);
      setSegName("");
      loadSegments();
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const applySegment = (s: any) => {
    const f = s.filters || {};
    const arr = (v: any) => (Array.isArray(v) ? v : v ? String(v).split(",") : []);
    setFilters({
      ...EMPTY,
      stages: arr(f.stages ?? f.stage),
      sources: arr(f.sources ?? f.source),
      owner: f.owner || "",
      tags: arr(f.tags ?? f.tag),
      temperature: f.temperature || "",
      hasPhone: f.hasPhone === true || f.hasPhone === "true",
      subscribed: f.subscribed === undefined ? "" : String(f.subscribed),
      destination: f.destination || "",
      createdAfter: f.createdAfter || "",
      createdBefore: f.createdBefore ? String(f.createdBefore).slice(0, 10) : "",
      cf: Object.fromEntries(Object.entries(f).filter(([k, v]) => k.startsWith("cf_") && v !== undefined && v !== "").map(([k, v]) => [k.slice(3), String(v)])),
    });
    setSearch(f.search || "");
    setShowFilters(true);
    setSegMenu(null);
  };

  const deleteSegment = async (id: string) => {
    try {
      await crm.del(`/segments/${id}`);
      loadSegments();
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const exportCsv = async () => {
    try {
      await crm.download("/leads/export", { ...query, sort }, `leads-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  const n = activeCount(filters);
  const listFields = meta.customFields.filter((d) => d.showInList);

  return (
    <PageShell>
      <PageHeader
        title="Leads"
        subtitle={`${total.toLocaleString()} lead${total === 1 ? "" : "s"}${n || debounced ? " match your filters" : ""}`}
        actions={
          <>
            <Button size="small" variant="outlined" startIcon={<BookmarkBorderRoundedIcon />} onClick={(e) => setSegMenu(e.currentTarget)}>
              Segments{segments.length ? ` (${segments.length})` : ""}
            </Button>
            <Button size="small" variant="outlined" startIcon={<ContentCopyRoundedIcon />} onClick={() => setDupOpen(true)}>
              Find duplicates
            </Button>
            <Button size="small" variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportCsv}>
              Export
            </Button>
            <Button size="small" variant="outlined" startIcon={<UploadFileRoundedIcon />} onClick={() => setImportOpen(true)}>
              Import
            </Button>
            <Button size="small" variant="contained" startIcon={<PersonAddAltRoundedIcon />} onClick={() => setAddOpen(true)}>
              Add lead
            </Button>
          </>
        }
      />

      <Card sx={{ mb: 2 }}>
        <Box sx={{ p: 1.5, display: "flex", gap: 1.25, alignItems: "center", flexWrap: "wrap" }}>
          <TextField
            size="small"
            placeholder="Search name, email, phone, destination or tag"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flex: 1, minWidth: 220 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" sx={{ color: "#94a3b8" }} /></InputAdornment> } }}
          />
          <TextField select size="small" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="newest">Newest first</MenuItem>
            <MenuItem value="oldest">Oldest first</MenuItem>
            <MenuItem value="score">Highest score</MenuItem>
            <MenuItem value="activity">Recent activity</MenuItem>
            <MenuItem value="value">Deal value</MenuItem>
            <MenuItem value="followup">Follow-up date</MenuItem>
            <MenuItem value="name">Name A–Z</MenuItem>
          </TextField>
          <Badge badgeContent={n} color="primary" invisible={!n}>
            <Button size="small" variant="outlined" startIcon={<FilterListRoundedIcon />} onClick={() => setShowFilters((s) => !s)}>
              Filters
            </Button>
          </Badge>
        </Box>
        {loading && leads.length > 0 && <LinearProgress sx={{ height: 2 }} />}
        <Collapse in={showFilters}>
          <Box sx={{ p: 1.5, pt: 0.5, borderTop: "1px solid #f1f5f9", display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" }, gap: 1.5 }}>
            <MultiSelect label="Stage" value={filters.stages} onChange={(v) => setF("stages", v)} options={STAGES.map((s) => ({ value: s, label: STAGE_META[s].label }))} />
            <MultiSelect label="Source" value={filters.sources} onChange={(v) => setF("sources", v)} options={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))} />
            <TextField select size="small" label="Owner" value={filters.owner} onChange={(e) => setF("owner", e.target.value)}>
              <MenuItem value="">Anyone</MenuItem>
              <MenuItem value="unassigned">Unassigned</MenuItem>
              {meta.team.map((m) => (
                <MenuItem key={m._id} value={m._id}>
                  {m.name}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Lead temperature" value={filters.temperature} onChange={(e) => setF("temperature", e.target.value)}>
              <MenuItem value="">Any</MenuItem>
              <MenuItem value="hot">Hot (70+)</MenuItem>
              <MenuItem value="warm">Warm (40–69)</MenuItem>
              <MenuItem value="cold">Cold (under 40)</MenuItem>
            </TextField>
            <TagsInput value={filters.tags} onChange={(v) => setF("tags", v)} options={meta.tags} label="Has any tag" />
            <TextField size="small" label="Destination contains" value={filters.destination} onChange={(e) => setF("destination", e.target.value)} />
            <TextField size="small" label="Created from" type="date" value={filters.createdAfter} onChange={(e) => setF("createdAfter", e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" label="Created until" type="date" value={filters.createdBefore} onChange={(e) => setF("createdBefore", e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField select size="small" label="Email consent" value={filters.subscribed} onChange={(e) => setF("subscribed", e.target.value)}>
              <MenuItem value="">Any</MenuItem>
              <MenuItem value="true">Subscribed</MenuItem>
              <MenuItem value="false">Unsubscribed</MenuItem>
            </TextField>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Chip clickable size="small" icon={<PhoneRoundedIcon />} label="Has phone number" onClick={() => setF("hasPhone", !filters.hasPhone)} color={filters.hasPhone ? "primary" : "default"} variant={filters.hasPhone ? "filled" : "outlined"} />
            </Box>
            {meta.customFields.filter((d) => ["select", "text", "email", "phone", "url", "textarea", "number", "currency", "date"].includes(d.type)).map((d) => (
              <CustomFieldFilter key={d.key} def={d} value={filters.cf[d.key] || ""} onChange={(v) => setFilters((f) => ({ ...f, cf: { ...f.cf, [d.key]: v } }))} />
            ))}
            <Box sx={{ gridColumn: { lg: "span 3" }, display: "flex", gap: 1, justifyContent: "flex-end", alignItems: "center" }}>
              {n > 0 && (
                <>
                  <Button size="small" onClick={() => setSaveSegOpen(true)}>
                    Save as segment
                  </Button>
                  <Button size="small" onClick={() => setFilters(EMPTY)}>
                    Clear all
                  </Button>
                </>
              )}
            </Box>
          </Box>
        </Collapse>
      </Card>

      {/* Bulk bar */}
      {count > 0 && (
        <Card sx={{ mb: 2, p: 1.25, display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", bgcolor: "#0f172a", borderColor: "#0f172a" }}>
          <Typography variant="body2" sx={{ color: "#fff", fontWeight: 600, mr: 1 }}>
            {count.toLocaleString()} selected
          </Typography>
          {!allMatching && allOnPage && total > leads.length && (
            <Button size="small" sx={{ color: "#93c5fd" }} onClick={() => setAllMatching(true)}>
              Select all {total.toLocaleString()} matching
            </Button>
          )}
          {[
            ["Assign owner", () => openBulk("assign")],
            ["Change stage", () => openBulk("stage")],
            ["Add tag", () => openBulk("add_tag")],
            ["Remove tag", () => openBulk("remove_tag")],
            ["Enroll in automation", () => openBulk("enroll")],
          ].map(([l, fn]) => (
            <Button key={l as string} size="small" variant="outlined" onClick={fn as () => void} sx={{ color: "#fff", borderColor: "#475569", "&:hover": { borderColor: "#94a3b8", bgcolor: "#1e293b" } }}>
              {l as string}
            </Button>
          ))}
          <Button size="small" variant="outlined" onClick={() => runBulk("subscribe")} sx={{ color: "#fff", borderColor: "#475569" }}>
            Subscribe
          </Button>
          <Button size="small" variant="outlined" onClick={() => setConfirm("unsubscribe")} sx={{ color: "#fff", borderColor: "#475569" }}>
            Unsubscribe
          </Button>
          <Button size="small" variant="outlined" onClick={() => setConfirm("archive")} sx={{ color: "#fff", borderColor: "#475569" }}>
            Archive
          </Button>
          <Button size="small" variant="outlined" onClick={() => setConfirm("delete")} sx={{ color: "#fca5a5", borderColor: "#7f1d1d" }}>
            Delete
          </Button>
          <Box sx={{ flex: 1 }} />
          <IconButton size="small" onClick={() => { setSelected(new Set()); setAllMatching(false); }} sx={{ color: "#94a3b8" }}>
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Card>
      )}

      <Card>
        <TableContainer sx={{ border: 0, borderRadius: 0 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox size="small" checked={allOnPage} indeterminate={!allOnPage && pageIds.some((id) => selected.has(id))} onChange={toggleAll} />
                </TableCell>
                <TableCell>Lead</TableCell>
                <TableCell>Stage</TableCell>
                <TableCell>Score</TableCell>
                <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Source</TableCell>
                <TableCell sx={{ display: { xs: "none", lg: "table-cell" } }}>Interest</TableCell>
                <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>Owner</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", lg: "table-cell" } }}>Value</TableCell>
                {listFields.map((d) => (
                  <TableCell key={d.key} sx={{ display: { xs: "none", lg: "table-cell" }, whiteSpace: "nowrap" }}>{d.label}</TableCell>
                ))}
                <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Activity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {leads.map((l) => (
                <LeadRow key={l._id} lead={l} checked={selected.has(l._id) || allMatching} dim={loading} listFields={listFields} onOpen={openLead} onToggle={toggleOne} />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {loading && leads.length === 0 && <TableSkeleton rows={8} cols={6} />}
        {!loading && leads.length === 0 && (
          <EmptyState
            title={n || debounced ? "No leads match these filters" : "No leads yet"}
            body={n || debounced ? "Try removing a filter or searching for something else." : "Add a lead, import a CSV, or sync your existing customers from the overview page."}
            action={
              n || debounced ? (
                <Button size="small" onClick={() => { setFilters(EMPTY); setSearch(""); }}>
                  Clear filters
                </Button>
              ) : (
                <Button size="small" variant="contained" onClick={() => setAddOpen(true)}>
                  Add lead
                </Button>
              )
            }
          />
        )}
        <TablePagination component="div" count={total} page={page} onPageChange={(_, p) => setPage(p)} rowsPerPage={limit} onRowsPerPageChange={(e) => setLimit(parseInt(e.target.value, 10))} rowsPerPageOptions={[25, 50, 100]} sx={{ borderTop: "1px solid #f1f5f9" }} />
      </Card>

      {/* Segments menu */}
      <Menu anchorEl={segMenu} open={!!segMenu} onClose={() => setSegMenu(null)} slotProps={{ paper: { sx: { minWidth: 260, maxHeight: 360 } } }}>
        {segments.length === 0 && (
          <Box sx={{ px: 2, py: 1.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              No saved segments
            </Typography>
            <Typography variant="caption">Apply filters, then choose &quot;Save as segment&quot;.</Typography>
          </Box>
        )}
        {segments.map((s) => (
          <MenuItem key={s._id} onClick={() => applySegment(s)} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {s.name}
              </Typography>
              <Typography variant="caption">{s.count} leads</Typography>
            </Box>
            <IconButton size="small" onClick={(e) => { e.stopPropagation(); deleteSegment(s._id); }}>
              <CloseRoundedIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </MenuItem>
        ))}
      </Menu>

      <Dialog open={saveSegOpen} onClose={() => setSaveSegOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Save segment</DialogTitle>
        <DialogContent>
          <TextField autoFocus size="small" fullWidth label="Segment name" value={segName} onChange={(e) => setSegName(e.target.value)} sx={{ mt: 1 }} helperText="Use segments to target campaigns and automations." />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setSaveSegOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveSegment} disabled={!segName.trim()}>Save</Button>
        </DialogActions>
      </Dialog>

      {/* Bulk value dialog */}
      <Dialog open={!!bulk} onClose={() => setBulk(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>
          {bulk === "assign" && "Assign owner"}
          {bulk === "stage" && "Change stage"}
          {bulk === "add_tag" && "Add tags"}
          {bulk === "remove_tag" && "Remove tags"}
          {bulk === "enroll" && "Enroll in automation"}
          <Typography variant="caption" sx={{ display: "block", fontWeight: 400 }}>{count.toLocaleString()} leads</Typography>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            {bulk === "assign" && (
              <TextField select fullWidth size="small" label="Owner" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>
                <MenuItem value="">Unassign</MenuItem>
                {meta.team.map((m) => <MenuItem key={m._id} value={m._id}>{m.name}</MenuItem>)}
              </TextField>
            )}
            {bulk === "stage" && (
              <TextField select fullWidth size="small" label="Stage" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>
                {STAGES.map((s) => <MenuItem key={s} value={s}>{STAGE_META[s].label}</MenuItem>)}
              </TextField>
            )}
            {(bulk === "add_tag" || bulk === "remove_tag") && <TagsInput value={bulkTags} onChange={setBulkTags} options={meta.tags} />}
            {bulk === "enroll" && (
              <TextField select fullWidth size="small" label="Automation" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} helperText={automations.length === 0 ? "No automations yet. Create one first." : "Leads already in this automation are skipped."}>
                {automations.map((a) => <MenuItem key={a._id} value={a._id}>{a.name}{a.isActive ? "" : " (paused)"}</MenuItem>)}
              </TextField>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setBulk(null)} disabled={bulkBusy}>Cancel</Button>
          <Button variant="contained" onClick={confirmBulkDialog} disabled={bulkBusy || (bulk === "stage" && !bulkValue) || (bulk === "enroll" && !bulkValue) || ((bulk === "add_tag" || bulk === "remove_tag") && !bulkTags.length)}>
            {bulkBusy ? "Applying…" : "Apply"}
          </Button>
        </DialogActions>
      </Dialog>

      <LostReasonDialog open={lostOpen} onClose={() => setLostOpen(false)} onConfirm={(reason) => runBulk("stage", "lost", { reason })} />

      <ConfirmDialog
        open={!!confirm}
        danger={confirm === "delete"}
        title={confirm === "delete" ? `Delete ${count.toLocaleString()} leads?` : confirm === "archive" ? `Archive ${count.toLocaleString()} leads?` : `Unsubscribe ${count.toLocaleString()} leads?`}
        body={confirm === "delete" ? "This permanently removes the leads along with their activity history and tasks. This cannot be undone." : confirm === "archive" ? "Archived leads are hidden from the CRM but not deleted." : "They will no longer receive marketing emails."}
        confirmLabel={confirm === "delete" ? "Delete" : confirm === "archive" ? "Archive" : "Unsubscribe"}
        loading={bulkBusy}
        onClose={() => setConfirm(null)}
        onConfirm={() => runBulk(confirm as string)}
      />

      <LeadFormDialog open={addOpen} onClose={() => setAddOpen(false)} onCreated={(l) => router.push(`/admin/crm/leads/${l._id}`)} />
      <ImportLeadsDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={load} />
      <DuplicatesDialog open={dupOpen} onClose={() => setDupOpen(false)} onMerged={load} />
    </PageShell>
  );
}

interface RowProps {
  lead: Lead & { custom?: Record<string, any> };
  checked: boolean;
  dim: boolean;
  listFields: CustomFieldDef[];
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
}

const LeadRow = React.memo(function LeadRow({ lead: l, checked, dim, listFields, onOpen, onToggle }: RowProps) {
  const due = l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= new Date();
  return (
    <TableRow hover selected={checked} sx={{ cursor: "pointer", opacity: dim ? 0.6 : 1 }} onClick={() => onOpen(l._id)}>
      <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
        <Checkbox size="small" checked={checked} onChange={() => onToggle(l._id)} />
      </TableCell>
      <TableCell>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <Avatar sx={{ width: 30, height: 30, fontSize: "0.72rem", bgcolor: "#f1f5f9", color: "#0f172a", fontWeight: 700 }}>{initials(l.name)}</Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600, maxWidth: 220 }}>
                {l.name}
              </Typography>
              {!l.subscribed && (
                <Tooltip title="Unsubscribed from email">
                  <UnsubscribeRoundedIcon sx={{ fontSize: 14, color: "#94a3b8" }} />
                </Tooltip>
              )}
            </Box>
            <Typography variant="caption" noWrap sx={{ display: "block", maxWidth: 240 }}>
              {l.email || l.phone || "—"}
            </Typography>
          </Box>
        </Box>
      </TableCell>
      <TableCell>
        <StageChip stage={l.stage} />
      </TableCell>
      <TableCell>
        <ScoreBadge score={l.score} />
      </TableCell>
      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>{SOURCE_LABELS[l.source] || l.source}</TableCell>
      <TableCell sx={{ display: { xs: "none", lg: "table-cell" }, maxWidth: 180 }}>
        <Typography variant="body2" noWrap>
          {l.destinationInterest || "—"}
        </Typography>
        {l.tags.length > 0 && (
          <Typography variant="caption" noWrap sx={{ display: "block" }}>
            {l.tags.slice(0, 3).join(" · ")}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ display: { xs: "none", md: "table-cell" } }}>{l.owner?.name || <Typography variant="caption">Unassigned</Typography>}</TableCell>
      <TableCell align="right" sx={{ display: { xs: "none", lg: "table-cell" } }}>
        {l.dealValue ? fmtMoney(l.dealValue) : "—"}
      </TableCell>
      {listFields.map((d) => (
        <TableCell key={d.key} sx={{ display: { xs: "none", lg: "table-cell" }, maxWidth: 160 }}>
          <Typography variant="body2" noWrap>
            {formatCustomValue(d, l.custom?.[d.key])}
          </Typography>
        </TableCell>
      ))}
      <TableCell sx={{ display: { xs: "none", sm: "table-cell" }, whiteSpace: "nowrap" }}>
        <Typography variant="body2">{timeAgo(l.lastActivityAt || l.createdAt)}</Typography>
        {l.nextFollowUpAt && (
          <Typography variant="caption" sx={{ color: due ? "#b91c1c" : "#64748b", fontWeight: due ? 600 : 400 }}>
            Follow-up {timeAgo(l.nextFollowUpAt)}
          </Typography>
        )}
      </TableCell>
    </TableRow>
  );
});

function CustomFieldFilter({ def, value, onChange }: { def: CustomFieldDef; value: string; onChange: (v: string) => void }) {
  if (def.type === "select") {
    return (
      <TextField select size="small" label={def.label} value={value} onChange={(e) => onChange(e.target.value)}>
        <MenuItem value="">Any</MenuItem>
        {(def.options || []).map((o) => (
          <MenuItem key={o} value={o}>
            {o}
          </MenuItem>
        ))}
      </TextField>
    );
  }
  return <CustomFieldInput def={{ ...def, required: false, helpText: undefined, type: def.type === "textarea" ? "text" : def.type === "currency" ? "number" : def.type }} value={value} onChange={onChange} />;
}

function MultiSelect({ label, value, onChange, options }: { label: string; value: string[]; onChange: (v: string[]) => void; options: { value: string; label: string }[] }) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      onChange={(e) => onChange(typeof e.target.value === "string" ? (e.target.value as string).split(",") : (e.target.value as unknown as string[]))}
      slotProps={{ select: { multiple: true, renderValue: (v: unknown) => ((v as string[]).length ? (v as string[]).map((x) => options.find((o) => o.value === x)?.label || x).join(", ") : "Any") } }}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value} dense>
          <Checkbox size="small" checked={value.includes(o.value)} sx={{ py: 0 }} />
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <LeadsInner />
    </Suspense>
  );
}
