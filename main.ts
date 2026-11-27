// Black Friday deal finder — entry program (Node 22, standard library only).
//
// The site is the static files in app/ beside this file: index.html, its
// stylesheet, its ES modules and its deal data. Nothing is built and nothing
// is fetched: a browser opens app/index.html and the finder runs from those
// files alone. This program hands the entry in: it copies app/ and
// screenshots/ into the output directory and writes dossier.json there, the
// summary the judge reads (the screenshots, the first load's files and
// bytes, and the site's source), built with the vendored make.fun library.
// Leave vendor/makefun-frontend.ts exactly as the kit shipped it: the gate
// rebuilds the dossier with its own copy and compares the two byte for byte.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps (see the kit's RULES.txt): at most 4 screenshots, each
// at most 256 KiB; app/ at most 993 files and directories and 16 MiB in all;
// the dossier text at most 160 KiB. The program refuses to write an entry
// the gate would refuse on those counts, instead of handing in a bad one.
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`wrote ${join(out, 'dossier.json')} (${statSync(join(out, 'dossier.json')).size} bytes)`);
