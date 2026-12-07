"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Chip from "@mui/material/Chip";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TablePagination from "@mui/material/TablePagination";
import Paper from "@mui/material/Paper";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Alert from "@mui/material/Alert";
import InputAdornment from "@mui/material/InputAdornment";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CardGiftcardRoundedIcon from "@mui/icons-material/CardGiftcardRounded";
import PaidRoundedIcon from "@mui/icons-material/PaidRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import RedeemRoundedIcon from "@mui/icons-material/RedeemRounded";
import ScheduleSendRoundedIcon from "@mui/icons-material/ScheduleSendRounded";
import EventBusyRoundedIcon from "@mui/icons-material/EventBusyRounded";

import { api } from "@/lib/api";
import { apiFetch, fmtDate, fmtMoney, timeAgo } from "@/lib/crm";
import { GIFT_DESIGN_ORDER, GIFT_THEMES, GiftDesign, STATUS_LABEL, giftMoney } from "@/lib/giftCards";
import GiftCardVisual from "@/components/gift-cards/GiftCardVisual";
import { EmptyState, PageHeader, PageShell, SectionCard, StatCard, TableSkeleton, ToastProvider, useToast } from "@/components/admin/crm/common";

const gc = api.endpoints.giftCards.admin;

interface LedgerEntry { _id: string; type: string; amount: number; balanceAfter: number; note?: string; at: string; bookingReference?: string; by?: { name: string } }
interface AdminCard {
  _id: string;
  code?: string;
  kind: "value" | "tour";
  amount: number;
  balance: number;
  currency: string;
  tourName?: string;
  travelers?: number;
  design: GiftDesign;
  message?: string;
  sender: { name: string; email: string };
  recipient?: { name?: string; email?: string };
  deliveryMode: string;
  deliveryDate?: string;
  deliveryStatus: string;
  deliveredAt?: string;
  deliveryError?: string;
  deliveryCount?: number;
  status: string;
  activatedAt?: string;
  expiresAt?: string;
  payment?: { method: string; transactionId?: string; status: string; paidAt?: string };
  ledger?: LedgerEntry[];
  adminNotes?: string;
  redeemedBy?: { name: string; email: string }[];
  createdAt: string;
}

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  active: { bg: "#d1fae5", fg: "#047857" },
  redeemed: { bg: "#f1f5f9", fg: "#475569" },
  expired: { bg: "#fef3c7", fg: "#b45309" },
  cancelled: { bg: "#fee2e2", fg: "#b91c1c" },
  pending_payment: { bg: "#e0f2fe", fg: "#0369a1" },
};
const DELIVERY_COLORS: Record<string, { bg: string; fg: string; label: string }> = {
  sent: { bg: "#d1fae5", fg: "#047857", label: "Delivered" },
  scheduled: { bg: "#ede9fe", fg: "#6d28d9", label: "Scheduled" },
  pending: { bg: "#f1f5f9", fg: "#475569", label: "Pending" },
  failed: { bg: "#fee2e2", fg: "#b91c1c", label: "Failed" },
};

const Pill = ({ bg, fg, label }: { bg: string; fg: string; label: string }) => <Chip size="small" label={label} sx={{ bgcolor: bg, color: fg, fontWeight: 600, height: 22 }} />;
const StatusPill = ({ status }: { status: string }) => <Pill {...(STATUS_COLORS[status] || STATUS_COLORS.redeemed)} label={STATUS_LABEL[status] || status} />;
const DeliveryPill = ({ status }: { status: string }) => <Pill {...(DELIVERY_COLORS[status] || DELIVERY_COLORS.pending)} label={(DELIVERY_COLORS[status] || DELIVERY_COLORS.pending).label} />;

const SALE_METHOD = (c: AdminCard) => (c.payment?.method === "complimentary" ? "Complimentary" : "PayPal");

function MonthlyBars({ data }: { data: { _id: string; count: number; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <EmptyState title="No sales yet" body="Monthly sales will appear here once cards are purchased." />;
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "flex-end", gap: 1, height: 130 }}>
        {data.map((d) => (
          <Box key={d._id} sx={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }} title={`${d._id}: ${fmtMoney(d.value)} (${d.count} cards)`}>
            <Box sx={{ bgcolor: "#0f172a", borderRadius: "3px 3px 0 0", height: `${Math.max(3, (d.value / max) * 100)}%` }} />
          </Box>
        ))}
      </Box>
      <Box sx={{ display: "flex", gap: 1, mt: 0.75 }}>
        {data.map((d) => (
          <Typography key={d._id} variant="caption" sx={{ flex: 1, textAlign: "center", color: "#94a3b8", fontSize: "0.65rem" }}>
            {new Date(d._id + "-02").toLocaleDateString("en-US", { month: "short" })}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}

/* ─────────────── Issue complimentary card ─────────────── */
function IssueDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<"value" | "tour">("value");
  const [amount, setAmount] = useState("100");
  const [tours, setTours] = useState<{ _id: string; name: string; price?: { amount?: number } }[]>([]);
  const [tourId, setTourId] = useState("");
  const [travelers, setTravelers] = useState("1");
  const [rName, setRName] = useState("");
  const [rEmail, setREmail] = useState("");
  const [senderName, setSenderName] = useState("Nothing but Adventures");
  const [message, setMessage] = useState("");
  const [design, setDesign] = useState<GiftDesign>("thankyou");
  const [mode, setMode] = useState("now");
  const [date, setDate] = useState("");
  const [months, setMonths] = useState("12");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && kind === "tour" && !tours.length) {
      apiFetch("/tours", { query: { limit: 100 } }).then((r: any) => setTours((r?.data?.tours || r?.data || []).filter((t: any) => t?.price?.amount))).catch(() => {});
    }
  }, [open, kind, tours.length]);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch(gc.issue, {
        method: "POST",
        body: {
          kind,
          amount: kind === "value" ? Number(amount) : undefined,
          tourId: kind === "tour" ? tourId : undefined,
          travelers: Number(travelers) || 1,
          recipient: { name: rName, email: rEmail },
          senderName,
          message,
          design,
          deliveryMode: mode,
          deliveryDate: mode === "scheduled" ? date : undefined,
          validityMonths: Number(months) || 12,
          note,
        },
      });
      toast("Complimentary gift card issued");
      onDone();
      onClose();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Issue complimentary gift card</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 2, fontSize: "0.8125rem" }}>Complimentary cards have no payment attached and are not counted as sales. Use them for goodwill and marketing.</Alert>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={1.5}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField select fullWidth size="small" label="Type" value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <MenuItem value="value">Amount</MenuItem>
              <MenuItem value="tour">Specific adventure</MenuItem>
            </TextField>
          </Grid>
          {kind === "value" ? (
            <Grid size={{ xs: 12, sm: 8 }}>
              <TextField fullWidth size="small" type="number" label="Amount (USD)" value={amount} onChange={(e) => setAmount(e.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } }} />
            </Grid>
          ) : (
            <>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField select fullWidth size="small" label="Adventure" value={tourId} onChange={(e) => setTourId(e.target.value)}>
                  {tours.map((t) => <MenuItem key={t._id} value={t._id}>{t.name} ({giftMoney(t.price?.amount || 0)})</MenuItem>)}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField fullWidth size="small" type="number" label="Travellers" value={travelers} onChange={(e) => setTravelers(e.target.value)} />
              </Grid>
            </>
          )}
          <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="Recipient name" value={rName} onChange={(e) => setRName(e.target.value)} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" type="email" label="Recipient email" value={rEmail} onChange={(e) => setREmail(e.target.value)} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth size="small" label="From (shown on card)" value={senderName} onChange={(e) => setSenderName(e.target.value)} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField select fullWidth size="small" label="Design" value={design} onChange={(e) => setDesign(e.target.value as GiftDesign)}>
              {GIFT_DESIGN_ORDER.map((d) => <MenuItem key={d} value={d}>{GIFT_THEMES[d].label}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={12}><TextField fullWidth size="small" multiline minRows={2} label="Message" value={message} onChange={(e) => setMessage(e.target.value)} slotProps={{ htmlInput: { maxLength: 600 } }} /></Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField select fullWidth size="small" label="Delivery" value={mode} onChange={(e) => setMode(e.target.value)}>
              <MenuItem value="now">Send now</MenuItem>
              <MenuItem value="scheduled">Schedule</MenuItem>
              <MenuItem value="self">Send to me</MenuItem>
            </TextField>
          </Grid>
          {mode === "scheduled" && (
            <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth size="small" type="date" label="Date" value={date} onChange={(e) => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          )}
          <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth size="small" type="number" label="Valid (months)" value={months} onChange={(e) => setMonths(e.target.value)} /></Grid>
          <Grid size={12}><TextField fullWidth size="small" label="Internal note (reason)" value={note} onChange={(e) => setNote(e.target.value)} /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy || (kind === "tour" && !tourId) || (mode !== "self" && !rEmail)}>{busy ? "Issuing…" : "Issue card"}</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ─────────────── Detail drawer ─────────────── */
function DetailDrawer({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [card, setCard] = useState<AdminCard | null>(null);
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState<null | "resend" | "edit" | "adjust" | "extend" | "cancel">(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // form fields shared by small dialogs
  const [resendTo, setResendTo] = useState("");
  const [eName, setEName] = useState("");
  const [eEmail, setEEmail] = useState("");
  const [eNotes, setENotes] = useState("");
  const [eDate, setEDate] = useState("");
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("90");
  const [refund, setRefund] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const r = await apiFetch(gc.get(id));
      setCard(r.data.giftCard);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setCard(null);
    if (id) load();
  }, [id, load]);

  const open = (d: typeof dialog) => {
    if (!card) return;
    setErr(null);
    setResendTo("");
    setEName(card.recipient?.name || "");
    setEEmail(card.recipient?.email || "");
    setENotes(card.adminNotes || "");
    setEDate("");
    setDelta("");
    setReason("");
    setDays("90");
    setRefund(false);
    setDialog(d);
  };

  const run = async (fn: () => Promise<any>, success: string) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      toast(success);
      setDialog(null);
      await load();
      onChanged();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const canAct = card && !["pending_payment"].includes(card.status);
  const live = card && !["pending_payment", "cancelled"].includes(card.status);
  const pct = card ? Math.round((card.balance / card.amount) * 100) : 0;

  const Row = ({ k, v }: { k: string; v?: React.ReactNode }) => (
    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, py: 0.75 }}>
      <Typography variant="body2" sx={{ color: "#64748b" }}>{k}</Typography>
      <Typography variant="body2" sx={{ color: "#0f172a", fontWeight: 500, textAlign: "right", wordBreak: "break-word" }}>{v || "—"}</Typography>
    </Box>
  );

  return (
    <Drawer anchor="right" open={!!id} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: "100%", sm: 480 }, p: 0 } } }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2.5, height: 56, borderBottom: "1px solid #e2e8f0", flexShrink: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Gift card</Typography>
        <IconButton onClick={onClose} size="small" aria-label="Close"><CloseRoundedIcon fontSize="small" /></IconButton>
      </Box>
      {loading && !card ? (
        <TableSkeleton rows={6} cols={2} />
      ) : card ? (
        <Box sx={{ overflowY: "auto", p: 2.5 }}>
          <GiftCardVisual design={card.design} amount={card.amount} currency={card.currency} code={card.code} recipientName={card.recipient?.name} senderName={card.sender.name} tourName={card.tourName} travelers={card.travelers} expiresAt={card.expiresAt} />

          <Box sx={{ display: "flex", gap: 1, mt: 2, alignItems: "center", flexWrap: "wrap" }}>
            <StatusPill status={card.status} />
            <DeliveryPill status={card.deliveryStatus} />
            <Chip size="small" variant="outlined" label={SALE_METHOD(card)} sx={{ height: 22 }} />
          </Box>

          <Box sx={{ mt: 2 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Balance {giftMoney(card.balance, card.currency, 2)}</Typography>
              <Typography variant="caption" sx={{ color: "#64748b" }}>of {giftMoney(card.amount, card.currency, 2)}</Typography>
            </Box>
            <LinearProgress variant="determinate" value={pct} sx={{ height: 6, borderRadius: 3, bgcolor: "#f1f5f9", "& .MuiLinearProgress-bar": { bgcolor: "#0f172a" } }} />
          </Box>

          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 2.5 }}>
            <Button size="small" variant="outlined" onClick={() => open("resend")} disabled={!live}>Resend email</Button>
            <Button size="small" variant="outlined" onClick={() => open("edit")} disabled={!canAct}>Edit</Button>
            <Button size="small" variant="outlined" onClick={() => open("adjust")} disabled={!live}>Adjust balance</Button>
            <Button size="small" variant="outlined" onClick={() => open("extend")} disabled={!live}>Extend expiry</Button>
            <Button size="small" variant="outlined" color="error" onClick={() => open("cancel")} disabled={!live} sx={{ borderColor: "#fecaca", color: "#b91c1c" }}>Cancel card</Button>
          </Box>

          <Divider sx={{ my: 2.5 }} />
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Details</Typography>
          <Row k="Type" v={card.kind === "tour" ? `Adventure: ${card.tourName} × ${card.travelers}` : "Amount"} />
          <Row k="Buyer" v={<>{card.sender.name}<br />{card.sender.email}</>} />
          <Row k="Recipient" v={card.deliveryMode === "self" ? "Buyer (give in person)" : <>{card.recipient?.name}<br />{card.recipient?.email}</>} />
          <Row k="Delivery" v={card.deliveryMode === "scheduled" ? `Scheduled ${fmtDate(card.deliveryDate)}` : card.deliveryMode === "self" ? "To buyer" : "Immediate"} />
          <Row k="Delivered" v={card.deliveredAt ? `${fmtDate(card.deliveredAt, true)} (${card.deliveryCount || 1}×)` : undefined} />
          {card.deliveryError && <Alert severity="error" sx={{ my: 1, fontSize: "0.75rem" }}>{card.deliveryError}</Alert>}
          <Row k="Purchased" v={fmtDate(card.createdAt, true)} />
          <Row k="Expires" v={fmtDate(card.expiresAt)} />
          <Row k="Payment" v={`${SALE_METHOD(card)} · ${card.payment?.status || "—"}`} />
          <Row k="Transaction" v={card.payment?.transactionId && <span style={{ fontFamily: "monospace", fontSize: 12 }}>{card.payment.transactionId}</span>} />
          <Row k="Redeemed by" v={card.redeemedBy?.length ? card.redeemedBy.map((u) => u.name).join(", ") : undefined} />
          {card.message && (
            <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px" }}>
              <Typography variant="caption" sx={{ color: "#64748b" }}>Message from buyer</Typography>
              <Typography variant="body2" sx={{ fontStyle: "italic", mt: 0.25 }}>"{card.message}"</Typography>
            </Box>
          )}
          {card.adminNotes && (
            <Box sx={{ mt: 1.5, p: 1.5, bgcolor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "6px" }}>
              <Typography variant="caption" sx={{ color: "#92400e" }}>Internal note</Typography>
              <Typography variant="body2">{card.adminNotes}</Typography>
            </Box>
          )}

          <Divider sx={{ my: 2.5 }} />
          <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Ledger</Typography>
          {card.ledger?.length ? (
            <Box sx={{ position: "relative", pl: 2.5, "&::before": { content: '""', position: "absolute", left: 5, top: 6, bottom: 6, width: 1, bgcolor: "#e2e8f0" } }}>
              {[...card.ledger].reverse().map((l) => (
                <Box key={l._id} sx={{ position: "relative", pb: 1.75 }}>
                  <Box sx={{ position: "absolute", left: -20, top: 5, width: 9, height: 9, borderRadius: "50%", bgcolor: l.amount < 0 ? "#f59e0b" : "#10b981", border: "2px solid #fff", boxShadow: "0 0 0 1px #e2e8f0" }} />
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, textTransform: "capitalize" }}>{l.type}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: l.amount < 0 ? "#b45309" : "#047857" }}>{l.amount > 0 ? "+" : l.amount < 0 ? "−" : ""}{giftMoney(Math.abs(l.amount), card.currency, 2)}</Typography>
                  </Box>
                  <Typography variant="caption" sx={{ color: "#64748b", display: "block" }}>
                    {fmtDate(l.at, true)} · balance {giftMoney(l.balanceAfter, card.currency, 2)}{l.by ? ` · ${l.by.name}` : ""}
                  </Typography>
                  {(l.note || l.bookingReference) && <Typography variant="caption" sx={{ color: "#475569" }}>{l.note || l.bookingReference}</Typography>}
                </Box>
              ))}
            </Box>
          ) : (
            <Typography variant="body2" sx={{ color: "#94a3b8" }}>No activity yet.</Typography>
          )}
        </Box>
      ) : null}

      {/* resend */}
      <Dialog open={dialog === "resend"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Resend gift card email</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Sends the card to {card?.deliveryMode === "self" ? card?.sender.email : card?.recipient?.email}. To send it somewhere else, enter an email below (this also updates the recipient).</Typography>
          <TextField fullWidth size="small" type="email" label="Different email (optional)" value={resendTo} onChange={(e) => setResendTo(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={() => run(() => apiFetch(gc.resend(card!._id), { method: "POST", body: { to: resendTo || undefined } }), "Email sent")}>{busy ? "Sending…" : "Send"}</Button>
        </DialogActions>
      </Dialog>

      {/* edit */}
      <Dialog open={dialog === "edit"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Edit gift card</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, pt: 0.5 }}>
            <TextField size="small" label="Recipient name" value={eName} onChange={(e) => setEName(e.target.value)} />
            <TextField size="small" type="email" label="Recipient email" value={eEmail} onChange={(e) => setEEmail(e.target.value)} />
            {card && card.deliveryStatus !== "sent" && (
              <TextField size="small" type="date" label="Reschedule delivery" value={eDate} onChange={(e) => setEDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} helperText="Leave empty to keep the current delivery" />
            )}
            <TextField size="small" multiline minRows={2} label="Internal notes" value={eNotes} onChange={(e) => setENotes(e.target.value)} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={() => run(() => apiFetch(gc.update(card!._id), { method: "PATCH", body: { adminNotes: eNotes, recipient: card?.deliveryMode === "self" ? undefined : { name: eName, email: eEmail }, deliveryDate: eDate || undefined } }), "Gift card updated")}>{busy ? "Saving…" : "Save"}</Button>
        </DialogActions>
      </Dialog>

      {/* adjust */}
      <Dialog open={dialog === "adjust"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Adjust balance</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Current balance {giftMoney(card?.balance || 0, card?.currency, 2)}. Use a negative number to deduct. Every adjustment is recorded in the ledger.</Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <TextField size="small" type="number" label="Amount (+ or −)" value={delta} onChange={(e) => setDelta(e.target.value)} />
            <TextField size="small" label="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy || !Number(delta) || !reason.trim()} onClick={() => run(() => apiFetch(gc.adjust(card!._id), { method: "POST", body: { delta: Number(delta), reason } }), "Balance adjusted")}>{busy ? "Saving…" : "Apply"}</Button>
        </DialogActions>
      </Dialog>

      {/* extend */}
      <Dialog open={dialog === "extend"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Extend expiry</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>Currently expires {fmtDate(card?.expiresAt)}. Extending an expired card with balance reactivates it.</Typography>
          <TextField fullWidth size="small" type="number" label="Extend by (days)" value={days} onChange={(e) => setDays(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy || !Number(days)} onClick={() => run(() => apiFetch(gc.extend(card!._id), { method: "POST", body: { days: Number(days) } }), "Expiry extended")}>{busy ? "Saving…" : "Extend"}</Button>
        </DialogActions>
      </Dialog>

      {/* cancel */}
      <Dialog open={dialog === "cancel"} onClose={() => setDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem" }}>Cancel gift card</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mb: 1.5 }}>{err}</Alert>}
          <Typography variant="body2" sx={{ color: "#64748b", mb: 1.5 }}>The code stops working immediately and the remaining {giftMoney(card?.balance || 0, card?.currency, 2)} is removed. This cannot be undone.</Typography>
          <TextField fullWidth size="small" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} sx={{ mb: 1 }} />
          {card?.payment?.method === "paypal" && (card?.balance || 0) > 0 && (
            <FormControlLabel control={<Switch checked={refund} onChange={(e) => setRefund(e.target.checked)} size="small" />} label={<Typography variant="body2">Refund remaining balance ({giftMoney(card.balance, card.currency, 2)}) to the buyer via PayPal</Typography>} />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialog(null)} disabled={busy}>Keep card</Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => apiFetch(gc.cancel(card!._id), { method: "POST", body: { reason, refund } }), refund ? "Card cancelled and refunded" : "Card cancelled")}>{busy ? "Cancelling…" : "Cancel card"}</Button>
        </DialogActions>
      </Dialog>
    </Drawer>
  );
}

/* ─────────────── Page ─────────────── */
function GiftCardsAdmin() {
  const toast = useToast();
  const [stats, setStats] = useState<any>(null);
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("");
  const [delivery, setDelivery] = useState("");
  const [partial, setPartial] = useState(false);
  const [expiringSoon, setExpiringSoon] = useState(false);
  const [sort, setSort] = useState("newest");
  const [selected, setSelected] = useState<string | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadStats = useCallback(() => {
    apiFetch(gc.stats).then((r) => setStats(r.data)).catch(() => {});
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await apiFetch(gc.list, {
        query: { page: page + 1, limit: rowsPerPage, search: debounced, status, kind, delivery, sort, partial: partial || undefined, expiringSoon: expiringSoon || undefined },
      });
      setCards(r.data.giftCards);
      setTotal(r.total ?? r.data.giftCards.length);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, debounced, status, kind, delivery, sort, partial, expiringSoon]);

  useEffect(() => { loadStats(); }, [loadStats]);
  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { setPage(0); }, [debounced, status, kind, delivery, sort, partial, expiringSoon]);

  const refresh = () => { loadStats(); loadList(); };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res: Response = await apiFetch(gc.export, { raw: true });
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `gift-cards-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setExporting(false);
    }
  };

  const byStatus = stats?.byStatus || {};
  const topDesigns = useMemo(() => (stats?.byDesign || []).slice(0, 4), [stats]);

  return (
    <PageShell>
      <PageHeader
        title="Gift Cards"
        subtitle="Sales, outstanding balances, delivery and redemptions"
        actions={
          <>
            <Button size="small" variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportCsv} disabled={exporting}>{exporting ? "Exporting…" : "Export CSV"}</Button>
            <Button size="small" variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setIssueOpen(true)}>Issue complimentary</Button>
          </>
        }
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><StatCard label="Sold" value={fmtMoney(stats?.sold?.value)} hint={`${stats?.sold?.count || 0} paid cards`} icon={<PaidRoundedIcon />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><StatCard label="Outstanding balance" value={fmtMoney(stats?.liability?.value)} hint={`${stats?.liability?.count || 0} active cards`} icon={<AccountBalanceWalletRoundedIcon />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><StatCard label="Redeemed" value={fmtMoney(stats?.redeemed?.value)} hint={`${stats?.redeemed?.count || 0} redemptions`} icon={<RedeemRoundedIcon />} /></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}><StatCard label="Expired value" value={fmtMoney(stats?.expiredValue)} hint="Unspent at expiry" icon={<EventBusyRoundedIcon />} /></Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <SectionCard title="Sales by month (last 12 months)"><MonthlyBars data={stats?.monthly || []} /></SectionCard>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <SectionCard title="Needs attention">
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              {[
                { label: "Scheduled deliveries", value: stats?.pendingDelivery || 0, icon: <ScheduleSendRoundedIcon fontSize="small" />, onClick: () => { setDelivery("scheduled"); setStatus("active"); } },
                { label: "Failed deliveries", value: stats?.failedDelivery || 0, icon: <CardGiftcardRoundedIcon fontSize="small" />, onClick: () => { setDelivery("failed"); setStatus("all"); }, warn: true },
                { label: "Expiring in 30 days", value: stats?.expiringSoon || 0, icon: <EventBusyRoundedIcon fontSize="small" />, onClick: () => setExpiringSoon(true) },
              ].map((r) => (
                <Box key={r.label} component="button" type="button" onClick={r.onClick} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 1.25, border: "1px solid #e2e8f0", borderRadius: "6px", bgcolor: "#fff", cursor: "pointer", font: "inherit", textAlign: "left", "&:hover": { bgcolor: "#f8fafc" } }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: "#475569" }}>{r.icon}<Typography variant="body2">{r.label}</Typography></Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: r.warn && r.value ? "#b91c1c" : "#0f172a" }}>{r.value}</Typography>
                </Box>
              ))}
              <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", pt: 0.5 }}>
                {Object.entries(byStatus).map(([k, v]) => <Chip key={k} size="small" variant="outlined" label={`${STATUS_LABEL[k] || k}: ${v}`} sx={{ height: 22 }} />)}
                {topDesigns.map((d: any) => <Chip key={d._id} size="small" variant="outlined" label={`${GIFT_THEMES[d._id as GiftDesign]?.label || d._id}: ${d.count}`} sx={{ height: 22 }} />)}
              </Box>
            </Box>
          </SectionCard>
        </Grid>
      </Grid>

      {/* filters */}
      <Paper sx={{ p: 1.5, mb: 1.5, display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
        <TextField size="small" placeholder="Search code, buyer or recipient" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: { xs: "100%", sm: 280 }, flex: 1 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> }, htmlInput: { "aria-label": "Search gift cards" } }} />
        <TextField select size="small" label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="all">All</MenuItem>
          {["active", "redeemed", "expired", "cancelled"].map((s) => <MenuItem key={s} value={s}>{STATUS_LABEL[s]}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Type" value={kind} onChange={(e) => setKind(e.target.value)} sx={{ minWidth: 120 }}>
          <MenuItem value="">All</MenuItem>
          <MenuItem value="value">Amount</MenuItem>
          <MenuItem value="tour">Adventure</MenuItem>
        </TextField>
        <TextField select size="small" label="Delivery" value={delivery} onChange={(e) => setDelivery(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="">All</MenuItem>
          {Object.entries(DELIVERY_COLORS).map(([k, v]) => <MenuItem key={k} value={k}>{v.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="newest">Newest</MenuItem>
          <MenuItem value="oldest">Oldest</MenuItem>
          <MenuItem value="amount">Highest value</MenuItem>
          <MenuItem value="balance">Highest balance</MenuItem>
          <MenuItem value="expiry">Expiring soon</MenuItem>
        </TextField>
        <FormControlLabel control={<Switch size="small" checked={partial} onChange={(e) => setPartial(e.target.checked)} />} label={<Typography variant="body2">Partly used</Typography>} />
        <FormControlLabel control={<Switch size="small" checked={expiringSoon} onChange={(e) => setExpiringSoon(e.target.checked)} />} label={<Typography variant="body2">Expiring soon</Typography>} />
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={loadList}>Retry</Button>}>{error}</Alert>}

      <TableContainer component={Paper} sx={{ bgcolor: "#fff" }}>
        {loading && !cards.length ? (
          <TableSkeleton rows={8} cols={7} />
        ) : cards.length === 0 ? (
          <EmptyState title="No gift cards found" body="Try different filters, or issue a complimentary card." />
        ) : (
          <>
            {loading && <LinearProgress sx={{ height: 2 }} />}
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Code</TableCell>
                  <TableCell>Buyer</TableCell>
                  <TableCell>Recipient</TableCell>
                  <TableCell align="right">Value</TableCell>
                  <TableCell sx={{ minWidth: 130 }}>Balance</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Delivery</TableCell>
                  <TableCell>Expires</TableCell>
                  <TableCell>Created</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {cards.map((c) => (
                  <TableRow key={c._id} hover onClick={() => setSelected(c._id)} sx={{ cursor: "pointer" }} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setSelected(c._id)}>
                    <TableCell>
                      <Typography sx={{ fontFamily: "monospace", fontWeight: 600, fontSize: "0.78rem" }}>{c.code || "—"}</Typography>
                      <Typography variant="caption" sx={{ color: "#94a3b8" }}>{c.kind === "tour" ? c.tourName : "Amount"}{c.payment?.method === "complimentary" ? " · complimentary" : ""}</Typography>
                    </TableCell>
                    <TableCell><Typography variant="body2">{c.sender.name}</Typography><Typography variant="caption" sx={{ color: "#94a3b8" }}>{c.sender.email}</Typography></TableCell>
                    <TableCell>{c.deliveryMode === "self" ? <Typography variant="caption" sx={{ color: "#94a3b8" }}>Buyer</Typography> : <><Typography variant="body2">{c.recipient?.name}</Typography><Typography variant="caption" sx={{ color: "#94a3b8" }}>{c.recipient?.email}</Typography></>}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>{giftMoney(c.amount, c.currency)}</TableCell>
                    <TableCell>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>{giftMoney(c.balance, c.currency, 2)}</Typography>
                      <LinearProgress variant="determinate" value={(c.balance / c.amount) * 100} sx={{ height: 4, borderRadius: 2, mt: 0.5, bgcolor: "#f1f5f9", "& .MuiLinearProgress-bar": { bgcolor: "#0f172a" } }} />
                    </TableCell>
                    <TableCell><StatusPill status={c.status} /></TableCell>
                    <TableCell><DeliveryPill status={c.deliveryStatus} /></TableCell>
                    <TableCell>{fmtDate(c.expiresAt)}</TableCell>
                    <TableCell><Typography variant="body2">{fmtDate(c.createdAt)}</Typography><Typography variant="caption" sx={{ color: "#94a3b8" }}>{timeAgo(c.createdAt)}</Typography></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination component="div" count={total} page={page} onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage} onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }} rowsPerPageOptions={[10, 20, 50]} />
          </>
        )}
      </TableContainer>

      <DetailDrawer id={selected} onClose={() => setSelected(null)} onChanged={refresh} />
      <IssueDialog open={issueOpen} onClose={() => setIssueOpen(false)} onDone={refresh} />
    </PageShell>
  );
}

export default function GiftCardsAdminPage() {
  return (
    <ToastProvider>
      <GiftCardsAdmin />
    </ToastProvider>
  );
}
