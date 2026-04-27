import { Themes, UiSemanticThemes } from "@collexionis/lib"
import { Cormorant_Garamond } from "next/font/google"
import Image from "next/image"
import type { CSSProperties } from "react"

const titleFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600", "700"],
})

type CollectionCardProps = {
  id?: string
  name: string
  tagName?: string
  imageUrl?: string
  manufacturer?: string
  year?: number
  copiesCount?: number
  ownedItemsCount?: number
  itemsCount?: number
  completionPercentage?: number
  onSelect?: () => void
  onInspect?: () => void
  onViewItems?: () => void
  statusLabel?: string
  actionLabel?: string
  onAction?: () => void
  actionDisabled?: boolean
  size?: "md" | "sm" | "xs" | "compact"
}

export function CollectionCard({
  name,
  tagName,
  imageUrl,
  manufacturer,
  year,
  copiesCount = 1,
  ownedItemsCount = 0,
  itemsCount = 0,
  completionPercentage,
  onSelect,
  onInspect,
  onViewItems,
  statusLabel,
  actionLabel,
  onAction,
  actionDisabled = false,
  size = "md",
}: CollectionCardProps) {
  const base = Themes.petrolio.tokens
  const ui = UiSemanticThemes.petrolio

  const tokenVars: CSSProperties = {
    ['--cx-background' as string]: base.background,
    ['--cx-ui-card-bg-top' as string]: ui.uiCardBgTop,
    ['--cx-ui-card-bg-bottom' as string]: ui.uiCardBgBottom,
    ['--cx-ui-card-border' as string]: ui.uiCardBorder,
    ['--cx-ui-card-border-soft' as string]: ui.uiCardBorderSoft,
    ['--cx-ui-card-glow' as string]: ui.uiCardGlow,
    ['--cx-ui-card-overlay' as string]: ui.uiCardOverlay,
    ['--cx-ui-badge-bg' as string]: ui.uiBadgeBg,
    ['--cx-ui-badge-border' as string]: ui.uiBadgeBorder,
    ['--cx-ui-badge-accent-text' as string]: ui.uiBadgeAccentText,
    ['--cx-ui-title' as string]: base.foreground,
    ['--cx-ui-meta' as string]: ui.uiMeta,
    ['--cx-ui-subtle' as string]: ui.uiSubtle,
    ['--cx-ui-progress-track' as string]: ui.uiProgressTrack,
    ['--cx-ui-progress-start' as string]: ui.uiProgressStart,
    ['--cx-ui-progress-end' as string]: ui.uiProgressEnd,
  }

  const progress = Math.max(
    0,
    Math.min(
      100,
      Math.round(completionPercentage || 0),
    ),
  )

  const isSm = size === "sm"
  const isXs = size === "xs"
  const isCompact = size === "compact"

  const cardWidth = isCompact
    ? "w-[204px]"
    : isXs
      ? "w-[136px]"
      : isSm
        ? "w-[160px]"
        : "w-[340px]"

  const imageHeight = isCompact
    ? "h-[144px]"
    : isXs
      ? "h-[96px]"
      : isSm
        ? "h-[180px]"
        : "h-[240px]"

  const padX = isCompact ? "px-[15px]" : isXs ? "px-[10px]" : isSm ? "px-3" : "px-6"
  const padTop = isCompact ? "pt-[15px]" : isXs ? "pt-[10px]" : isSm ? "pt-3" : "pt-6"
  const padBottom = isCompact ? "pb-[16px]" : isXs ? "pb-[11px]" : isSm ? "pb-3" : "pb-7"

  const titleSize = isCompact ? "text-[18px]" : isXs ? "text-[12px]" : isSm ? "text-lg" : "text-3xl"
  const metaSize = isCompact ? "text-[11px]" : isXs ? "text-[7px]" : isSm ? "text-xs" : "text-base"

  const badgePad = isCompact ? "px-[9px] py-[3px]" : isXs ? "px-[6px] py-[2px]" : isSm ? "px-2 py-0.5" : "px-3 py-1"
  const badgeText = isCompact ? "text-[12px]" : isXs ? "text-[10px]" : isSm ? "text-xs" : "text-sm"

  const barHeight = isCompact ? "h-[5px]" : isXs ? "h-[3px]" : isSm ? "h-1.5" : "h-2"
  const gapTop = isCompact ? "mt-[9px]" : isXs ? "mt-[6px]" : isSm ? "mt-2" : "mt-4"

  return (
    <div
      onClick={onSelect}
      className={[
        "group relative cursor-pointer",
        cardWidth,
        "rounded-2xl overflow-hidden",
        "bg-[linear-gradient(180deg,hsl(var(--cx-ui-card-bg-top))_0%,hsl(var(--cx-ui-card-bg-bottom))_100%)] border-2 border-ui-card-border/85",
        "shadow-[0_8px_32px_hsl(var(--cx-background)/0.32),0_2px_8px_hsl(var(--cx-background)/0.18)]",
        "transition-all duration-300",
        "hover:-translate-y-[2px] hover:shadow-[0_12px_40px_hsl(var(--cx-background)/0.42),0_3px_12px_hsl(var(--cx-background)/0.22)]",
      ].join(" ")}
      style={tokenVars}
    >
      <div className="pointer-events-none absolute inset-[6px] rounded-[18px] border border-ui-card-borderSoft/70 shadow-[inset_0_1px_0_hsl(var(--cx-ui-title)/0.10)]" />
      <div className="pointer-events-none absolute -inset-1 rounded-3xl bg-[radial-gradient(ellipse_at_top,_hsl(var(--cx-ui-card-glow)/0.12),transparent_58%)]" />

      <div className={"relative overflow-hidden " + imageHeight}>
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            fill
            className="object-cover scale-[1.02] transition-transform duration-500 group-hover:scale-[1.05]"
            priority
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-ui-card-overlay/75 text-ui-text-meta">
            Sin imagen
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ui-card-overlay/40 to-ui-card-overlay/88" />

        <div
          className={[
            "absolute top-3 rounded-full",
            onInspect ? "right-[36px]" : "right-3",
            badgePad,
            "bg-ui-badge-bg/88 backdrop-blur border-2 border-ui-badge-border",
            badgeText,
            "font-bold text-ui-badge-accentText",
          ].join(" ")}
        >
          ×{copiesCount}
        </div>

        {onInspect && (
          <button
            type="button"
            aria-label="Abrir inspector"
            onClick={(e) => {
              e.stopPropagation()
              onInspect()
            }}
            className={[
              "absolute top-3 right-3 h-6 w-6 rounded-full",
              "bg-ui-badge-bg/88 border border-ui-badge-border backdrop-blur",
              "text-ui-badge-accentText text-[11px] font-bold",
              "flex items-center justify-center",
              "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
              "transition-opacity duration-200",
              "hover:bg-ui-badge-bg",
            ].join(" ")}
          >
            !
          </button>
        )}

        {statusLabel && (
          <div
            className={[
              "absolute top-3 left-3 rounded-full",
              badgePad,
              "bg-ui-badge-bg/78 backdrop-blur border border-ui-badge-border/75",
              badgeText,
              "font-semibold text-ui-badge-accentText",
            ].join(" ")}
          >
            {statusLabel}
          </div>
        )}
      </div>

      <div className={[padX, padTop, padBottom].join(" ")}>
        <div className="min-h-[2.5em] flex items-center">
          <h3
            className={[
              titleFont.className,
              titleSize,
              "leading-tight font-semibold tracking-tight text-ui-text-title line-clamp-2",
            ].join(" ")}
          >
            {name}
          </h3>
        </div>

        <p className={[metaSize, "text-ui-badge-accentText mt-0.5 min-h-[1.25em]"].join(" ")}>
          {tagName || "\u00A0"}
        </p>

        {(manufacturer || year) && (
          <p className={[metaSize, "text-ui-text-meta mt-1"].join(" ")}>
            {manufacturer}
            {manufacturer && year ? " · " : ""}
            {year || ""}
          </p>
        )}

        <div className={gapTop}>
          <div className={[
            "mb-3 flex justify-between items-baseline",
            isCompact ? "text-[13px]" : isXs ? "text-[11px]" : isSm ? "text-base" : "text-lg",
            "text-ui-text-meta",
          ].join(" ")}>
            <span>
              <span className="font-bold text-ui-text-title">{ownedItemsCount}</span>
              <span className="mx-1 text-ui-text-subtle">/</span>
              <span className="text-ui-text-subtle">{itemsCount || "—"}</span>
            </span>
            <span className={[
              "font-bold text-ui-badge-accentText",
              isCompact ? "text-[15px]" : isXs ? "text-[13px]" : isSm ? "text-lg" : "text-xl",
            ].join(" ")}>
              {progress}%
            </span>
          </div>

          <div
            className={[
              barHeight,
              "overflow-hidden rounded-full bg-ui-progress-track shadow-inner",
            ].join(" ")}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-ui-progress-start/90 via-ui-progress-start/74 to-ui-progress-end/74 shadow-[0_0_10px_hsl(var(--cx-ui-progress-start)/0.24)] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>

          {progress === 100 && (
            <p className="mt-2 text-xs text-ui-badge-accentText">
              Colección completa
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
