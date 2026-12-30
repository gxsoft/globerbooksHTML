import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, '..');

/** Strict topological dependency order for zero-dependency single-file HTML bundling. */
export const MODULE_ORDER = Object.freeze([
  'src/errors/app-error.js',
  'src/validators/book-validator.js',
  'src/validators/author-validator.js',
  'src/validators/snapshot-validator.js',
  'src/repositories/storage-adapter.js',
  'src/repositories/json-document-store.js',
  'src/services/author-service.js',
  'src/services/openlibrary-service.js',
  'src/services/book-service.js',
  'src/services/database-service.js',
  'src/controllers/book-controller.js',
  'src/controllers/author-controller.js',
  'src/controllers/database-controller.js',
  'src/controllers/virtual-router.js',
  'src/data/app-meta.js',
  'src/data/seed-authors.js',
  'src/data/seed-books.js',
  'src/ui/ui-helpers.js',
  'src/ui/ghost-svg.js',
  'src/ui/book-views.js',
  'src/ui/author-views.js',
  'src/ui/dual-popup.js',
  'src/ui/export-print.js',
  'src/ui/app-controller.js',
]);

/**
 * Strip ES module `import` statements and `export` prefixes so modules run cleanly inside a browser IIFE.
 * @param {string} sourceCode - Raw ES module source.
 * @returns {string} Browser-ready plain JS code block.
 */
export function stripModuleSyntax(sourceCode) {
  const withoutImports = sourceCode.replace(
    /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"];\s*$/gm,
    '',
  );
  return withoutImports
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
    .replace(/<\/script>/gi, '<\\/script>')
    .trim();
}

/**
 * Build the browser initialization bootstrap appended at the end of the IIFE.
 * @returns {string} Bootstrap JavaScript snippet.
 */
function buildBootstrapScript() {
  return [
    'const APP_DATA = Object.freeze({ books: SEED_BOOKS, authors: SEED_AUTHORS });',
    'let appController = null;',
    'const storageAdapter = new SafeStorageAdapter();',
    'const api = createGloberBooksApi({',
    "  storageAdapter, profile: 'DEMO', seedBooks: APP_DATA.books, seedAuthors: APP_DATA.authors,",
    '});',
    'const dualPopup = createDualPopupSystem({ getState: () => appController.state });',
    'const exportPrint = createExportPrintController({',
    '  api, appMeta: APP_META,',
    '  showToast: (msg) => appController.showToast(msg),',
    '  refreshData: () => appController.refreshData(),',
    '});',
    'appController = createAppController({',
    '  api, appMeta: APP_META, storageAdapter, dualPopup, exportPrint,',
    '});',
    'function startGloberBooks() {',
    '  try {',
    '    dualPopup.init();',
    '    exportPrint.init();',
    '    appController.init();',
    '  } catch (err) {',
    "    console.error('GloberBooks initialization error:', err);",
    '  }',
    '}',
    "if (document.readyState === 'loading') {",
    "  document.addEventListener('DOMContentLoaded', startGloberBooks);",
    '} else {',
    '  startGloberBooks();',
    '}',
  ].join('\n');
}

/**
 * Assemble all modular `src/` assets into the final 100% browser-only `dist/globerbooks.html`.
 * @param {string} [rootDir=projectRoot] - Project root directory.
 * @returns {{outputPath: string, html: string, bytes: number}} Build result metadata.
 */
export function buildGloberBooksHtml(rootDir = projectRoot) {
  const templatePath = path.join(rootDir, 'src/ui/template.html');
  const stylesPath = path.join(rootDir, 'src/ui/styles.css');
  const printPath = path.join(rootDir, 'src/ui/print.css');
  const outputPath = path.join(rootDir, 'dist/globerbooks.html');

  const template = fs.readFileSync(templatePath, 'utf8');
  const stylesCss = fs.readFileSync(stylesPath, 'utf8').trim();
  const printCss = fs.readFileSync(printPath, 'utf8').trim();

  const bundledModules = MODULE_ORDER.map((relPath) => {
    const absPath = path.join(rootDir, relPath);
    const stripped = stripModuleSyntax(fs.readFileSync(absPath, 'utf8'));
    return `/* --- ${relPath} --- */\n${stripped}`;
  }).join('\n\n');

  const fullScript = `(function () {\n'use strict';\n\n${bundledModules}\n\n${buildBootstrapScript()}\n})();`;
  const html = template
    .replace('/*__STYLES_CSS__*/', () => stylesCss)
    .replace('/*__PRINT_CSS__*/', () => printCss)
    .replace('/*__APP_BUNDLE_JS__*/', () => fullScript);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, html, 'utf8');
  return { outputPath, html, bytes: Buffer.byteLength(html, 'utf8') };
}

const isMainExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainExecution) {
  const { outputPath, bytes } = buildGloberBooksHtml();
  console.log(`Built ${outputPath} (${(bytes / 1024).toFixed(1)} KB)`);
}
