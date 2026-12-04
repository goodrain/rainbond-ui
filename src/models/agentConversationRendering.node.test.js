const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(`${__dirname}/agent.js`, 'utf8');

function reducerContext() {
  const context = { Date, Math, adaptAgentEvent: require('../services/agentEventAdapter').adaptAgentEvent,
    extractWorkflowState: () => ({}) };
  vm.createContext(context);
  for (const [start, end] of [
    ['function createMessage(', 'function formatReplayArguments('],
    ['function normalizePendingApproval(', 'function buildHydratedState('],
    ['function findApprovalMessageIndex(', 'function applyAgentStreamEvent('],
  ]) vm.runInContext(source.slice(source.indexOf(start), source.indexOf(end)), context);
  return context;
}

test('replayed approvals do not duplicate cards or revive a resolved deletion', () => {
  const context = reducerContext();
  const requests = [1, 2, 3].map(id => ({ type: 'approval.requested', runId: 'r', data: {
    approval_id: `delete-${id}`, description: '修改组件环境变量', auto_approval_eligible: false,
    input: { operation: 'delete', env_id: id },
  } }));
  let result = context.applyAgentEvents({ messages: [], events: requests.concat(requests) });
  assert.equal(result.messages.length, 3);
  result = context.applyAgentEvents({ messages: result.messages, events: [
    { type: 'approval.resolved', runId: 'r', data: { approval_id: 'delete-1', status: 'approved' } }, requests[0],
  ] });
  assert.equal(result.messages.length, 3);
  assert.equal(result.messages[0].approval.status, 'approved');
});

test('automatic approvals never appear as pending cards', () => {
  const context = reducerContext();
  const result = context.applyAgentEvents({ messages: [], events: [{ type: 'approval.requested', runId: 'r', data: {
    approval_id: 'auto', description: '启动组件', auto_approved: true, auto_approval_eligible: true,
    decision_source: 'policy', policy_id: 'session-policy',
  } }] });
  assert.equal(result.pendingApproval, null);
  assert.equal(result.messages[0].approval.status, 'approved');
  assert.equal(result.messages[0].approval.autoApproved, true);
});

test('old choices leave both assistant replies untouched when replayed', () => {
  const context = reducerContext();
  const messages = [
    { id: 'old', role: 'assistant', kind: 'normal', streamRunId: 'old', content: 'old answer' },
    { id: 'new', role: 'assistant', kind: 'normal', streamRunId: 'new', content: 'new answer' },
  ];
  const result = context.applyAgentEvents({ messages, events: [
    { type: 'chat.suggested_actions', runId: 'old', data: { actions: [{ label: '读取日志' }] } }
  ] });
  assert.equal(result.messages, messages);
});

test('a final answer only updates its matching run and model message', () => {
  const context = {
    Date, Math,
    adaptAgentEvent: require('../services/agentEventAdapter').adaptAgentEvent,
    extractWorkflowState: () => ({}),
  };
  vm.createContext(context);
  for (const [start, end] of [
    ['function createMessage(', 'function formatReplayArguments('],
    ['function normalizePendingApproval(', 'function buildHydratedState('],
    ['function findApprovalMessageIndex(', 'function applyAgentStreamEvent('],
  ]) vm.runInContext(source.slice(source.indexOf(start), source.indexOf(end)), context);
  const older = { id: 'old', role: 'assistant', kind: 'normal', content: 'previous conclusion',
    streamMessageId: 'shared', streamRunId: 'r1', isFinalAnswer: true };
  const newer = { id: 'new', role: 'assistant', kind: 'normal', content: 'partial',
    streamMessageId: 'shared', streamRunId: 'r2', streaming: true };
  context.applyStreamingAssistantEvent = require('./agentStreamMessages').applyStreamingAssistantEvent;
  const result = context.applyAgentEvents({ messages: [older, newer], events: [{ type: 'chat.message', runId: 'r2',
    data: { message_id: 'shared', role: 'assistant', content: 'current conclusion' } }] });
  assert.equal(result.messages[0].content, 'previous conclusion');
  assert.equal(result.messages[1].content, 'current conclusion');
  assert.equal(result.messages[1].isFinalAnswer, true);
});
