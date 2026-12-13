const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const parser = require('@babel/parser');

function harness() {
  const source = fs.readFileSync(`${__dirname}/VMPreparations.js`, 'utf8');
  const ast = parser.parse(source, { sourceType: 'module', plugins: ['jsx', 'decorators-legacy', 'classProperties'] });
  const declaration = ast.program.body.find(node => node.type === 'ExportDefaultDeclaration').declaration;
  const methods = declaration.body.body.filter(node => ['active', 'refresh', 'operate', 'logs', 'componentWillUnmount'].includes(node.key && node.key.name));
  const requests = [], timers = [], ready = [], errors = [];
  const Target = vm.runInNewContext(`class Target { ${methods.map(node => source.slice(node.start, node.end)).join('\n')} }; Target`, {
    running: task => ['queued', 'running'].includes(task.status),
    setTimeout: callback => { timers.push(callback);return timers.length; },
    clearTimeout: () => {},
    notification: { error: payload => errors.push(payload) },
    t: key => key
  });
  const target = new Target();
  target.alive = true;target.generation = 0;target.completed = new Set();
  target.state = { tasks: [], busy: '', failed: false };
  target.props = { scope: { teamName: 'team', regionName: 'region', appID: '1' }, dispatch: request => requests.push(request), onReady: () => ready.push(true) };
  target.setState = (values, callback) => { Object.assign(target.state, values);if (callback) callback(); };
  return { target, requests, timers, ready, errors };
}

test('accepted capture remains preparing until a completed version is observed', () => {
  const { target, requests, timers, ready } = harness();
  target.refresh();
  requests[0].callback({ items: [{ id: 'capture', status: 'running', version: '1.0.0', components: [] }] });
  assert.equal(target.state.tasks.length, 1);assert.equal(ready.length, 0);assert.equal(timers.length, 1);
  timers[0]();
  requests[1].callback({ items: [{ id: 'capture', status: 'succeeded', version_id: 'version' }] });
  assert.equal(target.state.tasks.length, 0);assert.equal(ready.length, 1);
  target.refresh();requests[2].callback({ items: [{ id: 'capture', status: 'succeeded', version_id: 'version' }] });
  assert.equal(ready.length, 1);
});

test('late responses after leaving the application cannot show a captured version', () => {
  const { target, requests, ready } = harness();
  target.refresh();target.componentWillUnmount();
  requests[0].callback({ items: [{ id: 'capture', status: 'succeeded' }] });
  assert.equal(ready.length, 0);assert.equal(target.state.tasks.length, 0);
});

test('an older poll cannot replace the state returned after retrying', () => {
  const { target, requests } = harness();
  target.refresh();target.refresh();
  requests[1].callback({ items: [{ id: 'capture', status: 'running' }] });
  requests[0].callback({ items: [{ id: 'capture', status: 'failed' }] });
  assert.equal(target.state.tasks[0].status, 'running');
});

test('failed action requests notify without setting list-load error so retry and cancel remain enabled', () => {
  const { target, requests, errors } = harness();
  target.state.tasks = [{ id: 'capture', status: 'failed' }];
  target.operate('retry', { id: 'capture' });target.operate('retry', { id: 'capture' });
  assert.equal(requests.length, 1);assert.equal(target.state.busy, 'capture');
  requests[0].onError();
  assert.equal(target.state.busy, '');
  assert.equal(target.state.failed, false);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].message, 'vmActionFailed');
});

test('closing a log viewer prevents a late response from reopening it and retains task/component for refresh', () => {
  const { target, requests } = harness();
  const task = { id: 'capture' };
  const component = { service_id: 'vm', name: 'VM' };
  target.logs(task, component);
  assert.equal(target.state.log.task, task);
  assert.equal(target.state.log.component, component);
  target.logTicket += 1;target.state.log = null;
  requests[0].callback({ lines: ['done'] });
  assert.equal(target.state.log, null);
  const source = fs.readFileSync(`${__dirname}/VMPreparations.js`, 'utf8');
  assert.match(source, /onClick=\{\(\) => this\.logs\(log\.task, log\.component\)\}/);
});
