---
name: apple-design
description: Apple's approach to interface design and fluid, physical motion, translated for the web. Use when building or reviewing gesture-driven UI, spring animations, drag/swipe/sheet interactions, momentum and interruptible transitions, translucent materials and depth, typography (optical sizing, tracking, leading), reduced-motion, or the design foundations (feedback, spatial consistency, restraint) behind Apple-style interfaces.
---

# Apple Design

How Apple builds interfaces that stop feeling like a computer and start feeling like an extension of you — distilled from Apple's WWDC design talks (*Designing Fluid Interfaces*, *The Details of UI Typography*, *Principles of Great Design*) and translated for the web (CSS, Pointer Events, spring libraries like Motion/Framer Motion).

## 1. Response — kill latency
- **Respond on pointer-down, not on release.** Highlight a button the instant it is pressed (`:active { transform: scale(0.97); transition: transform 100ms ease-out; }`).
- Audit debounces, artificial timers, and tap delays.
- Feedback must be continuous *during* the interaction (drag, slider, drawer), not just at the end.

## 2. Direct manipulation — 1:1 tracking
- Dragged content stays glued to the pointer and respects the grab offset.
- Use Pointer Events with `setPointerCapture` and track a short velocity/position history for release momentum.

## 3. Interruptibility
- Every animation must be interruptible and redirectable mid-flight. Never lock out input during a transition.
- Always animate from the *presentation* (live) value, never the target value.
- Avoid CSS transitions/`@keyframes` for gesture-driven UI; use springs that carry velocity through re-targets.

## 4. Behavior over animation — use springs
- **Default UI spring:** critically damped, no overshoot (`bounce: 0`, `duration: 0.3–0.4` in Motion/Framer Motion, corresponding to Apple damping `1.0`).
- **Momentum/flick spring:** subtle bounce (`bounce: 0.2`, `duration: 0.4`, Apple damping `~0.8`) only when preceded by a physical gesture.

## 5. Velocity handoff & momentum projection
- Pass the pointer's release velocity as the spring's initial velocity so there is no seam between drag and animation.
- Project resting endpoint using exponential decay (`current + (v / 1000) * d / (1 - d)` with `d ≈ 0.998`) and snap to the nearest target from that projection.

## 6. Spatial consistency & soft boundaries
- Enter and exit along the same path; anchor popovers/menus/sheets to their trigger (`transform-origin`).
- At edges, use progressive rubber-band resistance instead of a hard stop.

## 7. Materials & depth — translucency
- Build nav/toolbars/sheets as translucent layers (`backdrop-filter: blur(20px) saturate(180%)` + semi-transparent background + bright top edge `border-top: 1px solid rgba(255, 255, 255, 0.4)`).
- Never stack a light translucent surface on another.
- Use scroll edge fades instead of hard 1px dividers under sticky headers.
- Pair modal tasks with a dimming scrim; use translucency without scrim for parallel panels.

## 8. Multimodal feedback & accessibility
- Reserve haptics/sound for meaningful moments (success, error, commit, snap) and trigger them on the exact same frame as the visual change.
- Respect `prefers-reduced-motion: reduce` (cross-fades instead of slides/springs), `prefers-reduced-transparency: reduce` (raise opacity, drop blur), and `prefers-contrast: more` (near-solid backgrounds with clear borders).

## 9. Typography — optical sizing, tracking, leading
- Large display text: negative tracking (`-0.02em`), tight leading (`1.05`).
- Body text: system font (`system-ui, sans-serif`), comfortable leading (`1.5`), tracking near `0`.
- Build hierarchy from weight + size + leading together, and use `rem`/`em` spacing so layouts scale with text size.

## 10. Design foundations
- Serve Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity (not minimalism), Craft, and Delight.
- Provide four kinds of feedback: status, completion, warning, error.
- Use direct, specific labels (e.g. "Historique", "Enregistrer") rather than vague umbrellas.