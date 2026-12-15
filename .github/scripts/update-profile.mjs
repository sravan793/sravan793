// Runs on a schedule: reads the account's public activity, rewrites the marked
// block in README.md, and lets the workflow commit the difference.

import { readFile, writeFile } from 'node:fs/promises';
import { buildActivitySection, replaceSection } from './lib/activity.mjs';

const USER = process.env.PROFILE_USER || 'sravan793';
const TOKEN = process.env.GITHUB_TOKEN || '';
const README = 'README.md';

async function api(path) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'profile-activity-workflow',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
    }
  });
  if (!response.ok) {
    throw new Error(`${path} answered ${response.status}`);
  }
  return response.json();
}

const [events, repos] = await Promise.all([
  api(`/users/${USER}/events/public?per_page=30`),
  api(`/users/${USER}/repos?per_page=100&sort=created`)
]);

const readme = await readFile(README, 'utf8');
const section = buildActivitySection({ events, repos, now: new Date() });
const updated = replaceSection(readme, section);

if (!updated) {
  console.log('No activity markers in README.md, nothing to do.');
  process.exit(0);
}

if (updated === readme) {
  console.log('Activity section already current.');
  process.exit(0);
}

await writeFile(README, updated, 'utf8');
console.log('Activity section updated.');
