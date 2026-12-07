"use client";

import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

export interface PublicFormField {
  key: string;
  label: string;
  type: "text" | "email" | "phone" | "textarea" | "number" | "date" | "select" | "multiselect" | "checkbox";
  required?: boolean;
  placeholder?: string;
  options?: string[];
  mapTo?: string;
}

export interface PublicFormConfig {
  name: string;
  slug: string;
  fields: PublicFormField[];
  settings: {
    title?: string;
    subtitle?: string;
    submitLabel?: string;
    successMessage?: string;
    redirectUrl?: string;
    requireConsent?: boolean;
    consentText?: string;
    accent?: string;
  };
}

interface Props {
  /** Pass a config to render without fetching (admin preview) */
  config?: PublicFormConfig;
  slug?: string;
  /** Disables submission (admin preview) */
  preview?: boolean;
}

type Values = Record<string, string | string[] | boolean>;

const inputCls =
  "w-full rounded-[10px] border bg-white px-4 py-3 text-[15px] text-[#1A1A1A] placeholder:text-[#3F3F42]/40 outline-none transition focus:ring-2 disabled:opacity-60";

export default function PublicLeadForm({ config: given, slug, preview }: Props) {
  const [config, setConfig] = useState<PublicFormConfig | null>(given || null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">(given ? "ready" : "loading");
  const [values, setValues] = useState<Values>({});
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ message: string } | null>(null);

  useEffect(() => {
    if (given) {
      setConfig(given);
      setState("ready");
    }
  }, [given]);

  useEffect(() => {
    if (given || !slug) return;
    let alive = true;
    fetch(`${api.baseURL}/crm/public/forms/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!alive) return;
        if (!r.ok || !j?.data?.form) return setState("unavailable");
        setConfig(j.data.form);
        setState("ready");
      })
      .catch(() => alive && setState("unavailable"));
    return () => {
      alive = false;
    };
  }, [given, slug]);

  const accent = config?.settings?.accent || "#254B02";
  const fields = useMemo(() => config?.fields || [], [config]);

  const setValue = (key: string, v: string | string[] | boolean) => {
    setValues((p) => ({ ...p, [key]: v }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: "" }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    for (const f of fields) {
      const v = values[f.key];
      const empty = v === undefined || v === "" || (Array.isArray(v) && !v.length) || v === false;
      if (f.required && empty) e[f.key] = f.type === "checkbox" ? "Please tick this box to continue" : `${f.label} is required`;
      else if (!empty && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) e[f.key] = "Please enter a valid email address";
    }
    if (config?.settings?.requireConsent && !consent) e.__consent = "Please accept to continue";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (preview || !config) return;
    setFormError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      const qs = new URLSearchParams(window.location.search);
      const utm: Record<string, string> = {};
      ["source", "medium", "campaign", "content", "term"].forEach((k) => {
        const v = qs.get(`utm_${k}`);
        if (v) utm[k] = v;
      });
      const res = await fetch(`${api.baseURL}/crm/public/forms/${encodeURIComponent(config.slug)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values,
          consent,
          utm,
          referrer: document.referrer || undefined,
          landingPage: window.location.href,
          website: honeypot,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Something went wrong. Please try again.");
      setDone({ message: json?.data?.message || config.settings.successMessage || "Thanks! We'll be in touch very soon." });
      const redirect = json?.data?.redirectUrl || config.settings.redirectUrl;
      if (redirect && /^https?:\/\//i.test(redirect)) {
        setTimeout(() => {
          window.location.href = redirect;
        }, 1500);
      }
    } catch (err: any) {
      setFormError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (state === "loading") {
    return (
      <div className="w-full max-w-[560px] mx-auto rounded-[16px] bg-[#f4ecd9]/30 p-8 animate-pulse font-outfit" aria-busy="true">
        <div className="h-7 w-2/3 rounded bg-black/10 mb-3" />
        <div className="h-4 w-1/2 rounded bg-black/10 mb-8" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-12 rounded-[10px] bg-black/10 mb-4" />
        ))}
      </div>
    );
  }

  if (state === "unavailable" || !config) {
    return (
      <div className="w-full max-w-[560px] mx-auto rounded-[16px] bg-[#f4ecd9]/30 p-10 text-center font-outfit">
        <h2 className="text-[24px] font-normal text-[#1A1A1A] mb-2">This form is no longer available</h2>
        <p className="text-[15px] font-light text-[#3F3F42]">It may have been paused or removed. Please contact us directly and we will be happy to help.</p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="w-full max-w-[560px] mx-auto rounded-[16px] bg-[#f4ecd9]/30 p-10 text-center font-outfit" role="status" aria-live="polite">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full" style={{ background: accent }}>
          <svg className="h-7 w-7 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-[26px] font-normal text-[#1A1A1A] mb-2">Thank you</h2>
        <p className="text-[16px] font-light text-[#3F3F42] leading-relaxed">{done.message}</p>
      </div>
    );
  }

  const { settings } = config;
  const ring = { ["--tw-ring-color" as any]: `${accent}33` } as React.CSSProperties;

  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-[560px] mx-auto rounded-[16px] bg-[#f4ecd9]/30 p-6 sm:p-9 font-outfit text-[#1A1A1A]" aria-label={config.name}>
      <h2 className="text-[26px] sm:text-[32px] font-normal leading-[1.15] tracking-normal mb-2">{settings.title || config.name}</h2>
      {settings.subtitle && <p className="text-[15px] sm:text-[16px] font-light text-[#3F3F42] leading-relaxed mb-6">{settings.subtitle}</p>}
      {!settings.subtitle && <div className="mb-6" />}

      <div className="flex flex-col gap-5">
        {fields.map((f) => {
          const id = `pf-${f.key}`;
          const err = errors[f.key];
          const common = {
            id,
            "aria-invalid": !!err,
            "aria-describedby": err ? `${id}-err` : undefined,
            disabled: submitting,
            style: { borderColor: err ? "#dc2626" : "#e5e5e5", ...ring } as React.CSSProperties,
          };
          const label = (
            <label htmlFor={id} className="block text-[14px] font-medium text-[#1A1A1A] mb-1.5">
              {f.label}
              {f.required && <span className="text-[#dc2626] ml-0.5" aria-hidden>*</span>}
            </label>
          );
          let control: React.ReactNode;
          switch (f.type) {
            case "textarea":
              control = <textarea {...common} rows={4} className={`${inputCls} resize-y`} placeholder={f.placeholder} value={(values[f.key] as string) || ""} onChange={(e) => setValue(f.key, e.target.value)} />;
              break;
            case "select":
              control = (
                <select {...common} className={inputCls} value={(values[f.key] as string) || ""} onChange={(e) => setValue(f.key, e.target.value)}>
                  <option value="">{f.placeholder || "Select an option"}</option>
                  {(f.options || []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              );
              break;
            case "multiselect": {
              const sel = (values[f.key] as string[]) || [];
              control = (
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-l`}>
                  {(f.options || []).map((o) => {
                    const on = sel.includes(o);
                    return (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={on}
                        disabled={submitting}
                        onClick={() => setValue(f.key, on ? sel.filter((x) => x !== o) : [...sel, o])}
                        className="rounded-full border px-4 py-2 text-[14px] transition"
                        style={on ? { background: accent, borderColor: accent, color: "#fff" } : { background: "#fff", borderColor: "#e5e5e5", color: "#3F3F42" }}
                      >
                        {o}
                      </button>
                    );
                  })}
                </div>
              );
              break;
            }
            case "checkbox":
              return (
                <div key={f.key}>
                  <label className="flex items-start gap-3 text-[14px] font-light text-[#3F3F42] cursor-pointer">
                    <input type="checkbox" id={id} checked={!!values[f.key]} disabled={submitting} onChange={(e) => setValue(f.key, e.target.checked)} className="mt-0.5 h-[18px] w-[18px] shrink-0" style={{ accentColor: accent }} aria-invalid={!!err} aria-describedby={err ? `${id}-err` : undefined} />
                    <span>
                      {f.label}
                      {f.required && <span className="text-[#dc2626] ml-0.5">*</span>}
                    </span>
                  </label>
                  {err && (
                    <p id={`${id}-err`} role="alert" className="mt-1 text-[13px] text-[#dc2626]">
                      {err}
                    </p>
                  )}
                </div>
              );
            default:
              control = (
                <input
                  {...common}
                  type={f.type === "phone" ? "tel" : f.type === "email" ? "email" : f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                  inputMode={f.type === "phone" ? "tel" : f.type === "number" ? "decimal" : undefined}
                  autoComplete={f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.mapTo === "name" ? "name" : undefined}
                  className={inputCls}
                  placeholder={f.placeholder}
                  value={(values[f.key] as string) || ""}
                  onChange={(e) => setValue(f.key, e.target.value)}
                />
              );
          }
          return (
            <div key={f.key}>
              <span id={`${id}-l`} className="sr-only">
                {f.label}
              </span>
              {label}
              {control}
              {err && (
                <p id={`${id}-err`} role="alert" className="mt-1 text-[13px] text-[#dc2626]">
                  {err}
                </p>
              )}
            </div>
          );
        })}

        {/* honeypot — hidden from people, irresistible to bots */}
        <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </label>
        </div>

        {settings.requireConsent && (
          <div>
            <label className="flex items-start gap-3 text-[13px] font-light text-[#3F3F42] leading-snug cursor-pointer">
              <input type="checkbox" checked={consent} disabled={submitting} onChange={(e) => { setConsent(e.target.checked); if (errors.__consent) setErrors((p) => ({ ...p, __consent: "" })); }} className="mt-0.5 h-[18px] w-[18px] shrink-0" style={{ accentColor: accent }} aria-invalid={!!errors.__consent} />
              <span>{settings.consentText || "I agree to receive travel updates and offers by email."}</span>
            </label>
            {errors.__consent && (
              <p role="alert" className="mt-1 text-[13px] text-[#dc2626]">
                {errors.__consent}
              </p>
            )}
          </div>
        )}

        {formError && (
          <div role="alert" className="rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[14px] text-[#b91c1c]">
            {formError}
          </div>
        )}

        <div className="flex items-center gap-[3px] group w-fit mt-1">
          <button
            type="submit"
            disabled={submitting || preview}
            className="inline-flex h-[48px] items-center justify-center rounded-[60px] px-8 text-[16px] font-normal text-white transition disabled:opacity-60 disabled:cursor-not-allowed hover:brightness-110"
            style={{ background: accent }}
          >
            {submitting ? "Sending…" : settings.submitLabel || "Send enquiry"}
          </button>
          <span className="inline-flex h-[48px] w-[48px] items-center justify-center rounded-full text-white" style={{ background: accent }} aria-hidden>
            <svg className="h-[12px] w-[12px]" viewBox="0 0 14 14" fill="none">
              <path d="M1 13L13 1M13 1H3M13 1V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
        {preview && <p className="text-[12px] text-[#3F3F42]/70">Preview only — submissions are disabled here.</p>}
      </div>
    </form>
  );
}
