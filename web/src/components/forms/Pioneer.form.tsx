"use client";

import { authApi, HttpError } from "@collexionis/lib";
import { isAlreadyExistsError } from "@collexionis/lib/utils";
import { useColdStart } from "@/contexts/ColdStartContext";
import { useI18n } from "@/contexts/I18nProvider";
import { Country } from "country-state-city";
import {
  AlertCircle,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  User,
  UserCircle,
} from "lucide-react";
import React, { useState } from "react";

import {
  AUTH_ERROR_CLASS,
  AUTH_PRIMARY_BUTTON_CLASS,
  AuthCheckbox,
  AuthField,
} from "./_auth-styles";

type FormState = {
  email: string;
  password: string;
  confirmPassword: string;
  username: string;
  displayName: string;
  acceptedTerms: boolean;
  whatsappPhone: string;
  whatsappConsent: boolean;
};

type DialCountryOption = {
  value: string;
  isoCode: string;
  name: string;
  flag: string;
  dialCode: string;
};

const DIAL_COUNTRY_OPTIONS: DialCountryOption[] = Country.getAllCountries()
  .filter((country) => Boolean(country.phonecode))
  .map((country) => {
    const normalizedCode = String(country.phonecode || "").replace(/[^\d]/g, "");
    return {
      value: country.isoCode,
      isoCode: country.isoCode,
      name: country.name,
      flag: country.flag || "🏳️",
      dialCode: `+${normalizedCode}`,
    };
  })
  .filter((country) => /^\+[1-9]\d*$/.test(country.dialCode))
  .sort((a, b) => a.name.localeCompare(b.name));

const DEFAULT_DIAL_COUNTRY =
  DIAL_COUNTRY_OPTIONS.find((country) => country.isoCode === "CO") || DIAL_COUNTRY_OPTIONS[0];

function getBrowserDialCountry(): DialCountryOption {
  if (typeof navigator === "undefined") return DEFAULT_DIAL_COUNTRY;
  const rawLocale = navigator.language || "";
  const maybeRegion = rawLocale.split("-")[1]?.toUpperCase();
  if (!maybeRegion) return DEFAULT_DIAL_COUNTRY;
  return DIAL_COUNTRY_OPTIONS.find((country) => country.isoCode === maybeRegion) || DEFAULT_DIAL_COUNTRY;
}

const PASSWORD_POLICY = {
  minLength: 8,
  hasUpper: /[A-Z]/,
  hasLower: /[a-z]/,
  hasDigit: /\d/,
  hasSpecial: /[\W_]/,
};

function normalizeRegisterError(err: unknown, fallback: string, passwordPolicyMessage: string): string {
  if (!(err instanceof HttpError)) {
    if (err instanceof Error && err.message) {
      if (/path"\s*:\s*\[\s*"password"\s*\]/i.test(err.message) || /minimum"\s*:\s*8/i.test(err.message)) {
        return passwordPolicyMessage;
      }
      return err.message;
    }
    return fallback;
  }

  const payload = err.data as { message?: unknown } | undefined;
  const msg = payload?.message;

  if (Array.isArray(msg)) {
    const joined = msg
      .map((m) => {
        if (typeof m === 'string') return m;
        if (m && typeof m === 'object') return JSON.stringify(m);
        return '';
      })
      .join(' ');

    if (/password/i.test(joined) || /minimum"\s*:\s*8/i.test(joined) || /too_small/i.test(joined)) {
      return passwordPolicyMessage;
    }

    const firstText = msg.find((m) => typeof m === 'string');
    if (typeof firstText === 'string' && firstText.trim().length > 0) {
      return firstText;
    }
  }

  if (typeof msg === 'string' && msg.trim().length > 0) {
    if (/path"\s*:\s*\[\s*"password"\s*\]/i.test(msg) || /minimum"\s*:\s*8/i.test(msg) || /too_small/i.test(msg)) {
      return passwordPolicyMessage;
    }
    return msg;
  }

  if (typeof err.message === 'string' && err.message.trim().length > 0) {
    if (/path"\s*:\s*\[\s*"password"\s*\]/i.test(err.message) || /minimum"\s*:\s*8/i.test(err.message) || /too_small/i.test(err.message)) {
      return passwordPolicyMessage;
    }
    return err.message;
  }

  return fallback;
}

/**
 * Pioneer registration — same as the regular registration form, plus an
 * optional WhatsApp opt-in for the private founders group.
 */
export function PioneerForm({
  onRegistered,
}: {
  onRegistered?: (email: string) => void;
}) {
  const whatsappGroupUrl = process.env.NEXT_PUBLIC_PIONEER_WHATSAPP_GROUP_URL || '';
  const [form, setForm] = useState<FormState>({
    email: "",
    password: "",
    confirmPassword: "",
    username: "",
    displayName: "",
    acceptedTerms: false,
    whatsappPhone: "",
    whatsappConsent: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [dialCountry, setDialCountry] = useState<DialCountryOption>(getBrowserDialCountry);
  const { track } = useColdStart();
  const { t } = useI18n();

  const passwordChecks = [
    {
      key: 'minLength',
      ok: form.password.length >= PASSWORD_POLICY.minLength,
      label: t('auth.register.passwordRules.minLength'),
    },
    {
      key: 'uppercase',
      ok: PASSWORD_POLICY.hasUpper.test(form.password),
      label: t('auth.register.passwordRules.uppercase'),
    },
    {
      key: 'lowercase',
      ok: PASSWORD_POLICY.hasLower.test(form.password),
      label: t('auth.register.passwordRules.lowercase'),
    },
    {
      key: 'digit',
      ok: PASSWORD_POLICY.hasDigit.test(form.password),
      label: t('auth.register.passwordRules.digit'),
    },
    {
      key: 'special',
      ok: PASSWORD_POLICY.hasSpecial.test(form.password),
      label: t('auth.register.passwordRules.special'),
    },
  ];

  const passwordScore = passwordChecks.filter((rule) => rule.ok).length;
  const passwordStrength: 'weak' | 'medium' | 'strong' =
    passwordScore <= 2 ? 'weak' : passwordScore <= 4 ? 'medium' : 'strong';

  const isPasswordStrong = passwordChecks.every((rule) => rule.ok);
  const hasStartedConfirming = focused === 'confirmPassword' || form.confirmPassword.length > 0;
  const shouldShowPasswordRules = focused === 'password';
  const showPasswordMismatch =
    hasStartedConfirming &&
    form.confirmPassword.length > 0 &&
    form.password.length > 0 &&
    form.password !== form.confirmPassword;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password || !form.confirmPassword) {
      setError(t("auth.register.errors.fillRequired"));
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError(t("auth.register.errors.passwordMismatch"));
      return;
    }
    if (!isPasswordStrong) {
      setError(t('auth.register.errors.passwordPolicy'));
      return;
    }
    if (!form.acceptedTerms) {
      setError(t("auth.register.errors.mustAcceptTerms"));
      return;
    }

    const localPhoneDigits = form.whatsappPhone.replace(/\D/g, "");
    const normalizedDialDigits = dialCountry.dialCode.replace(/\D/g, "");
    const fullWhatsapp = localPhoneDigits
      ? `+${normalizedDialDigits}${localPhoneDigits}`
      : "";

    if (fullWhatsapp && !/^\+[1-9]\d{6,14}$/.test(fullWhatsapp)) {
      setError(t("auth.register.errors.invalidWhatsapp"));
      return;
    }
    if (fullWhatsapp && !form.whatsappConsent) {
      setError(t("auth.register.errors.whatsappNeedsConsent"));
      return;
    }

    setLoading(true);
    try {
      await track(
        () =>
          authApi.register({
            email: form.email,
            password: form.password,
            acceptedTerms: form.acceptedTerms,
            betaFounder: true,
            ...(form.username && { username: form.username }),
            ...(form.displayName && { displayName: form.displayName }),
            ...(fullWhatsapp && form.whatsappConsent && { whatsappPhone: fullWhatsapp }),
            ...(form.whatsappConsent && { whatsappConsent: true }),
            leadSource: "pioneer-coming-soon",
            ...(typeof navigator !== "undefined" && navigator.language && {
              leadLocale: navigator.language.slice(0, 5),
            }),
          }),
        "register",
      );

      setSuccess(true);
      onRegistered?.(form.email);
    } catch (err: any) {
      // If the first attempt timed out but the server actually created the user,
      // a retry will return "already registered". Treat this as success — the
      // user just needs to check their email for the verification code.
      if (isAlreadyExistsError(err)) {
        setSuccess(true);
        onRegistered?.(form.email);
        return;
      }
      setError(
        normalizeRegisterError(
          err,
          t('auth.register.errors.generic'),
          t('auth.register.errors.passwordPolicy'),
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const isFormComplete =
    form.email &&
    isPasswordStrong &&
    form.password === form.confirmPassword &&
    form.acceptedTerms;

  if (success) {
    const showWhatsAppCta = form.whatsappConsent && Boolean(whatsappGroupUrl);
    return (
      <div className="rounded-xl border border-[hsl(var(--cx-accent))] bg-[hsl(var(--cx-card)/0.6)] px-4 py-5 text-center">
        <Sparkles className="mx-auto mb-2 h-5 w-5 text-accent" />
        <p className="text-sm font-semibold text-accent">
          {t("auth.register.pioneerGroup.successTitle")}
        </p>
        <p className="mt-1 text-xs text-foreground/75">
          {t("auth.register.pioneerGroup.successDescription")}
        </p>
        {showWhatsAppCta && (
          <div className="mt-3 space-y-1.5">
            <a
              href={whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--cx-accent))] px-3 py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {t('auth.register.pioneerGroup.joinWhatsappNow')}
            </a>
            <p className="text-[11px] text-foreground/65">{t('auth.register.pioneerGroup.whatsappHint')}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5 text-left">
      {error && (
        <div className={AUTH_ERROR_CLASS}>
          <AlertCircle className="mt-px h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <AuthField
        icon={Mail}
        name="email"
        type="email"
        autoComplete="email"
        value={form.email}
        placeholder={t("auth.register.fields.emailPlaceholder")}
        focused={focused === "email"}
        onFocus={() => setFocused("email")}
        onBlur={() => setFocused(null)}
        onChange={handleChange}
      />

      <div className="grid gap-2.5 sm:grid-cols-2">
        <AuthField
          icon={User}
          name="username"
          autoComplete="username"
          value={form.username}
          placeholder={t("auth.register.fields.usernamePlaceholder")}
          focused={focused === "username"}
          onFocus={() => setFocused("username")}
          onBlur={() => setFocused(null)}
          onChange={handleChange}
        />
        <AuthField
          icon={UserCircle}
          name="displayName"
          value={form.displayName}
          placeholder={t("auth.register.fields.displayNamePlaceholder")}
          focused={focused === "displayName"}
          onFocus={() => setFocused("displayName")}
          onBlur={() => setFocused(null)}
          onChange={handleChange}
        />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <AuthField
          icon={Lock}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={form.password}
          placeholder={t("auth.register.fields.password")}
          focused={focused === "password"}
          onFocus={() => setFocused("password")}
          onBlur={() => setFocused(null)}
          onChange={handleChange}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="p-2 text-[hsl(var(--cx-text-muted)/0.7)] hover:text-accent transition-colors"
              aria-label="toggle password"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
        <AuthField
          icon={Lock}
          name="confirmPassword"
          type={showConfirm ? "text" : "password"}
          autoComplete="new-password"
          value={form.confirmPassword}
          placeholder={t("auth.register.fields.confirmPassword")}
          focused={focused === "confirmPassword"}
          onFocus={() => setFocused("confirmPassword")}
          onBlur={() => setFocused(null)}
          onChange={handleChange}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="p-2 text-[hsl(var(--cx-text-muted)/0.7)] hover:text-accent transition-colors"
              aria-label="toggle confirm password"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
      </div>

      {showPasswordMismatch && (
        <div className={AUTH_ERROR_CLASS}>
          <AlertCircle className="mt-px h-4 w-4 shrink-0" />
          <span>{t("auth.register.errors.passwordMismatch")}</span>
        </div>
      )}

      {shouldShowPasswordRules && (
        <div className="rounded-xl border border-[hsl(var(--cx-text-primary)/0.18)] bg-[hsl(var(--cx-card)/0.42)] px-3 py-2">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground/68">
              {t('auth.register.passwordRules.title')}
            </p>
            <span
              className={[
                'text-[10px] font-semibold uppercase tracking-[0.08em]',
                passwordStrength === 'strong'
                  ? 'text-accent'
                  : passwordStrength === 'medium'
                    ? 'text-secondary'
                    : 'text-destructive',
              ].join(' ')}
            >
              {t(`auth.register.passwordRules.strength.${passwordStrength}`)}
            </span>
          </div>

          <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--cx-muted)/0.55)]">
            <div
              className={[
                'h-full rounded-full transition-all duration-300',
                passwordStrength === 'strong'
                  ? 'bg-[hsl(var(--cx-accent))]'
                  : passwordStrength === 'medium'
                    ? 'bg-[hsl(var(--cx-secondary))]'
                    : 'bg-[hsl(var(--cx-destructive))]',
                passwordScore === 0
                  ? 'w-0'
                  : passwordScore <= 2
                    ? 'w-1/3'
                    : passwordScore <= 4
                      ? 'w-2/3'
                      : 'w-full',
              ].join(' ')}
            />
          </div>

          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {passwordChecks.map((rule) => (
              <div key={rule.key} className="flex items-center gap-1.5 text-[11px] leading-tight">
                <span
                  className={[
                    'inline-block h-1.5 w-1.5 rounded-full',
                    rule.ok ? 'bg-accent' : 'bg-destructive',
                  ].join(' ')}
                />
                <span className={rule.ok ? 'text-accent' : 'text-destructive'}>{rule.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* WHATSAPP — pioneer extra */}
      <div
        className={[
          "relative flex h-11 items-center overflow-hidden rounded-xl border bg-[hsl(var(--cx-card)/0.55)] transition-colors",
          focused === "whatsappPhone"
            ? "border-[hsl(var(--cx-accent))]"
            : "border-[hsl(var(--cx-text-primary)/0.24)]",
        ].join(" ")}
      >
        {/* Phone icon */}
        <Phone
          className={[
            "absolute left-3 h-4 w-4 shrink-0 pointer-events-none",
            focused === "whatsappPhone"
              ? "text-[hsl(var(--cx-accent))]"
              : "text-[hsl(var(--cx-text-muted)/0.7)]",
          ].join(" ")}
        />

        {/* Country selector: native <select> hidden under a styled overlay */}
        <div className="relative flex h-full shrink-0 cursor-pointer items-center gap-0.5 border-r border-[hsl(var(--cx-text-primary)/0.15)] pl-9 pr-2">
          <span className="pointer-events-none select-none text-sm leading-none">{dialCountry.flag}</span>
          <span className="pointer-events-none select-none text-xs font-semibold text-foreground">{dialCountry.dialCode}</span>
          <ChevronDown className="pointer-events-none h-3 w-3 text-foreground/50" />
          {/* Transparent native select sits on top; browser handles the searchable list on mobile */}
          <select
            value={dialCountry.isoCode}
            onChange={(e) => {
              const found = DIAL_COUNTRY_OPTIONS.find((c) => c.isoCode === e.target.value);
              if (found) setDialCountry(found);
            }}
            aria-label={t("auth.register.fields.whatsappCountryPlaceholder")}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          >
            {DIAL_COUNTRY_OPTIONS.map((c) => (
              <option key={c.isoCode} value={c.isoCode}>
                {c.flag} {c.name} ({c.dialCode})
              </option>
            ))}
          </select>
        </div>

        {/* Local number input */}
        <input
          name="whatsappPhone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={form.whatsappPhone}
          placeholder={t("auth.register.fields.whatsappNumberPlaceholder")}
          onFocus={() => setFocused("whatsappPhone")}
          onBlur={() => setFocused(null)}
          onChange={(e) => {
            const localNumber = e.target.value.replace(/[^\d\s\-()]/g, "");
            setForm({ ...form, whatsappPhone: localNumber });
          }}
          className="h-full w-full bg-transparent px-3 text-sm text-foreground placeholder:text-[hsl(var(--cx-text-muted)/0.65)] appearance-none outline-none"
        />
      </div>

      <AuthCheckbox
        checked={form.whatsappConsent}
        onChange={(next) => setForm({ ...form, whatsappConsent: next })}
      >
        <MessageCircle className="mr-1 inline h-3 w-3 text-accent" aria-hidden="true" />
        {t("auth.register.pioneerGroup.consent")}
      </AuthCheckbox>

      <AuthCheckbox
        checked={form.acceptedTerms}
        onChange={(next) => setForm({ ...form, acceptedTerms: next })}
      >
        {t("auth.register.terms.prefix")}{" "}
        <a
          href="/legal/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline underline-offset-2 font-semibold"
        >
          {t("auth.register.terms.link")}
        </a>
      </AuthCheckbox>

      <button
        type="submit"
        disabled={!isFormComplete || loading}
        className={AUTH_PRIMARY_BUTTON_CLASS}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? t("auth.register.submitting") : t("auth.register.pioneerGroup.cta")}
        {!loading && <Sparkles className="h-4 w-4" />}
      </button>
    </form>
  );
}
