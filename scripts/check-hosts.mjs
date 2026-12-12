#!/usr/bin/env node
/**
 * Are the hosts up yet?
 *
 * The MerisLabs team went on a Vercel fair-use CPU hold on 2026-12-11 and comes
 * off on 2027-01-10 unless the team is upgraded first. Until then every
 * deployment answers 402 DEPLOYMENT_DISABLED, and `www.lawyard.org` answers 200
 * from WordPress, which is not the same thing as the app being back.
 *
 *   node scripts/check-hosts.mjs
 *
 * Exits 0 when the app hosts are serving again, 1 while they are not, so a cron
 * or a CI job can treat it as a signal. `--expect=402` flips that: it exits 0
 * while the hold is still in place, which is what a watcher wants.
 */

const APP_HOSTS = [
  'https://directory.lawyard.org/',
  'https://lawyard-v2.vercel.app/',
  'https://preview.lawyard.org/',
];

const WORDPRESS_HOST = 'https://www.lawyard.org/';

const expectArg = process.argv.find((arg) => arg.startsWith('--expect='));
const expect = expectArg ? Number(expectArg.split('=')[1]) : null;

async function status(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, { redirect: 'manual', signal: controller.signal });
    return response.status;
  } catch (error) {
    return `ERR ${error?.name ?? error}`;
  } finally {
    clearTimeout(timer);
  }
}

const results = [];
for (const url of [...APP_HOSTS, WORDPRESS_HOST]) {
  results.push([url, await status(url)]);
}

const width = Math.max(...results.map(([url]) => url.length));
for (const [url, code] of results) {
  const note =
    url === WORDPRESS_HOST
      ? code === 200
        ? 'WordPress — the public news site, unaffected by the hold'
        : 'WordPress — unexpected'
      : code === 402
        ? 'DEPLOYMENT_DISABLED (the hold)'
        : code === 200
          ? 'serving'
          : 'check the dashboard';
  console.log(`${url.padEnd(width)}  ${String(code).padEnd(6)} ${note}`);
}

const appStates = results.filter(([url]) => url !== WORDPRESS_HOST).map(([, code]) => code);
const appServing = appStates.every((code) => code === 200);
const held = appStates.every((code) => code === 402);

console.log(
  appServing
    ? '\nThe app is serving again. Next: confirm the reader is cached (x-nextjs-cache HIT, s-maxage=300) and that Bytespider is refused (403, x-guard).'
    : held
      ? '\nStill on the hold. It lifts on 2027-01-10 on its own, or the team upgrades to Pro.'
      : '\nMixed state: some app hosts answer and some do not. Read the table, not the summary.'
);

if (expect !== null) process.exit(appStates.every((code) => code === expect) ? 0 : 1);
process.exit(appServing ? 0 : 1);
