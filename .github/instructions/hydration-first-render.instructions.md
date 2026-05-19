---
applyTo: "mobile/**/*.{ts,tsx}"
---

# Hydration-First Render Rule (Mobile)

This rule is **binding** for every render surface under `mobile/`.

## Core principle

Never render default/placeholder content and then overlay the real data when
it arrives. Always:

1. Compute every input the surface needs.
2. Decide whether the package is renderable.
3. Only then mount the surface with its final shape.

The few microseconds of perceived speed are not worth the visible flicker —
flicker is the dominant signal that the app looks amateur.

## Primitive

Use `mobile/components/system/HydrationGate.tsx`. It accepts:

- `ready: boolean` — true when every input has resolved.
- `holdFor?: number` — frames to keep the gate closed after `ready` flips
  true (used when a native transform/opacity reset must paint before content
  mounts). Default 0.
- `fallback?: React.ReactNode` — content rendered while closed. Default `null`.

Wrap any block whose props depend on async stores, animation parking,
identifier swaps, etc.

## Mandatory order for animated swaps

For Animated.Value-driven transitions (deck cards, modals, hero swaps), the
order is non-negotiable:

1. Animate out the **old** content.
2. `Animated.setValue` the new parked position (off-screen, opacity 0).
3. Change React state for the new identity.
4. `requestAnimationFrame` twice — first flush lets React commit, second flush
   lets the native driver paint the parked transform.
5. Only then animate in.

Inverting steps 2 and 3 produces the classic one-frame
"old transform + new content" flash. Reference implementation:
`transitionToNextCard` in `mobile/app/(tabs)/PublicShowcase.tsx`.

## Image hydration

Image flicker counts as a violation of this rule. For any deck, list, or
carousel that mounts images progressively, prefetch the relevant URLs with
`Image.prefetch(url)` from `react-native` in a `useEffect` keyed on the
index/window. Reference: deck neighbor prefetch in PublicShowcase.

## Review heuristics — reject if

- `<X someValue={value ?? 'placeholder'} />` for user-visible data when the
  real value can be computed before mount.
- Heavy surface mounted inside a Suspense fallback that shows partial info.
- `setState` called after `Animated.setValue` when both must paint in the
  same frame.
- New translation keys consumed without verifying the translation provider
  is hydrated.
