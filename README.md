# Cozy Corner Pharmacy

A cozy first-person pharmacy game built with Three.js. Take prescriptions, label bottles,
find medicine on the shelves, count pills by fives, and level up to unlock new tasks.

## Play

- **Online:** pushed to `main` → automatically deployed to GitHub Pages (see the Actions tab for the URL).
- **Offline:** run `python3 build.py`, then open `dist/cozy-pharmacy.html` in any browser. No server needed.

**Controls:** WASD walk · Shift run · Mouse look · E / Click interact · M music · F fullscreen · Esc pause

## Development

```
src/            game modules (concatenated in the order listed in build.py)
src/template.html   page shell; /*FONTS*/, /*THREE*/, /*GAME*/ get filled in by the build
vendor/         three.module.min.js and the two web fonts, inlined by the build
build.py        bundles everything into one self-contained HTML file in dist/
```

Edit files in `src/`, run `python3 build.py`, refresh the page. To add a new module,
add it to `ORDER` in `build.py`.

## Third-party

- [three.js](https://threejs.org) — MIT
- Nunito and Patrick Hand fonts — SIL Open Font License
