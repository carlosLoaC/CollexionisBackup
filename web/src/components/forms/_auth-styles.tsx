"use client";

import { Check } from "lucide-react";
import React from "react";

/**
 * Shared auth visual language — mirrors mobile RegisterForm/LoginForm.
 * Every visual artefact that could paint a SQUARE shape (native focus
 * outline, tap highlight, autofill background, appearance=textfield) is
 * silenced here so the rounded-xl radius is the ONLY shape the user sees.
 */
export const AUTH_INPUT_CLASS = `
  h-11
  w-full
  rounded-xl
  pl-11
  bg-[hsl(var(--cx-card)/0.55)]
  border border-[hsl(var(--cx-text-primary)/0.24)]
  text-foreground text-sm
  placeholder:text-[hsl(var(--cx-text-muted)/0.65)]
  appearance-none
  outline-none
  focus:outline-none focus-visible:outline-none
  focus:ring-0 focus-visible:ring-0
  focus-visible:border-[hsl(var(--cx-accent))]
  transition-colors
  [-webkit-tap-highlight-color:transparent]
  [-webkit-appearance:none]
  [&:-webkit-autofill]:![background-clip:text]
  [&:-webkit-autofill]:![-webkit-text-fill-color:hsl(var(--cx-text-primary))]
  [&:-webkit-autofill]:![box-shadow:0_0_0_1000px_hsl(var(--cx-card))_inset]
  [&:-webkit-autofill]:![transition:background-color_9999s_ease-in-out_0s]
`;

export const AUTH_PRIMARY_BUTTON_CLASS = `
  w-full
  h-12
  rounded-2xl
  border border-[hsl(var(--cx-accent))]
  bg-accent
  text-accent-foreground
  text-sm
  font-bold
  tracking-[0.04em]
  shadow-lg
  hover:bg-accent/90
  disabled:opacity-55
  disabled:cursor-not-allowed
  transition-colors
  flex items-center justify-center gap-2
`;

export const AUTH_ERROR_CLASS = `
  flex items-start gap-2
  rounded-xl
  border border-[hsl(var(--cx-accent))]
  bg-[hsl(var(--cx-card)/0.6)]
  px-3 py-2.5
  text-xs font-semibold text-accent
`;

/* ---------- Field ---------- */
export function AuthField({
  icon: Icon,
  focused,
  rightSlot,
  ...props
}: {
  icon: React.ComponentType<{ className?: string }>;
  focused: boolean;
  rightSlot?: React.ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div
      className={`
        relative isolate flex items-center
        h-11 rounded-xl overflow-hidden
        bg-[hsl(var(--cx-card)/0.55)]
        border transition-colors
        ${focused
          ? "border-[hsl(var(--cx-accent))]"
          : "border-[hsl(var(--cx-text-primary)/0.24)]"}
      `}
    >
      <Icon
        className={`absolute left-3 h-5 w-5 transition-colors pointer-events-none z-10 ${
          focused
            ? "text-[hsl(var(--cx-accent))]"
            : "text-[hsl(var(--cx-text-muted)/0.7)]"
        }`}
      />
      <input
        {...props}
        className={`
          h-full w-full bg-transparent pl-11 pr-3 text-sm text-foreground
          placeholder:text-[hsl(var(--cx-text-muted)/0.65)]
          appearance-none outline-none border-0 rounded-xl
          focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0
          [-webkit-tap-highlight-color:transparent]
          [-webkit-appearance:none]
          [&:-webkit-autofill]:![background-clip:text]
          [&:-webkit-autofill]:![-webkit-text-fill-color:hsl(var(--cx-text-primary))]
          [&:-webkit-autofill]:![box-shadow:0_0_0_1000px_transparent_inset]
          [&:-webkit-autofill]:![transition:background-color_9999s_ease-in-out_0s]
        `}
      />
      {rightSlot && <div className="absolute right-2 z-10">{rightSlot}</div>}
    </div>
  );
}

/* ---------- Checkbox ---------- */
export function AuthCheckbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer select-none">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`
          mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center
          rounded-md border-[1.5px] transition-colors
          ${checked
            ? "bg-accent border-[hsl(var(--cx-accent))]"
            : "bg-transparent border-[hsl(var(--cx-accent))]"}
        `}
      >
        {checked && <Check className="h-3.5 w-3.5 text-accent-foreground" strokeWidth={3} />}
      </button>
      <span className="text-xs leading-snug text-foreground/85">{children}</span>
    </label>
  );
}
