const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('@babel/core');
const { getTeamRegions, normalizeList } = require('./teamRegionHelpers');

const selectTeamSource = fs.readFileSync(`${__dirname}/index.js`, 'utf8');
const classStart = selectTeamSource.indexOf('export default class SelectTeam');
const { code: selectTeamCode } = transformSync(
  `${selectTeamSource.slice(classStart).replace('export default class', 'class')}\nmodule.exports = SelectTeam;`,
  {
    babelrc: false,
    configFile: false,
    presets: [require('@umijs/deps/compiled/babel/preset-react').default]
  }
);

const teamHeaderSource = fs.readFileSync(
  require.resolve('../../layouts/components/TeamHeader'),
  'utf8'
);
const teamHeaderBody = teamHeaderSource
  .replace(/^import .+;\r?\n/gm, '')
  .replace('export default function TeamHeader', 'function TeamHeader');
const { code: teamHeaderCode } = transformSync(
  `${teamHeaderBody}\nmodule.exports = TeamHeader;`,
  {
    babelrc: false,
    configFile: false,
    presets: [require('@umijs/deps/compiled/babel/preset-react').default]
  }
);

function loadSelectTeam() {
  const sandbox = {
    module: { exports: {} },
    React,
    PureComponent: React.PureComponent,
    getTeamRegions,
    normalizeList,
    userUtil: {
      getTeamByTeamName: (user, name) =>
        (user && user.teams && user.teams.find(t => t.team_name === name)) || null
    },
    formatMessage: ({ defaultMessage, id }) => defaultMessage || id,
    FormattedMessage: () => null,
    CreateTeam: () => null,
    Dropdown: ({ overlay, children }) => React.createElement('div', null, children, overlay),
    Input: { Search: () => null },
    Icon: () => null,
    Link: props => React.createElement('a', props),
    style: new Proxy({}, { get: (_t, prop) => String(prop) })
  };
  vm.runInNewContext(selectTeamCode, sandbox);
  return sandbox.module.exports;
}

test('SelectTeam uses default workspace links when getTeamLink is omitted and custom links when provided', () => {
  const SelectTeam = loadSelectTeam();
  const teams = [
    {
      team_name: 'team-a',
      team_alias: 'Team A',
      region: [{ team_region_name: 'reg-1', team_region_alias: 'Region 1' }]
    },
    {
      team_name: 'team-b',
      team_alias: 'Team B',
      region: [{ team_region_name: 'reg-2', team_region_alias: 'Region 2' }]
    }
  ];

  const defaultInstance = new SelectTeam({
    currentUser: { teams },
    currentTeam: { team_name: 'team-a', team_alias: 'Team A' },
    currentRegion: { team_region_name: 'reg-1', team_region_alias: 'Region 1' },
    currentEnterprise: { enterprise_id: 'e' },
    dispatch() {}
  });
  const defaultItems = defaultInstance.getTeamRegionItems(teams);
  assert.equal(defaultItems[0].link, '/team/team-a/region/reg-1/index');
  assert.equal(defaultItems[1].link, '/team/team-b/region/reg-2/index');

  const received = [];
  const customInstance = new SelectTeam({
    currentUser: { teams },
    currentTeam: { team_name: 'team-a', team_alias: 'Team A' },
    currentRegion: { team_region_name: 'reg-1', team_region_alias: 'Region 1' },
    currentEnterprise: { enterprise_id: 'e' },
    getTeamLink: item => {
      received.push(item);
      return `/agent/${item.regionName}?teamName=${item.teamName}`;
    },
    dispatch() {}
  });
  const customItems = customInstance.getTeamRegionItems(teams);
  assert.equal(customItems[0].link, '/agent/reg-1?teamName=team-a');
  assert.equal(customItems[1].link, '/agent/reg-2?teamName=team-b');
  assert.deepEqual(JSON.parse(JSON.stringify(received[0])), {
    teamName: 'team-a',
    teamAlias: 'Team A',
    regionName: 'reg-1',
    regionAlias: 'Region 1'
  });
});

test('SelectTeam preserves changeTeam callback and TeamHeader forwards getTeamLink', () => {
  const SelectTeam = loadSelectTeam();
  let clickedItem = null;
  const instance = new SelectTeam({
    active: true,
    currentUser: { teams: [] },
    currentTeam: { team_name: 'team-a', team_alias: 'Team A' },
    currentRegion: { team_region_name: 'reg-1', team_region_alias: 'Region 1' },
    currentEnterprise: { enterprise_id: 'e' },
    getTeamLink: item => `/agent/${item.regionName}?teamName=${item.teamName}`,
    changeTeam: item => { clickedItem = item; },
    dispatch() {}
  });
  instance.state.userTeamList = [
    {
      team_name: 'team-b',
      team_alias: 'Team B',
      region: [{ team_region_name: 'reg-1', team_region_alias: 'Region 1' }]
    }
  ];
  instance.setState = () => {};
  const tree = instance.render();
  const dropdown = tree.props.children[0];
  const overlay = dropdown.props.overlay;
  const listDiv = overlay.props.children[1].props.children[0];
  const ul = listDiv.props.children;
  const links = ul.props.children.map(li => li.props.children);
  assert.equal(links[0].props.to, '/agent/reg-1?teamName=team-a');
  assert.equal(links[1].props.to, '/agent/reg-1?teamName=team-b');
  links[1].props.onClick();
  assert.equal(clickedItem.teamName, 'team-b');

  const headerSandbox = {
    module: { exports: {} },
    React,
    Fragment: React.Fragment,
    SelectTeam,
    headerStype: new Proxy({}, { get: (_t, prop) => String(prop) }),
    formatMessage: ({ defaultMessage, id }) => defaultMessage || id,
    Spin: () => null,
    Icon: () => null,
    Link: () => null
  };
  vm.runInNewContext(teamHeaderCode, headerSandbox);
  const TeamHeader = headerSandbox.module.exports;
  const getTeamLink = item => `/agent/${item.regionName}?teamName=${item.teamName}`;
  const headerEl = TeamHeader({
    teamName: 'team-a',
    currentEnterprise: { enterprise_id: 'e' },
    currentTeam: { team_name: 'team-a' },
    currentRegion: { team_region_name: 'reg-1' },
    getTeamLink
  });
  const selectTeamEl = headerEl.props.children.props.children[1];
  assert.equal(selectTeamEl.type, SelectTeam);
  assert.equal(selectTeamEl.props.getTeamLink, getTeamLink);
});
