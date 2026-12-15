// Builds the markdown that goes between the activity markers in the profile README.
// Pure functions only: the workflow supplies the data, the tests supply fake data.

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function pushesFromEvents(events, limit = 4) {
  const pushes = (events || []).filter((event) => event.type === 'PushEvent' && event.payload);
  const seen = new Set();
  const rows = [];
  for (const event of pushes) {
    const repo = event.repo && event.repo.name;
    if (!repo || seen.has(repo)) continue;
    seen.add(repo);
    const commits = event.payload.commits || [];
    const message = commits.length ? commits[0].message.split('\n')[0] : 'pushed changes';
    rows.push({ repo, message, at: event.created_at });
    if (rows.length >= limit) break;
  }
  return rows;
}

// The commits endpoint is the reliable source: one call per repository, real messages.
export function pushesFromRepoCommits(list, limit = 4) {
  return (list || [])
    .filter((item) => item && item.commit && item.commit.message)
    .slice(0, limit)
    .map((item) => ({
      repo: item.repo,
      message: item.commit.message.split('\n')[0],
      at: (item.commit.author && item.commit.author.date) || item.commit.committer.date
    }));
}

export function newestRepos(repos, limit = 3) {
  return (repos || [])
    .filter((repo) => !repo.fork)
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit)
    .map((repo) => ({
      name: repo.name,
      url: repo.html_url,
      description: repo.description ? repo.description : 'No description yet',
      language: repo.language,
      stars: repo.stargazers_count || 0
    }));
}

const trim = (text, max = 72) => (text.length > max ? text.slice(0, max - 1) + '…' : text);

export function buildActivitySection({ pushes, repos, now = new Date() } = {}) {
  const rows = (pushes || []).slice(0, 4).map((push) => ({ ...push, message: trim(push.message) }));
  const fresh = newestRepos(repos);
  const lines = [];

  lines.push('### Recent activity');
  lines.push('');

  if (rows.length === 0) {
    lines.push('_No public pushes yet._');
  } else {
    lines.push('| When | Repository | Last commit |');
    lines.push('| :--- | :--- | :--- |');
    for (const push of rows) {
      lines.push(`| ${shortDate(push.at)} | [${push.repo}](https://github.com/${push.repo}) | ${push.message.replace(/\|/g, '\\|')} |`);
    }
  }

  lines.push('');
  lines.push('### Newest repositories');
  lines.push('');

  if (fresh.length === 0) {
    lines.push('_Nothing public yet._');
  } else {
    for (const repo of fresh) {
      const meta = [repo.language, repo.stars > 0 ? `${repo.stars} ★` : null].filter(Boolean).join(' · ');
      lines.push(`- **[${repo.name}](${repo.url})** — ${repo.description}${meta ? ` _(${meta})_` : ''}`);
    }
  }

  lines.push('');
  lines.push(`<sub>Updated ${shortDate(now.toISOString())} · written by a scheduled workflow, not by hand</sub>`);

  return lines.join('\n');
}

export function replaceSection(readme, section) {
  const start = '<!-- activity:start -->';
  const end = '<!-- activity:end -->';
  const a = readme.indexOf(start);
  const b = readme.indexOf(end);
  if (a === -1 || b === -1 || b < a) return null;
  return readme.slice(0, a + start.length) + '\n' + section + '\n' + readme.slice(b);
}
