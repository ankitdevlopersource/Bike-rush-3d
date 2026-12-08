import fs from 'fs';
import path from 'path';

const distDir = path.resolve(process.cwd(), 'dist');
const assetsDir = path.resolve(distDir, 'assets');

if (!fs.existsSync(distDir) || !fs.existsSync(path.resolve(distDir, 'index.html'))) {
  console.error('ERROR: dist/index.html missing. Run `npm run build` first.');
  process.exit(1);
}

const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(full);
  }
}
walk(distDir);

const jsFiles = files.filter((f) => f.endsWith('.js'));
const cssFiles = files.filter((f) => f.endsWith('.css'));
const woff2Files = files.filter((f) => f.endsWith('.woff2'));

if (jsFiles.length === 0) {
  console.error('ERROR: No bundled JavaScript runtime found in dist/');
  process.exit(1);
}
if (cssFiles.length === 0) {
  console.error('ERROR: No bundled CSS stylesheet found in dist/');
  process.exit(1);
}
if (woff2Files.length === 0) {
  console.error('ERROR: No local bundled .woff2 font files found in dist/assets/');
  process.exit(1);
}

const forbiddenPatterns = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'generativelanguage.googleapis.com',
  'GEMINI_API_KEY',
  'api.openai.com',
];

for (const f of [...jsFiles, ...cssFiles, path.resolve(distDir, 'index.html')]) {
  const content = fs.readFileSync(f, 'utf-8');
  for (const pat of forbiddenPatterns) {
    if (content.includes(pat)) {
      console.error(`ERROR: Forbidden remote/AI reference "${pat}" found in ${path.relative(process.cwd(), f)}`);
      process.exit(1);
    }
  }
}

console.log(
  `Asset manifest verification PASSED: ${jsFiles.length} JS bundle(s), ${cssFiles.length} CSS bundle(s), ${woff2Files.length} bundled WOFF2 fonts in ${path.relative(process.cwd(), assetsDir)}. Zero AI APIs or external CDNs detected.`
);
