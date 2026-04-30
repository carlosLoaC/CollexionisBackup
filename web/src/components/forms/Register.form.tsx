"use client";

import { authApi, HttpError } from "@collexionis/lib";
import { isAlreadyExistsError } from "@collexionis/lib/utils";
import { useColdStart } from "@/contexts/ColdStartContext";
import {
    Eye,
    EyeOff,
    Lock,
    Mail,
    User,
    UserCircle
} from "lucide-react";
import React, { useEffect, useState } from "react";

type FormState = {
  email: string;
  password: string;
  confirmPassword: string;
  username: string;
  displayName: string;
  acceptedTerms: boolean;
};

export function RegisterForm({
  hideLoginLink = false,
  onRegistered,
}: {
  hideLoginLink?: boolean;
  onRegistered?: (email: string) => void;
}) {
  const [form, setForm] = useState<FormState>({
    email: "",
    password: "",
    confirmPassword: "",
    username: "",
    displayName: "",
    acceptedTerms: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const { track } = useColdStart();

  useEffect(() => {
    try {
      const accepted =
        typeof window !== "undefined" &&
        window.localStorage.getItem("termsAccepted");
      if (accepted === "true") {
        setForm((f) => ({ ...f, acceptedTerms: true }));
      }
    } catch {}
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!form.email || !form.password || !form.confirmPassword) {
      setError("Completa los campos obligatorios.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (!form.acceptedTerms) {
      setError("Debes aceptar los términos.");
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
            ...(form.username && { username: form.username }),
            ...(form.displayName && { displayName: form.displayName }),
          }),
        'register',
      );

      onRegistered?.(form.email);
    } catch (err: any) {
      // First attempt may have succeeded server-side but BFF/network timed out.
      // Retries that hit "already exists" are real successes — forward to verify.
      if (isAlreadyExistsError(err)) {
        onRegistered?.(form.email);
        return;
      }
      if (err instanceof HttpError) {
        setError(String(err.message || "Error al registrar"));
      } else {
        setError(err?.message || "Error al registrar");
      }
    } finally {
      setLoading(false);
    }
  };

  const isFormComplete =
    form.email &&
    form.password.length >= 6 &&
    form.password === form.confirmPassword &&
    form.acceptedTerms;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 px-1"
    >
      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
          {error}
        </div>
      )}

      {/* EMAIL */}
      <Field
        label="Correo electrónico *"
        icon={Mail}
        name="email"
        value={form.email}
        placeholder="tu@email.com"
        focused={focusedField === "email"}
        onFocus={() => setFocusedField("email")}
        onBlur={() => setFocusedField(null)}
        onChange={handleChange}
      />

      {/* USERNAME */}
      <div className="grid gap-2 sm:grid-cols-2">
        <Field
          label="Usuario (opcional)"
          icon={User}
          name="username"
          value={form.username}
          placeholder="usuario"
          focused={focusedField === "username"}
          onFocus={() => setFocusedField("username")}
          onBlur={() => setFocusedField(null)}
          onChange={handleChange}
        />

        <Field
          label="Nombre visible (opcional)"
          icon={UserCircle}
          name="displayName"
          value={form.displayName}
          placeholder="Nombre público"
          focused={focusedField === "displayName"}
          onFocus={() => setFocusedField("displayName")}
          onBlur={() => setFocusedField(null)}
          onChange={handleChange}
        />
      </div>

      {/* PASSWORD */}
      <PasswordField
        label="Contraseña *"
        name="password"
        value={form.password}
        show={showPassword}
        toggle={() => setShowPassword(!showPassword)}
        focused={focusedField === "password"}
        onFocus={() => setFocusedField("password")}
        onBlur={() => setFocusedField(null)}
        onChange={handleChange}
      />

      {/* CONFIRM PASSWORD */}
      <PasswordField
        label="Confirmar contraseña *"
        name="confirmPassword"
        value={form.confirmPassword}
        show={showConfirmPassword}
        toggle={() => setShowConfirmPassword(!showConfirmPassword)}
        focused={focusedField === "confirmPassword"}
        onFocus={() => setFocusedField("confirmPassword")}
        onBlur={() => setFocusedField(null)}
        onChange={handleChange}
      />

      {/* TERMS */}
      <div className="flex items-start gap-2 pt-1">
        <input
          type="checkbox"
          checked={form.acceptedTerms}
          onChange={(e) =>
            setForm({ ...form, acceptedTerms: e.target.checked })
          }
          className="mt-0.5 h-4 w-4 accent-accent"
        />
        <p className="text-sm text-foreground">
          Acepto los{" "}
          <a
            href="/legal/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline font-medium"
          >
            términos y condiciones
          </a>
        </p>
      </div>

      {/* SUBMIT */}
      <button
        type="submit"
        disabled={!isFormComplete || loading}
        className="
          w-full h-12 rounded-xl text-base font-extrabold tracking-[0.02em]
          border border-accent shadow-lg
          bg-accent text-accent-foreground
          hover:bg-accent/90
          disabled:bg-accent/40
          disabled:cursor-not-allowed
        "
      >
        {loading ? "Creando cuenta…" : "Crear cuenta"}
      </button>

      {!hideLoginLink && (
        <div className="pt-2 text-center text-xs text-muted-foreground">
          ¿Ya tienes cuenta?{" "}
          <button
            type="button"
            className="text-accent underline font-medium"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("auth:switch", {
                  detail: { mode: "login" },
                })
              )
            }
          >
            Inicia sesión
          </button>
        </div>
      )}
    </form>
  );
}

/* ---------- Helpers ---------- */

function Field({
  label,
  icon: Icon,
  focused,
  ...props
}: any) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-foreground">
        {label}
      </label>
      <div
        className={`
          relative flex items-center rounded-xl border
          bg-background/60
          ${focused ? "border-accent ring-2 ring-accent/30" : "border-border"}
        `}
      >
        <Icon className="absolute left-3 h-5 w-5 text-muted-foreground" />
        <input
          {...props}
          className="h-12 w-full bg-transparent py-2 pl-11 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>
    </div>
  );
}

function PasswordField({
  label,
  show,
  toggle,
  icon = Lock,
  focused,
  ...props
}: any) {
  const Icon = icon;
  return (
    <div>
      <label className="mb-1.5 block text-sm font-semibold text-foreground">
        {label}
      </label>
      <div
        className={`
          relative flex items-center rounded-xl border
          bg-background/60
          ${focused ? "border-accent ring-2 ring-accent/30" : "border-border"}
        `}
      >
        <Icon className="absolute left-3 h-5 w-5 text-muted-foreground" />
        <input
          {...props}
          type={show ? "text" : "password"}
          className="h-12 w-full bg-transparent py-2 pl-11 pr-11 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="button"
          onClick={toggle}
          className="absolute right-3 text-muted-foreground hover:text-foreground"
        >
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}
