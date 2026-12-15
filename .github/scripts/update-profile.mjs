// Runs on a schedule: reads the account's newest work, rewrites the marked block
// in README.md, and lets the workflow commit the difference.

import { readFile, writeFile } from 'node:fs/promises';
import { buildActivitySection, replaceSection, pushesFromRepoCommits } from './lib/activity.mjs';

const USER = process.env.PROFILE_USER || 'sravan793';
const TOKEN = process.env.GITHUB_TOKEN || '';
const README = 'README.md';
const RECENT = 4;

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

const repos = await api(`/users/${USER}/repos?per_page=100&sort=pushed`);

// Newest commit per recently pushed repository: real messages, not "pushed changes".
const active = repos
  .filter((repo) => !repo.fork)
  .slice(0, RECENT);

const commits = [];
for (const repo of active) {
  try {
    const [latest] = await api(`/repos/${repo.full_name}/commits?per_page=1`);
    if (latest) commits.push({ repo: repo.full_name, commit: latest.commit });
  } catch (error) {
    console.log(`skipping ${repo.full_name}: ${error.message}`);
  }
}

const readme = await readFile(README, 'utf8');
const section = buildActivitySection({
  pushes: pushesFromRepoCommits(commits),
  repos,
  now: new Date()
});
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
