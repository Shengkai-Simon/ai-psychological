/**
 * Generates Supabase TypeScript types and saves them as UTF-8.
 * Workaround for Windows PowerShell which defaults to UTF-16 when using '>'.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const output = execSync(
  'npx supabase@latest gen types typescript --project-id dkcplbhextxnilgichks --schema public',
  { encoding: 'utf8' }
);

const outputPath = path.join(__dirname, '../src/types/database.ts');
// Write as UTF-8 without BOM — important for Windows environments
fs.writeFileSync(outputPath, output, { encoding: 'utf8', flag: 'w' });
// Verify no BOM was written
const buf = fs.readFileSync(outputPath);
if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) {
  fs.writeFileSync(outputPath, buf.slice(3), { flag: 'w' });
  console.log('✓ BOM removed');
}
console.log('✓ Types generated and saved as UTF-8 →', outputPath);
