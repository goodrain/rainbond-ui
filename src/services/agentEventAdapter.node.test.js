const assert = require('assert');
const { adaptAgentEvent } = require('./agentEventAdapter');

const messageStarted = adaptAgentEvent({
  type: 'chat.message.started',
  sequence: 7,
  data: {
    message_id: 'msg_1',
    role: 'assistant',
  }
});
assert.deepStrictEqual(
  messageStarted,
  {
    type: 'message_started',
    sequence: 7,
    role: 'assistant',
    messageId: 'msg_1',
  },
  'adapter should normalize assistant stream start events'
);

const trace = adaptAgentEvent({
  type: 'chat.trace',
  sequence: 4,
  data: {
    trace_id: 'trace_1',
    tool_call_id: 'call_1',
    tool_name: 'rainbond_get_current_user',
    input: {},
  }
});
assert.strictEqual(trace.type, 'trace', 'adapter should normalize trace events');
assert.strictEqual(trace.traceId, 'trace_1', 'adapter should expose trace_id');
assert.strictEqual(trace.toolCallId, 'call_1', 'adapter should expose tool_call_id');

const approval = adaptAgentEvent({
  type: 'approval.requested',
  sequence: 9,
  sessionId: 'cs_1',
  runId: 'run_1',
  data: {
    approval_id: 'ap_1',
    description: '需要审批',
    risk: 'high',
    scope: 'component',
    scope_label: '组件级',
    level_label: '高风险',
  }
});
assert.strictEqual(approval.type, 'approval_requested', 'adapter should normalize approval request events');
assert.strictEqual(approval.approvalId, 'ap_1', 'adapter should expose approval id');

const autoResolved = adaptAgentEvent({
  type: 'approval.resolved',
  sequence: 10,
  data: {
    approval_id: 'ap_1',
    status: 'approved',
    auto_approved: true,
    decision_source: 'policy',
    policy_id: 'policy_1',
    resolved_by: 'u_1'
  }
});
assert.strictEqual(autoResolved.autoApproved, true, 'adapter should preserve automatic approval state');
assert.strictEqual(autoResolved.decisionSource, 'policy', 'adapter should preserve decision source');
assert.strictEqual(autoResolved.policyId, 'policy_1', 'adapter should preserve policy id');

const completed = adaptAgentEvent({
  type: 'workflow.completed',
  sequence: 11,
  data: {
    structured_result: {
      summary: 'done',
    }
  }
});
assert.strictEqual(completed.type, 'workflow_completed', 'adapter should normalize workflow completion');
assert.deepStrictEqual(completed.structuredResult, { summary: 'done' }, 'adapter should keep structured result payload');

const oldChoice = adaptAgentEvent({ type: 'chat.suggested_actions', sequence: 12, data: { actions: [{ label: '读取日志' }] } });
assert.strictEqual(oldChoice.type, 'chat.suggested_actions', 'retired events use the generic fallback');
assert.strictEqual(oldChoice.actions, undefined, 'retired events have no normalized card data');

console.log('agent event adapter tests passed');
