// Writes every translatable line, by key, with its English source, for
// translators: docs/i18n/strings.en.json. A translation goes in
// apps/client-babylon/public/locales/<locale>.json as { key: text } (any
// subset: untranslated keys show in English).
//
//   PATH=/usr/local/bin:$PATH apps/server/node_modules/.bin/tsx tools/i18n/extract.ts

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { catalogue } from "../../shared/i18nCatalog.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const strings = catalogue();
writeFileSync(join(root, "docs/i18n/strings.en.json"), JSON.stringify(strings, null, 1) + "\n");
console.log(`${Object.keys(strings).length} strings -> docs/i18n/strings.en.json`);
