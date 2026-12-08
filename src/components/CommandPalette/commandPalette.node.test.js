const assert = require('assert/strict');
const test = require('node:test');
const {
  buildCommandItems,
  filterCommandItems,
  groupCommandItems
} = require('./helpers');

test('builds workspace, apps, teams, and admin platform items for enterprise admin', () => {
  const items = buildCommandItems({
    currentUser: {
      enterprise_id: 'eid-1',
      is_enterprise_admin: true,
      nick_name: 'Alice',
      teams: [
        {
          team_name: 'dev-team',
          team_alias: '研发团队',
          region: [{ team_region_name: 'cn-north', team_region_alias: '华北集群' }]
        }
      ]
    },
    enterprise: { enterprise_id: 'eid-1' },
    groups: [
      { group_id: 101, group_name: 'order-service' },
      { group_id: 102, group_name: 'billing-api' }
    ],
    currentTeamName: 'dev-team',
    currentRegionName: 'cn-north',
    showAgent: true
  });

  const ids = items.map(item => item.id);
  assert.ok(ids.includes('view-workspace'));
  assert.ok(ids.includes('view-explore'));
  assert.ok(ids.includes('view-platform'));
  assert.ok(ids.includes('action-agent'));
  assert.ok(ids.includes('app-101'));
  assert.ok(ids.includes('team-dev-team-cn-north'));
  assert.ok(ids.includes('ent-clusters'));
});

test('omits platform admin items for non-admin users', () => {
  const items = buildCommandItems({
    currentUser: {
      enterprise_id: 'eid-1',
      is_enterprise_admin: false,
      teams: []
    },
    enterprise: { enterprise_id: 'eid-1' },
    groups: [],
    currentTeamName: '',
    currentRegionName: '',
    showAgent: false
  });

  const ids = items.map(item => item.id);
  assert.ok(!ids.includes('view-platform'));
  assert.ok(!ids.includes('ent-clusters'));
  assert.ok(!ids.includes('action-agent'));
});

test('filters items across title, subtitle, and keywords and groups results', () => {
  const items = buildCommandItems({
    currentUser: {
      enterprise_id: 'eid-1',
      is_enterprise_admin: true,
      teams: [
        {
          team_name: 'alpha',
          team_alias: 'Alpha Core',
          region: [{ team_region_name: 'shanghai', team_region_alias: '上海集群' }]
        }
      ]
    },
    enterprise: { enterprise_id: 'eid-1' },
    groups: [{ group_id: 9, group_name: 'checkout-app' }],
    currentTeamName: 'alpha',
    currentRegionName: 'shanghai',
    showAgent: true
  });

  const appMatches = filterCommandItems(items, 'checkout');
  assert.equal(appMatches.length, 1);
  assert.equal(appMatches[0].id, 'app-9');

  const multiTokenMatches = filterCommandItems(items, 'alpha 上海');
  assert.equal(multiTokenMatches.length, 1);
  assert.equal(multiTokenMatches[0].id, 'team-alpha-shanghai');

  const grouped = groupCommandItems(items);
  assert.deepEqual(
    grouped.map(group => group.key),
    ['quick', 'apps', 'teams', 'pages']
  );
});

const { nextIndex, isPaletteShortcut } = require('./helpers');

test('searches pinyin initials combined with cluster aliases', () => {
  const items = [{ title: '生产团队', subtitle: '华东集群' }, { title: '开发团队' }];
  assert.deepEqual(filterCommandItems(items, 'SCTD 华东'), items.slice(0, 1));
  assert.deepEqual(filterCommandItems(items, '不存在'), []);
});

test('arrow navigation wraps at either end and tolerates shrinking results', () => {
  assert.equal(nextIndex(0, 'ArrowUp', 3), 2);
  assert.equal(nextIndex(2, 'ArrowDown', 3), 0);
  assert.equal(nextIndex(5, 'ArrowUp', 2), 0);
  assert.equal(nextIndex(0, 'ArrowDown', 0), 0);
});

test('recognizes platform shortcuts while respecting editor and IME ownership', () => {
  const { JSDOM } = require('jsdom');
  const { document } = new JSDOM('<input/><div class="CodeMirror"><textarea></textarea></div><div class="xterm"><textarea></textarea></div>').window;
  const event = { key: 'k', ctrlKey: true, target: document.querySelector('input') };
  assert.ok(isPaletteShortcut(event));
  assert.ok(isPaletteShortcut({ ...event, ctrlKey: false, metaKey: true }));
  for (const target of document.querySelectorAll('textarea')) assert.equal(isPaletteShortcut({ ...event, target }), false);
  for (const flag of ['repeat', 'altKey', 'shiftKey', 'defaultPrevented', 'isComposing']) {
    assert.equal(isPaletteShortcut({ ...event, [flag]: true }), false);
  }
});

test('only offers creation inside a team with create permission', () => {
  const options = { currentTeamName: 'dev', currentRegionName: 'west' };
  const find = opts => buildCommandItems(opts).find(i => i.id === 'create-app');
  assert.equal(find(options), undefined);
  assert.equal(find({ canCreate: true }), undefined);
  assert.equal(find({ ...options, canCreate: true }).path, '/team/dev/region/west/create/wizard');
});
