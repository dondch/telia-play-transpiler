# Telia Play Local File Transpiler

Transpiles Telia Play JavaScript files (downloaded from a webOS TV) so they run on **webOS 6** (Chrome 53).

## Background

Telia Play's web app uses modern JavaScript that webOS 6's older Chromium engine cannot execute. This tool uses Babel to transpile the JS files down to ES5-compatible code and also handles some quirks in Telia's build output, such as:

- Renaming Babel helper variables to avoid naming collisions when multiple files are loaded together
- Patching/stubbing accidentally-included Vitest test framework code

## Requirements

- [Node.js](https://nodejs.org/) (v14 or later)

## Setup

```bash
git clone <this-repo>
cd telia-transpiler
npm install
```

## Usage

1. On your webOS TV, open the browser and navigate to the Telia Play web app.
2. Download the JavaScript files (e.g. `app.js`, `common.*.js`, `main.*.js`).
3. Copy the downloaded files into the `original-files/` directory:

```
original-files/
├── app.js
├── common.cc13fb05.js
└── main.92464a59.js
```

4. Run the transpiler:

```bash
npm run transpile
```

5. The transpiled files will be written to the `transpiled/` directory.
6. Copy the files from `transpiled/` into your webOS loader app (e.g. `your-loader-app/js/transpiled/`).

## How It Works

- **Babel** (`@babel/preset-env`) targets Chrome 53, converting modern ES2015+ syntax to ES5.
- **Helper deduplication**: Babel injects helper functions (e.g. `_excluded`, `_defineProperty`) into each file. When multiple transpiled files run in the same global scope, these helpers clash. The transpiler renames each helper with a file-specific suffix.
- **Vitest stub**: Telia's production bundle accidentally includes Vitest internals that throw errors at runtime. The transpiler patches these to no-ops.

## Output

Transpiled files are saved with the same filenames into the `transpiled/` directory.

## License

MIT
