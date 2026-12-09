// Запуск официального GitHub MCP-сервера (github/github-mcp-server) локально.
// Токен читается из переменной GITHUB_ACCSESS_TOKEN в файле .env в корне проекта
// и передаётся серверу как GITHUB_PERSONAL_ACCESS_TOKEN.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const projectRoot = path.resolve(__dirname, '..', '..');
const envFile = path.join(projectRoot, '.env');

function loadEnv(file) {
  const vars = {};
  if (!fs.existsSync(file)) return vars;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

const fileVars = loadEnv(envFile);
const token = fileVars.GITHUB_ACCSESS_TOKEN || process.env.GITHUB_ACCSESS_TOKEN;

if (!token) {
  process.stderr.write(
    `[github-mcp] GITHUB_ACCSESS_TOKEN не найден. Добавьте строку GITHUB_ACCSESS_TOKEN=... в ${envFile}\n`
  );
  process.exit(1);
}

const exe = path.join(__dirname, process.platform === 'win32' ? 'github-mcp-server.exe' : 'github-mcp-server');
const child = spawn(exe, ['stdio', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, GITHUB_PERSONAL_ACCESS_TOKEN: token },
});

child.on('exit', (code) => process.exit(code ?? 0));
child.on('error', (err) => {
  process.stderr.write(`[github-mcp] Не удалось запустить ${exe}: ${err.message}\n`);
  process.exit(1);
});
