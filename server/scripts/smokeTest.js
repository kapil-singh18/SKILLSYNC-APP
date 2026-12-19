const baseUrlArg = process.argv[2];

if (!baseUrlArg) {
  process.stderr.write(
    'Usage: npm --prefix server run smoke -- <baseUrl>\nExample: npm --prefix server run smoke -- https://skillsync-api.onrender.com\n',
  );
  process.exit(1);
}

const baseUrl = baseUrlArg.replace(/\/+$/, '');
const results = [];

function record(name, pass, detail) {
  results.push({ name, pass, detail });
}

function hasForbiddenLeak(text) {
  const lower = String(text || '').toLowerCase();
  return lower.includes('"stack"') || lower.includes('mongodb+srv');
}

async function safeFetch(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  return { res, text };
}

async function run() {
  // 1. Health & readiness
  for (const endpoint of ['/api/health', '/api/health/ready']) {
    const { res, text } = await safeFetch(`${baseUrl}${endpoint}`);
    record(
      `GET ${endpoint} returns 200`,
      res.status === 200 && !hasForbiddenLeak(text),
      `status=${res.status}`,
    );
  }

  // 2. Security headers
  {
    const { res } = await safeFetch(`${baseUrl}/api/health`);
    const nosniff = res.headers.get('x-content-type-options') === 'nosniff';
    const xfo = Boolean(res.headers.get('x-frame-options'));
    record(
      'Security headers present',
      nosniff && xfo,
      `x-content-type-options=${res.headers.get('x-content-type-options') || 'missing'}, x-frame-options=${res.headers.get('x-frame-options') || 'missing'}`,
    );
  }

  // 3. Protected routes return 401 when unauthenticated
  for (const endpoint of [
    '/api/profile',
    '/api/roadmaps',
    '/api/notifications/unread-count',
    '/api/search?q=react',
  ]) {
    const { res, text } = await safeFetch(`${baseUrl}${endpoint}`);
    record(
      `GET ${endpoint} unauth -> 401`,
      res.status === 401 && !hasForbiddenLeak(text),
      `status=${res.status}`,
    );
  }

  // 4. Admin routes stay hidden (404)
  for (const endpoint of ['/api/admin/overview', '/api/admin/users', '/api/admin/audit']) {
    const { res, text } = await safeFetch(`${baseUrl}${endpoint}`);
    record(
      `GET ${endpoint} unauth -> 404`,
      res.status === 404 && !hasForbiddenLeak(text),
      `status=${res.status}`,
    );
  }

  // 5. CORS rejects unlisted origin
  {
    const evilOrigin = 'https://unlisted-origin.invalid';
    const { res } = await safeFetch(`${baseUrl}/api/health`, {
      headers: { Origin: evilOrigin },
    });
    const acao = res.headers.get('access-control-allow-origin');
    record(
      'CORS rejects unlisted origin',
      !acao || acao !== evilOrigin && acao !== '*',
      `access-control-allow-origin=${acao || 'none'}`,
    );
  }

  // 6. Malformed JSON returns clean 400 or 422 with no stack/URI leak
  {
    const { res, text } = await safeFetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email":',
    });
    record(
      'Malformed JSON returns 400/422 cleanly',
      (res.status === 400 || res.status === 422) && !hasForbiddenLeak(text),
      `status=${res.status}`,
    );
  }

  const maxName = Math.max(...results.map((r) => r.name.length), 10);
  let failures = 0;
  process.stdout.write(`\nSkillSync Deployment Smoke Test (${baseUrl})\n`);
  process.stdout.write(`${'-'.repeat(maxName + 30)}\n`);
  for (const r of results) {
    const badge = r.pass ? 'PASS' : 'FAIL';
    if (!r.pass) failures += 1;
    process.stdout.write(`${badge}  ${r.name.padEnd(maxName)}  (${r.detail})\n`);
  }
  process.stdout.write(`${'-'.repeat(maxName + 30)}\n`);
  process.stdout.write(
    `Result: ${results.length - failures}/${results.length} passed.\n\n`,
  );

  process.exit(failures > 0 ? 1 : 0);
}

run().catch((err) => {
  process.stderr.write(`Smoke test aborted: ${err.message}\n`);
  process.exit(1);
});
