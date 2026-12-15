import test from 'node:test';
import assert from 'node:assert/strict';
import { pushesFromEvents, pushesFromRepoCommits, newestRepos, buildActivitySection, replaceSection } from '../.github/scripts/lib/activity.mjs';

const push = (repo, message, at) => ({
  type: 'PushEvent',
  repo: { name: repo },
  created_at: at,
  payload: { commits: [{ message }] }
});

test('latestPushes takes the newest commit message per repo', () => {
  const rows = pushesFromEvents([push('sravan793/ping', 'add realtime channels', '2026-12-15T05:00:00Z')]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].message, 'add realtime channels');
  assert.equal(rows[0].repo, 'sravan793/ping');
});

test('latestPushes keeps only the most recent push per repo', () => {
  const rows = pushesFromEvents([
    push('sravan793/ping', 'second', '2026-12-15T05:00:00Z'),
    push('sravan793/ping', 'first', '2026-12-14T05:00:00Z')
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].message, 'second');
});

test('latestPushes respects the limit', () => {
  const rows = pushesFromEvents([
    push('a/one', 'x', '2026-12-15T05:00:00Z'),
    push('a/two', 'y', '2026-12-15T04:00:00Z'),
    push('a/three', 'z', '2026-12-15T03:00:00Z')
  ], 2);
  assert.equal(rows.length, 2);
});

test('latestPushes ignores events that are not pushes', () => {
  const rows = pushesFromEvents([{ type: 'WatchEvent', repo: { name: 'a/b' }, payload: {} }]);
  assert.deepEqual(rows, []);
});

test('the rendered table shortens a long commit message', () => {
  const md = buildActivitySection({
    pushes: pushesFromEvents([push('a/b', 'x'.repeat(200), '2026-12-15T05:00:00Z')]),
    repos: [],
    now: new Date('2026-12-15T06:00:00Z')
  });
  const row = md.split('\n').find((line) => line.startsWith('| 15 Dec'));
  assert.ok(row.length < 140, row);
  assert.ok(row.includes('…'));
});

test('latestPushes handles a push with no commits', () => {
  const rows = pushesFromEvents([{ type: 'PushEvent', repo: { name: 'a/b' }, created_at: '2026-12-15T05:00:00Z', payload: {} }]);
  assert.equal(rows[0].message, 'pushed changes');
});

test('newestRepos skips forks', () => {
  const repos = newestRepos([
    { name: 'mine', html_url: 'u', created_at: '2026-12-01T00:00:00Z', fork: false },
    { name: 'theirs', html_url: 'v', created_at: '2026-12-15T00:00:00Z', fork: true }
  ]);
  assert.equal(repos.length, 1);
  assert.equal(repos[0].name, 'mine');
});

test('newestRepos sorts newest first', () => {
  const repos = newestRepos([
    { name: 'old', html_url: 'a', created_at: '2026-01-01T00:00:00Z' },
    { name: 'new', html_url: 'b', created_at: '2026-12-01T00:00:00Z' }
  ]);
  assert.equal(repos[0].name, 'new');
});

test('newestRepos falls back when there is no description', () => {
  const repos = newestRepos([{ name: 'x', html_url: 'a', created_at: '2026-12-01T00:00:00Z' }]);
  assert.equal(repos[0].description, 'No description yet');
});

test('the section names the repositories and commits', () => {
  const md = buildActivitySection({
    pushes: pushesFromEvents([push('sravan793/photon', 'render glass', '2026-12-15T05:00:00Z')]),
    repos: [{ name: 'photon', html_url: 'https://github.com/sravan793/photon', created_at: '2026-12-15T00:00:00Z', description: 'a path tracer' }],
    now: new Date('2026-12-15T06:00:00Z')
  });
  assert.ok(md.includes('sravan793/photon'));
  assert.ok(md.includes('render glass'));
  assert.ok(md.includes('a path tracer'));
  assert.ok(!md.includes('scheduled workflow'));
});

test('the section copes with no activity at all', () => {
  const md = buildActivitySection({ pushes: [], repos: [], now: new Date('2026-12-15T06:00:00Z') });
  assert.ok(md.includes('No public pushes yet'));
  assert.ok(md.includes('Nothing public yet'));
});

test('a pipe in a commit message does not break the table', () => {
  const md = buildActivitySection({
    pushes: pushesFromEvents([push('a/b', 'fix: a|b', '2026-12-15T05:00:00Z')]),
    repos: [],
    now: new Date('2026-12-15T06:00:00Z')
  });
  assert.ok(md.includes('a\\|b'));
});

test('replaceSection swaps only the marked block', () => {
  const readme = '# Me\n<!-- activity:start -->\nold\n<!-- activity:end -->\nfooter\n';
  const out = replaceSection(readme, 'new');
  assert.ok(out.includes('new'));
  assert.ok(!out.includes('old'));
  assert.ok(out.startsWith('# Me\n'));
  assert.ok(out.endsWith('footer\n'));
});

test('replaceSection gives up when the markers are missing', () => {
  assert.equal(replaceSection('# nothing here', 'x'), null);
});

test('pushesFromRepoCommits reads the real commit message', () => {
  const rows = pushesFromRepoCommits([
    { repo: 'sravan793/ping', commit: { message: 'add presence channel', author: { date: '2026-12-15T05:00:00Z' } } }
  ]);
  assert.equal(rows[0].message, 'add presence channel');
  assert.equal(rows[0].repo, 'sravan793/ping');
});

test('pushesFromRepoCommits skips entries without a message', () => {
  const rows = pushesFromRepoCommits([{ repo: 'a/b', commit: {} }]);
  assert.deepEqual(rows, []);
});

test('a commit message with a newline keeps only the first line', () => {
  const rows = pushesFromRepoCommits([
    { repo: 'a/b', commit: { message: 'subject line\n\nbody', author: { date: '2026-12-15T05:00:00Z' } } }
  ]);
  assert.equal(rows[0].message, 'subject line');
});
