"use client";

import { authApi } from "@collexionis/lib";
import { useI18n } from "@/contexts/I18nProvider";
import { AlertCircle, CheckCircle2, Loader2, Mail, MessageCircle } from "lucide-react";
import React, { useState } from "react";

/**
 * Lightweight pioneer email capture form.
 * No account required — just email. Saves to PioneerLead via
 * POST /individual/auth/pioneer-lead (no auth, no password).
 * Shows WhatsApp CTA on success if NEXT_PUBLIC_PIONEER_WHATSAPP_GROUP_URL is set.
 */
export function PioneerNotifyForm({ className }: { className?: string }) {
  const { t } = useI18n();
  const whatsappUrl = process.env.NEXT_PUBLIC_PIONEER_WHATSAPP_GROUP_URL || "";

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError(t("auth.register.notifyForm.errorInvalidEmail"));
      return;
    }
    setLoading(true);
    try {
      await authApi.capturePioneerLead({
        email: trimmed,
        source: "landing-notify-mundial",
        locale: typeof navigator !== "undefined" ? navigator.language?.slice(0, 5) : undefined,
      });
      setSuccess(true);
    } catch {
      setError(t("auth.register.notifyForm.errorGeneric"));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className={["rounded-xl border border-[hsl(var(--cx-accent))] bg-[hsl(var(--cx-card)/0.6)] px-4 py-5 text-center", className].filter(Boolean).join(" ")}>
        <CheckCircle2 className="mx-auto mb-2 h-5 w-5 text-accent" />
        <p className="text-sm font-semibold text-accent">
          {t("auth.register.notifyForm.successTitle")}
        </p>
        <p className="mt-1 text-xs text-foreground/75">
          {t("auth.register.notifyForm.successDesc")}
        </p>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--cx-accent))] px-3 py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {t("auth.register.notifyForm.whatsappCta")}
          </a>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={["space-y-2", className].filter(Boolean).join(" ")}>
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" aria-hidden="true" />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("auth.register.notifyForm.emailPlaceholder")}
            autoComplete="email"
            required
            className="h-10 w-full rounded-lg border border-[hsl(var(--cx-text-primary)/0.18)] bg-[hsl(var(--cx-card)/0.55)] pl-9 pr-3 text-sm text-foreground placeholder:text-foreground/40 focus:border-[hsl(var(--cx-accent))] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !email.trim()}
          className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[hsl(var(--cx-accent))] px-4 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          {loading ? t("auth.register.notifyForm.submitting") : t("auth.register.notifyForm.cta")}
        </button>
      </div>
    </form>
  );
}
