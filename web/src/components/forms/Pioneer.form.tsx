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
  Search,
  Sparkles,
  User,
  UserCircle,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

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
  const [isCountryMenuOpen, setIsCountryMenuOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState("");
  const countryMenuRef = useRef<HTMLDivElement | null>(null);
  const countrySearchInputRef = useRef<HTMLInputElement | null>(null);
  const countryOptionsListRef = useRef<HTMLDivElement | null>(null);
  const { track } = useColdStart();
  const { t } = useI18n();

  useEffect(() => {
    if (!isCountryMenuOpen) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (!countryMenuRef.current?.contains(event.target as Node)) {
        setIsCountryMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsCountryMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCountryMenuOpen]);

  useEffect(() => {
    if (!isCountryMenuOpen) return;

    setCountryQuery("");

    requestAnimationFrame(() => {
      countrySearchInputRef.current?.focus();
      const selectedOption = countryOptionsListRef.current?.querySelector<HTMLButtonElement>(`[data-country-option="${dialCountry.isoCode}"]`);
      selectedOption?.scrollIntoView({ block: "center" });
    });
  }, [dialCountry.isoCode, isCountryMenuOpen]);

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

  const isWhatsappFieldActive = focused === "whatsappPhone" || isCountryMenuOpen;
  const normalizedCountryQuery = countryQuery.trim().toLowerCase();
  const filteredDialCountries = DIAL_COUNTRY_OPTIONS.filter((country) => {
    if (!normalizedCountryQuery) return true;

    const haystack = [country.name, country.isoCode, country.dialCode]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedCountryQuery);
  });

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
          "relative flex h-11 items-center overflow-visible rounded-xl border bg-[hsl(var(--cx-card)/0.55)] backdrop-blur-sm transition-colors",
          isWhatsappFieldActive
            ? "border-[hsl(var(--cx-accent))]"
            : "border-[hsl(var(--cx-text-primary)/0.24)]",
        ].join(" ")}
      >
        {/* Phone icon */}
        <Phone
          className={[
            "absolute left-3 h-4 w-4 shrink-0 pointer-events-none",
            isWhatsappFieldActive
              ? "text-[hsl(var(--cx-accent))]"
              : "text-[hsl(var(--cx-text-muted)/0.7)]",
          ].join(" ")}
        />

        <div ref={countryMenuRef} className="relative h-full shrink-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isCountryMenuOpen}
            aria-label={t("auth.register.fields.whatsappCountryPlaceholder")}
            onClick={() => setIsCountryMenuOpen((open) => !open)}
            onFocus={() => setFocused("whatsappPhone")}
            className={[
              "flex h-full items-center gap-1 rounded-l-[calc(theme(borderRadius.xl)-1px)] border-r border-[hsl(var(--cx-text-primary)/0.15)] pl-9 pr-2.5 text-left outline-none transition-colors focus:outline-none focus-visible:outline-none focus-visible:ring-0",
              isCountryMenuOpen ? "bg-[hsl(var(--cx-accent)/0.06)] text-accent" : "bg-transparent",
            ].join(" ")}
          >
            <span className="pointer-events-none select-none text-[13px] leading-none">{dialCountry.flag}</span>
            <span className="pointer-events-none select-none text-[11px] font-semibold text-foreground">{dialCountry.dialCode}</span>
            <ChevronDown
              className={[
                "pointer-events-none h-3 w-3 transition-transform duration-200",
                isCountryMenuOpen ? "rotate-180 text-accent" : "text-foreground/50",
              ].join(" ")}
            />
          </button>

          {isCountryMenuOpen && (
            <div
              role="listbox"
              aria-label={t("auth.register.fields.whatsappCountryPlaceholder")}
              className="absolute bottom-[calc(100%+0.4rem)] left-0 z-40 max-h-56 w-[min(18rem,calc(100vw-2.5rem))] overflow-y-auto rounded-xl border border-[hsl(var(--cx-text-primary)/0.22)] bg-[hsl(var(--cx-card)/0.985)] p-1 shadow-[0_18px_40px_-22px_rgba(0,0,0,0.75)] backdrop-blur-md"
            >
              <div className="sticky top-0 z-10 mb-1 bg-transparent pb-1">
                <label className="flex h-9 items-center gap-2 rounded-xl border border-[hsl(var(--cx-text-primary)/0.14)] bg-[hsl(var(--cx-card)/0.99)] px-2.5 shadow-sm transition-colors focus-within:border-[hsl(var(--cx-accent)/0.55)]">
                  <Search className="h-3.5 w-3.5 shrink-0 text-foreground/52" />
                  <input
                    ref={countrySearchInputRef}
                    type="text"
                    value={countryQuery}
                    onChange={(event) => setCountryQuery(event.target.value)}
                    placeholder={t("auth.register.fields.whatsappCountrySearchPlaceholder")}
                    className="h-full w-full appearance-none border-0 bg-transparent px-0 py-0 text-[11px] text-foreground shadow-none outline-none ring-0 placeholder:text-foreground/42 focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0"
                  />
                </label>
              </div>

              <div ref={countryOptionsListRef} className="space-y-0.5">
              {filteredDialCountries.map((country) => {
                const isSelected = country.isoCode === dialCountry.isoCode;

                return (
                  <button
                    key={country.isoCode}
                    data-country-option={country.isoCode}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setDialCountry(country);
                      setIsCountryMenuOpen(false);
                    }}
                    className={[
                      "flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                      isSelected
                        ? "bg-[hsl(var(--cx-accent)/0.16)] text-foreground"
                        : "text-foreground/88 hover:bg-[hsl(var(--cx-text-primary)/0.06)]",
                    ].join(" ")}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="text-sm leading-none">{country.flag}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-medium leading-tight">{country.name}</span>
                        <span className="block text-[10px] text-foreground/60">{country.dialCode}</span>
                      </span>
                    </span>
                    <span className={isSelected ? "text-[10px] font-semibold text-accent" : "text-[10px] text-foreground/52"}>
                      {country.isoCode}
                    </span>
                  </button>
                );
              })}
              {filteredDialCountries.length === 0 && (
                <div className="px-2.5 py-3 text-[11px] text-foreground/58">
                  {t("auth.register.fields.whatsappCountrySearchEmpty")}
                </div>
              )}
              </div>
            </div>
          )}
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
          onBlur={() => {
            if (!isCountryMenuOpen) {
              setFocused(null);
            }
          }}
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
