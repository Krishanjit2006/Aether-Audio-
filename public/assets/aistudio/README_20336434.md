# GooeyNav — Directional Liquid SDF

A tactile, physics-driven navigation bar featuring a WebGL2 signed distance field (SDF) shader, directional Bezier liquid droplets, spring-based pill transitions, and crisp `clip-path` text inversion.

## ✨ Features
- 💧 **WebGL2 Liquid SDF**: Smooth-min metaball blending (`sdPill` + `sdCapsule`) with subtle matte-ceramic shading and automatic CPU/CSS fallback.
- 🧲 **Magnetic Hover & Spring Physics**: Active pill subtly leans toward hovered items, responds to pointer press impulses, and settles with damped spring motion.
- 🌗 **Dark & Light Themes + Accent Swatches**: Smoked-glass dark and warm paper light modes with WCAG AA contrast-matched ink for Default, Cobalt, Coral, and Sage finishes.
- 🔗 **Real Hash Routing & Reusable API**: Modular `createGooeyNav(root, options)` API preserving native anchor links, `hashchange` back/forward sync, and `aria-current="page"`.
- ♿ **Accessible & Responsive**: `ArrowLeft` / `ArrowRight` / `Home` / `End` keyboard navigation, `prefers-reduced-motion` support, and conditional horizontal scrolling on narrow screens.


## 📁 File Structure
```
navigations/Navigation-8/
├── index.html           # Full WebGL2 SDF component & studio demo
└── README.md            # Documentation
```
