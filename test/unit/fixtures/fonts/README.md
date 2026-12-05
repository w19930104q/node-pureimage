# Test fonts

- `SourceSansPro-*.ttf`: Source Sans Pro by Adobe, SIL Open Font License 1.1.
- `Lato-Medium.ttf`: Lato by Łukasz Dziedzic (tyPoland), SIL Open Font License 1.1
  (https://openfontlicense.org), copied from the Web Platform Tests `fonts/` directory.
  Used because its GSUB table has an extension lookup that opentype.js 1.3.4 can't apply.
- `CJKFallback-Subset.otf`: a small subset of Noto Sans CJK SC by Google/Adobe, SIL Open Font
  License 1.1, containing only the Han characters used by
  `test/font-fallback-stable-metrics.test.ts`. It exercises per-character font fallback without
  requiring a system CJK font or bundling the full 19 MB TTC.
