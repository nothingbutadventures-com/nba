"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import Table from "@mui/material/Table";
import TableHead from "@mui/material/TableHead";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import { crm, SOURCE_LABELS } from "@/lib/crm";
import { useToast } from "@/components/admin/crm/common";
import TagsInput from "./TagsInput";
import { useCrmMeta } from "./useCrmMeta";

const FIELDS: { key: string; label: string; aliases: string[] }[] = [
  { key: "name", label: "Full name", aliases: ["name", "fullname", "full name", "contact", "customer"] },
  { key: "firstName", label: "First name", aliases: ["firstname", "first name", "first"] },
  { key: "lastName", label: "Last name", aliases: ["lastname", "last name", "last", "surname"] },
  { key: "email", label: "Email", aliases: ["email", "e-mail", "emailaddress", "email address", "mail"] },
  { key: "phone", label: "Phone", aliases: ["phone", "mobile", "tel", "telephone", "phone number", "whatsapp", "cell"] },
  { key: "country", label: "Country", aliases: ["country", "nationality"] },
  { key: "city", label: "City", aliases: ["city", "town"] },
  { key: "destination", label: "Destination", aliases: ["destination", "interest", "trip", "tour", "destinationinterest"] },
  { key: "budget", label: "Budget", aliases: ["budget"] },
  { key: "travelers", label: "Travellers", aliases: ["travelers", "travellers", "pax", "guests", "people"] },
  { key: "travelDates", label: "Travel dates", aliases: ["traveldates", "travel dates", "dates", "when"] },
  { key: "tags", label: "Tags", aliases: ["tags", "tag", "labels"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "comments", "message"] },
];

/** RFC4180-ish CSV parser (quotes, escaped quotes, CRLF) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === "," || c === ";" || c === "\t") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

export default function ImportLeadsDialog({ open, onClose, onDone }: Props) {
  const toast = useToast();
  const { meta } = useCrmMeta();
  const fileRef = useRef<HTMLInputElement>(null);
  // standard fields + the workspace's custom fields (sent as cf_<key> row keys)
  const allFields = useMemo(
    () => [
      ...FIELDS,
      ...meta.customFields.map((d) => ({ key: `cf_${d.key}`, label: `${d.label} (custom)`, aliases: [d.key.replace(/_/g, " "), d.label.toLowerCase(), d.key] })),
    ],
    [meta.customFields],
  );
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [source, setSource] = useState("import");
  const [tags, setTags] = useState<string[]>([]);
  const [owner, setOwner] = useState("");
  const [runAutomations, setRunAutomations] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (open) {
      setFileName("");
      setHeaders([]);
      setRows([]);
      setMapping({});
      setSource("import");
      setTags([]);
      setOwner("");
      setRunAutomations(false);
      setResult(null);
    }
  }, [open]);

  const onFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return toast("File is too large (max 8 MB)", "error");
    const parsed = parseCsv(await file.text());
    if (parsed.length < 2) return toast("The file needs a header row and at least one data row", "error");
    const hdr = parsed[0].map((h) => h.trim());
    const auto: Record<string, number> = {};
    allFields.forEach((f) => {
      const idx = hdr.findIndex((h) => f.aliases.includes(h.toLowerCase().replace(/[_-]/g, " ")) || f.aliases.includes(h.toLowerCase().replace(/[\s_-]/g, "")));
      if (idx >= 0) auto[f.key] = idx;
    });
    setFileName(file.name);
    setHeaders(hdr);
    setRows(parsed.slice(1));
    setMapping(auto);
    setResult(null);
  };

  const buildRows = () =>
    rows.map((r) => {
      const o: any = {};
      Object.entries(mapping).forEach(([k, idx]) => {
        if (idx >= 0 && r[idx] !== undefined && r[idx].trim() !== "") o[k] = r[idx].trim();
      });
      return o;
    });

  const valid = (mapping.email !== undefined && mapping.email >= 0) || (mapping.phone !== undefined && mapping.phone >= 0);
  const hasName = ["name", "firstName"].some((k) => mapping[k] !== undefined && mapping[k] >= 0);

  const submit = async () => {
    const payload = buildRows();
    if (payload.length > 5000) return toast("Imports are limited to 5,000 rows. Split the file.", "error");
    setBusy(true);
    try {
      const res = await crm.post("/leads/import", { rows: payload, source, tags, owner: owner || undefined, runAutomations });
      setResult(res.data);
      toast(`Import complete: ${res.data.created} new, ${res.data.updated} updated`);
      onDone();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const preview = buildRows().slice(0, 4);
  const previewKeys = ["name", "firstName", "email", "phone", "destination", "tags", ...meta.customFields.map((d) => `cf_${d.key}`)].filter((k) => mapping[k] !== undefined && mapping[k] >= 0);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Import leads from CSV</DialogTitle>
      <DialogContent>
        {result ? (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, pt: 1 }}>
            <Alert severity="success">
              <b>{result.created}</b> created · <b>{result.updated}</b> merged into existing leads · <b>{result.skipped}</b> skipped (no email/phone)
            </Alert>
            {result.errors?.length > 0 && (
              <Alert severity="warning">
                <b>{result.errors.length}</b> row{result.errors.length > 1 ? "s" : ""} had problems:
                <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 140, overflow: "auto", fontSize: "0.78rem" }}>
                  {result.errors.map((e: any, i: number) => (
                    <li key={i}>
                      Row {e.row}: {e.message}
                    </li>
                  ))}
                </Box>
              </Alert>
            )}
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
            <Box
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onFile(e.dataTransfer.files?.[0]);
              }}
              sx={{ border: "1.5px dashed #cbd5e1", borderRadius: "8px", p: 3, textAlign: "center", cursor: "pointer", bgcolor: "#f8fafc", "&:hover": { borderColor: "#94a3b8" } }}
            >
              <UploadFileRoundedIcon sx={{ color: "#64748b" }} />
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {fileName || "Choose a CSV file or drop it here"}
              </Typography>
              <Typography variant="caption">{rows.length ? `${rows.length} rows detected` : "First row must contain column headers. Max 5,000 rows."}</Typography>
              <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            </Box>

            {headers.length > 0 && (
              <>
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Map columns
                  </Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr 1fr" }, gap: 1.25 }}>
                    {allFields.map((f) => (
                      <TextField key={f.key} select size="small" label={f.label} value={mapping[f.key] ?? -1} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: Number(e.target.value) }))}>
                        <MenuItem value={-1}>
                          <em>Don&apos;t import</em>
                        </MenuItem>
                        {headers.map((h, i) => (
                          <MenuItem key={i} value={i}>
                            {h || `Column ${i + 1}`}
                          </MenuItem>
                        ))}
                      </TextField>
                    ))}
                  </Box>
                  {!valid && <Alert severity="warning" sx={{ mt: 1.5 }}>Map at least an Email or Phone column.</Alert>}
                  {valid && !hasName && <Alert severity="info" sx={{ mt: 1.5 }}>No name column mapped; names will be derived from the email address.</Alert>}
                </Box>

                <Box sx={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: "6px" }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        {previewKeys.map((k) => (
                          <TableCell key={k}>{allFields.find((f) => f.key === k)?.label}</TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {preview.map((p, i) => (
                        <TableRow key={i}>
                          {previewKeys.map((k) => (
                            <TableCell key={k}>{p[k] || "—"}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>

                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
                  <TextField select size="small" label="Lead source" value={source} onChange={(e) => setSource(e.target.value)}>
                    {Object.entries(SOURCE_LABELS).map(([k, l]) => (
                      <MenuItem key={k} value={k}>
                        {l}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField select size="small" label="Assign owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
                    <MenuItem value="">Unassigned</MenuItem>
                    {meta.team.map((m) => (
                      <MenuItem key={m._id} value={m._id}>
                        {m.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Box sx={{ gridColumn: { sm: "1 / -1" } }}>
                    <TagsInput value={tags} onChange={setTags} options={meta.tags} label="Tag every imported lead" />
                  </Box>
                  <FormControlLabel sx={{ gridColumn: { sm: "1 / -1" } }} control={<Checkbox size="small" checked={runAutomations} onChange={(e) => setRunAutomations(e.target.checked)} />} label={<Typography variant="body2">Run active automations for new leads (e.g. welcome emails)</Typography>} />
                </Box>
              </>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {result ? "Close" : "Cancel"}
        </Button>
        {!result && (
          <Button variant="contained" onClick={submit} disabled={busy || !rows.length || !valid}>
            {busy ? "Importing…" : `Import ${rows.length || ""} leads`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
