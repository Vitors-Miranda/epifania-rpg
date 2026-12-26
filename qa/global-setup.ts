import * as fs from 'node:fs';
import * as path from 'node:path';

export default async function globalSetup(): Promise<void> {
  const target = process.env.QA_TARGET ?? 'local';
  const append = process.env.QA_APPEND === '1';
  const reportDir = path.resolve('qa-report');
  fs.mkdirSync(reportDir, { recursive: true });
  const findings = path.join(reportDir, `findings-${target}.jsonl`);
  if (!append) {
    fs.rmSync(findings, { force: true });
    const screens = path.join(reportDir, 'screens', target);
    // Espelhos de execuções anteriores do mesmo alvo são substituídos.
    fs.rmSync(screens, { recursive: true, force: true });
    fs.mkdirSync(screens, { recursive: true });
  } else {
    fs.mkdirSync(path.join(reportDir, 'screens', target), { recursive: true });
  }
}
