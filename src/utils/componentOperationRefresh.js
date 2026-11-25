// Bridge an accepted Console operation to the mounted release UI. The
// ordinary polling loop resumes at its normal cadence once the event ends.
import globalUtil from './global';
import { captureTopologyOperation } from './topologyRefresh';
import {
  buildEventLogStreamUrl, getEventLogTerminalState
} from '../pages/Component/component/LogShow/eventLogStreamHelpers';

export function followComponentOperation(view, action, receipt, onFailure) {
  if (view.stopOperationRefresh) view.stopOperationRefresh();
  const identity = view.getPollingIdentity();
  const region = globalUtil.getCurrRegionName();
  const refreshTopology = captureTopologyOperation(view.fetchParameter());
  const current = () => view.mounted && !view.destroy && view.getPollingIdentity() === identity;

  function refresh(reset, active) {
    if (!current()) return;
    // A tab transition can detach the old child's ref after the new overview
    // mounts. Deliver refreshes as props to the currently rendered tab.
    view.setState({ runtimeRefresh: { identity, reset, rolling: active && action === 'putUpdateRolling' } });
    if (!view.pollingEnabled) return;
    if (reset) view.pollingGuard.invalidate();
    view.getStatus(true);
  }
  const accepted = Boolean(receipt && receipt.event_id);
  refresh(true, accepted);
  if (!accepted) return;

  const stream = new EventSource(buildEventLogStreamUrl(receipt.event_id, region));
  const started = Date.now();
  const timer = setInterval(() => {
    if (!current() || Date.now() - started > 180000) {
      stop();
      refresh(true, false);
    } else {
      refresh(false, true);
    }
  }, 1000);
  function stop() {
    stream.onmessage = null;
    stream.close();
    clearInterval(timer);
    if (view.stopOperationRefresh === stop) {
      view.stopOperationRefresh = null;
      if (view.mounted && !view.destroy && !current()) view.setState({ runtimeRefresh: null });
    }
  }
  view.stopOperationRefresh = stop;
  stream.onmessage = event => {
    if (!current()) { stop(); return; }
    let line;
    try { line = JSON.parse(event.data); } catch (_) { return; }
    const terminal = getEventLogTerminalState(line);
    if (!terminal) {
      refresh(false, true);
      return;
    }
    stop();
    refresh(true, false);
    refreshTopology({ status_code: 200, business_code: 200 });
    if (terminal === 'failure') onFailure(line.message);
  };
}
