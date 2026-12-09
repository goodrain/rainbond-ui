const assert = require('assert');
const fs = require('fs');
const path = require('path');

const jsSource = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
const lessSource = fs.readFileSync(path.join(__dirname, 'index.less'), 'utf8');

// Exercise the same pure helpers used by the render methods.
const parser = require('@babel/parser');
const program = parser.parse(jsSource, {
  sourceType: 'module',
  plugins: ['jsx', 'decorators-legacy', 'classProperties', 'optionalChaining', 'nullishCoalescingOperator'],
}).program;
function helper(name) {
  const fn = program.body.find(node => node.type === 'FunctionDeclaration' && node.id.name === name);
  return new Function(`return (${jsSource.slice(fn.start, fn.end)})`)();
}
const access = { accesses: [{ access_info: [
  { access_urls: ['shop.example/a', 'https://admin.example'] },
  { access_urls: ['shop.example/a', 'shop.example/b'] },
] }, null] };
const links = helper('extractAccessLinks');
assert.deepStrictEqual(links(access, true).map(link => link.fullUrl),
  ['http://shop.example/a', 'https://admin.example/', 'http://shop.example/b']);
assert.strictEqual(links(access, true)[0].displayHost, 'shop.example');
assert.strictEqual(links(access).length, 1, 'existing context menu keeps one entry per service');
assert.deepStrictEqual(links({}, true), []);
const metrics = helper('formatMetrics')({ used_cpu: 1250, used_mem: 2048 });
assert.strictEqual(metrics.cpuText, '1.3 Core');
assert.strictEqual(metrics.memoryText, '2.0 GB');

assert.ok(jsSource.includes('String(currentTeam.team_id) !== String(teamOverview.team_id)'));
assert.ok(jsSource.includes('overviewPermissions.isAccess && this.renderOverview()'));
assert.ok(jsSource.includes('this.renderAccessRow(item, true)') && jsSource.includes('this.renderAccessRow(item)'));
assert.ok(jsSource.includes('getAvatarTone(item.group_name)'));
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(lessSource), 'use theme variables instead of hex colors');
assert.ok(!/font-size:\s*\d+px/.test(lessSource), 'derive font sizes from theme variables');
assert.ok(/\.cardCover\s*\{\s*height: 64px;/.test(lessSource));
assert.ok(lessSource.includes("border-color: fade(@rbd-error-status, 40%)"));
assert.ok(lessSource.includes('filter: grayscale(1)'));
assert.ok(!/\.appCard\s*\{[\s\S]*?&:hover\s*\{[^}]*translateY/.test(lessSource), 'card hover should keep the card in place');
for (const locale of ['zh-CN', 'en-US']) {
  const messages = fs.readFileSync(path.join(__dirname, '../../../locales', locale, 'team.js'), 'utf8');
  for (const [, key] of jsSource.matchAll(/'(teamOverview\.[\w.]+)'/g)) {
    assert.ok(messages.includes(`'${key}'`), `${locale} should define ${key}`);
  }
}

// ---------- 业务逻辑 ----------
assert.ok(
  /handlePromptModalOpen\s*=\s*\(\)\s*=>[\s\S]*?type:\s*'global\/buildShape'[\s\S]*?group_id:\s*operateApp\.group_id[\s\S]*?action:\s*operateCode[\s\S]*?this\.loadHotApp\(\);/.test(jsSource),
  'start and stop should reuse the buildShape operation and refresh the team app list'
);

assert.ok(
  /handleDeleteAppClick\s*=\s*\(item,\s*e\)\s*=>[\s\S]*?type:\s*'application\/fetchGroupAllResource'[\s\S]*?group_id:\s*item\.group_id[\s\S]*?toDelete:\s*true[\s\S]*?toDeleteResource:\s*false/.test(jsSource),
  'delete should fetch app resources before opening the two-step delete modal'
);

assert.ok(
  /<Modal[\s\S]*?confirmLoading=\{buildShapeLoading\}[\s\S]*?onOk=\{this\.handlePromptModalOpen\}[\s\S]*?friendly_reminder\.pages\.desc/.test(jsSource),
  'start and stop should keep the friendly reminder confirmation modal'
);

assert.ok(
  /<AppDeteleResource[\s\S]*?onDelete=\{this\.handleDelete\}[\s\S]*?goBack=\{this\.cancelDeleteResource\}[\s\S]*?infoList=\{deleteResourceList\}[\s\S]*?group_id=\{operateApp\.group_id\}[\s\S]*?isflag=\{toDeleteResource\}[\s\S]*?onSuccess=\{this\.handleDeleteSuccess\}[\s\S]*?skipRedirect/.test(jsSource),
  'delete should render the shared two-step delete resource modal without redirecting away from the team home'
);

console.log('team basic app list layout tests passed');
