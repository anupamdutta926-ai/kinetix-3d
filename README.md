# KINETIX — 3D Performance Footwear Lab

An original interactive, auto-animated 3D footwear showcase and demo storefront built with **Three.js** and **Vite**.

## Features
- **Cinematic `KINETIX` Launch Intro** — Geometric diamond monogram & staggered typography animation fading straight into the 3D studio.
- **`ANATOMY` (Exploded 3D Layer View)** — Five sculpted procedural 3D layers (**Shell**, **Liner**, **Core**, **Coils**, **Grip**) on a dark obsidian turntable with glowing accent rings, dynamic SVG leader arrows, auto-tour playback, flipped herringbone outsole inspection, and orbit controls.
- **3D Auto-Packing Box Animation** — Clicking **ADD TO BAG** smoothly snaps all layers shut, unfolds a dark obsidian & accent-trimmed 3D shoebox, drops the shoe inside, closes the labeled lid (`KINETIX · UK SIZE`), and launches it into your bag before redirecting automatically to checkout.
- **Express Checkout & Payment (Demo)** — Order summary, delivery form, UPI / Card / Cash on Delivery tabs, and generated order confirmation (`#KTX-XXXXX`). *(Simulated checkout — no real charges.)*
- **`GALLERY` (Giant-Typography 3D Carousel)** — 7 distinct procedural 3D silhouettes (*Apex 01, Strata, Verve, Pulse, Monolith, Drift, Aura*) in front of matching oversized display typography.
- **Lab Modes** — `EXPLORE`, `MOTION` (stride gait & coil compression), `IMPACT` (drop-and-rebound test), `STUDIO` (360° showcase), `JOURNAL` (material specs), and `VAULT` (stacked 3D shoeboxes).

## Run Locally
```bash
npm install
npm run dev
```
Or double-click **`START.bat`** on Windows.

## Build & Deploy (Free on GitHub Pages)
```bash
npm run build
```
Push to a public GitHub repo and enable **Settings → Pages → Source: GitHub Actions**. The included workflow publishes automatically.

## Tech Stack
- Three.js (procedural WebGL geometry & cached canvas PBR textures)
- Vite
- Vanilla JavaScript, HTML5, CSS3
