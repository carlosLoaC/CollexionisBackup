import { ChevronLeft, ChevronRight, MoreHorizontal, Plus } from "lucide-react"
import { Cormorant_Garamond } from "next/font/google"
import Image from "next/image"
import type { ReactNode } from "react"
import { useState } from "react"

const titleFont = Cormorant_Garamond({ subsets: ["latin"], weight: ["600", "700"] })

export type ItemVersion = {
  id: string
  versionName?: string
  versionCode?: string
  imageUrl?: string
  year?: number
  rarity?: string
}

export type ItemCardProps = {
  id?: string
  name: string
  number?: string
  owned?: boolean
  nickname?: string
  imageUrl?: string
  manufacturer?: string
  year?: number
  rarity?: string
  copiesCount?: number
  versions?: ItemVersion[]
  onSelect?: () => void
  onInspect?: () => void
  onAdd?: (id: string, versionId?: string) => void
  onVersionChange?: (versionIndex: number) => void
  actionLabel?: string
  actionIcon?: ReactNode
  actionDisabled?: boolean
  size?: "md" | "sm" | "xs" | "compact"
  /** Active: full color | Inactive: grayscale. Default: true (active) */
  isActive?: boolean
}

export function ItemCard({
  id,
  name,
  number,
  nickname,
  imageUrl,
  manufacturer,
  year,
  rarity,
  copiesCount = 0,
  owned = false,
  versions = [],
  onSelect,
  onInspect,
  onAdd,
  onVersionChange,
  actionLabel,
  actionIcon,
  actionDisabled = false,
  size = "md",
  isActive = undefined,
}: ItemCardProps) {
  // Derive isActive from owned if not explicitly provided
  const shouldBeActive = isActive !== undefined ? isActive : owned;
  const [activeVersionIndex, setActiveVersionIndex] = useState(0)

  const hasVersions = versions.length > 0
  const activeVersion = hasVersions ? versions[activeVersionIndex] : null

  const displayImage = activeVersion?.imageUrl || imageUrl
  const displayYear = activeVersion?.year || year
  const displayRarity = activeVersion?.rarity || rarity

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

  const gapTop = isCompact ? "mt-[9px]" : isXs ? "mt-[6px]" : isSm ? "mt-2" : "mt-4"
  const buttonPad = isCompact ? "py-[12px]" : isXs ? "py-[8px]" : isSm ? "py-2" : "py-3"
  const buttonRadius = isCompact ? "rounded-lg" : "rounded-xl"

  const handleVersionChange = (direction: 'prev' | 'next') => {
    if (!hasVersions || versions.length <= 1) return

    setActiveVersionIndex((prev) => {
      const next = direction === 'next' ? prev + 1 : prev - 1
      const newIndex = ((next % versions.length) + versions.length) % versions.length
      onVersionChange?.(newIndex)
      return newIndex
    })
  }

  const buttonLabel = actionLabel || "Agregar"
  const buttonIcon = actionIcon || <Plus className="h-4 w-4" />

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
        !shouldBeActive && "grayscale opacity-75",
      ].join(" ")}
    >
      <div className={[
        "pointer-events-none absolute inset-[6px] rounded-[18px] border",
        "border-ui-card-borderSoft/80 shadow-[inset_0_1px_0_hsl(var(--cx-ui-title)/0.12)]"
      ].join(" ")} />
      <div className={[
        "pointer-events-none absolute -inset-1 rounded-3xl",
        "bg-[radial-gradient(ellipse_at_top,_hsl(var(--cx-ui-card-glow)/0.16),transparent_58%)]"
      ].join(" ")} />

      <div className={"relative overflow-hidden " + imageHeight}>
        {displayImage ? (
          <Image
            src={displayImage}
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

        <div className={[
          "absolute inset-0",
          "bg-gradient-to-b from-transparent via-ui-card-overlay/35 to-ui-card-overlay/85"
        ].join(" ")} />

        {/* Flechas de navegación entre versiones - opacas y alargadas */}
        {hasVersions && versions.length > 1 && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation()
                handleVersionChange('prev')
              }}
              className="absolute left-0 top-0 bottom-0 w-8 flex items-center justify-start pl-1
                bg-gradient-to-r from-ui-card-overlay/40 to-transparent
                opacity-0 group-hover:opacity-100 transition-opacity duration-300
                hover:from-ui-card-overlay/70 z-10"
            >
              <ChevronLeft className="h-5 w-5 text-ui-badge-text/75" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                handleVersionChange('next')
              }}
              className="absolute right-0 top-0 bottom-0 w-8 flex items-center justify-end pr-1
                bg-gradient-to-l from-ui-card-overlay/40 to-transparent
                opacity-0 group-hover:opacity-100 transition-opacity duration-300
                hover:from-ui-card-overlay/70 z-10"
            >
              <ChevronRight className="h-5 w-5 text-ui-badge-text/75" />
            </button>
          </>
        )}

        {/* Badge superior izquierdo: número */}
        {number && (
          <div
            className={[
              "absolute top-3 left-3 rounded-full",
              badgePad,
              isActive
                ? "bg-ui-badge-bg/80 backdrop-blur border border-ui-badge-border text-ui-badge-text"
                : "bg-ui-badge-bg/60 backdrop-blur border border-ui-badge-border/70 text-ui-badge-text/80",
              badgeText,
              "font-semibold",
            ].join(" ")}
          >
            #{number}
          </div>
        )}

        {/* Badge superior derecho: copias */}
        {copiesCount > 0 && (
          <div
            className={[
              "absolute top-3 rounded-full",
              onInspect ? "right-[44px]" : "right-3",
              badgePad,
              isActive
                ? "bg-ui-badge-bg/80 backdrop-blur border border-ui-badge-border text-ui-badge-text"
                : "bg-ui-badge-bg/60 backdrop-blur border border-ui-badge-border/70 text-ui-badge-text/80",
              badgeText,
              "font-semibold",
            ].join(" ")}
          >
            x{copiesCount}
          </div>
        )}

        {onInspect && (
          <button
            type="button"
            aria-label="Abrir inspector"
            onClick={(e) => {
              e.stopPropagation()
              onInspect()
            }}
            className={[
              "absolute top-3 right-3 h-8 w-8 rounded-full",
              "bg-ui-badge-bg/80 border border-ui-badge-border backdrop-blur",
              "text-ui-badge-text",
              "flex items-center justify-center",
              "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
              "transition-opacity duration-200",
              "hover:bg-ui-badge-bg",
            ].join(" ")}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}
      </div>

        <div className={[padX, padTop, padBottom].join(" ")}>
        <div className="min-h-[2.5em] flex items-center">
          <h3
            className={[
              titleFont.className,
              titleSize,
              "leading-tight font-semibold tracking-tight line-clamp-2",
              "text-ui-text-title"
            ].join(" ")}
          >
            {name}
          </h3>
        </div>

        {(nickname || (activeVersion?.versionName)) && (
          <p className={[metaSize, "text-ui-badge-accentText", "mt-0.5"].join(" ")}>
            {nickname || activeVersion?.versionName}
          </p>
        )}

        {(manufacturer || displayYear || displayRarity) && (
          <p className={[metaSize, "text-ui-text-meta", "mt-1"].join(" ")}>
            {manufacturer}
            {manufacturer && (displayYear || displayRarity) ? " · " : ""}
            {displayYear}
            {displayYear && displayRarity ? " · " : ""}
            {displayRarity}
          </p>
        )}

        <button
          onClick={(e) => {
            e.stopPropagation()
            if (actionDisabled) return
            console.log('ItemCard Agregar button clicked:', { id, activeVersion })
            if (!id) {
              console.error('ItemCard: id is undefined')
              alert('Error: ID del item no disponible')
              return
            }
            onAdd?.(id, activeVersion?.id)
          }}
          className={[
            gapTop,
            "w-full",
            buttonPad,
            buttonRadius,
            titleFont.className,
            [
                  "relative overflow-hidden group/btn",
                  "bg-gradient-to-b from-ui-cta-bg to-[hsl(var(--cx-ui-cta-bg)/0.88)]",
                  "border-[2.5px] border-ui-cta-border",
                  "text-ui-cta-text",
                  "shadow-[0_6px_20px_hsl(var(--cx-ui-cta-bg)/0.42),inset_0_1px_0_hsl(255,255,255,0.25),inset_0_-2px_6px_hsl(var(--cx-background)/0.2)]",
                  "hover:shadow-[0_10px_28px_hsl(var(--cx-ui-cta-bg)/0.58),inset_0_1px_0_hsl(255,255,255,0.3),inset_0_-2px_6px_hsl(var(--cx-background)/0.25)] hover:translate-y-[-2px]",
                  "active:shadow-[0_3px_10px_hsl(var(--cx-ui-cta-bg)/0.32),inset_0_2px_4px_hsl(var(--cx-background)/0.3)] active:translate-y-[0px]",
                  "transition-all duration-150",
                ].join(" "),
            actionDisabled ? "opacity-60 cursor-not-allowed" : "",
            "flex items-center justify-center gap-2",
          ].join(" ")}
        >
          {buttonIcon ? <span className="text-current">{buttonIcon}</span> : <Plus className="h-4 w-4 text-current" />}
          {buttonLabel}
        </button>
      </div>
    </div>
  )
}
