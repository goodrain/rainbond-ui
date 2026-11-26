/* eslint-disable consistent-return */
/* eslint-disable no-underscore-dangle */
import cookie from './cookie';
import TimerQueue from './timerQueue';

function noop() {}

function extractScopeName(rawUrl, pattern, name, alias) {
  if (typeof rawUrl === 'string' && rawUrl) {
    try {
      const url = new URL(rawUrl, 'http://localhost');
      const match = url.pathname.match(pattern);
      if (match) {
        try {
          return decodeURIComponent(match[1]);
        } catch (e) {
          return match[1];
        }
      }
      const queryName = url.searchParams.get(name) || url.searchParams.get(alias);
      if (queryName) return queryName;
    } catch (e) {
      // Fall back to the current browser scope for an invalid legacy URL.
    }
  }
  return typeof document !== 'undefined' ? cookie.get(name) || '' : '';
}

function extractRegionName(rawUrl) {
  return extractScopeName(rawUrl, /\/console\/(?:teams\/[^/]+\/)?regions\/([^/?#]+)/, 'region_name', 'region');
}

function extractTeamName(rawUrl) {
  return extractScopeName(rawUrl, /\/console\/teams\/([^/?#]+)\//, 'team_name', 'tenant_name');
}

function buildEventStreamUrl(rawUrl, eventId) {
  if (
    typeof rawUrl === 'string' &&
    rawUrl.indexOf('/console/sse/v2/events/') !== -1
  ) {
    return rawUrl;
  }
  if (!eventId) {
    return '';
  }
  const regionName = extractRegionName(rawUrl);
  const teamName = extractTeamName(rawUrl);
  const params = new URLSearchParams();
  if (regionName) params.set('region_name', regionName);
  if (teamName) params.set('team_name', teamName);
  const base = `/console/sse/v2/events/${encodeURIComponent(eventId)}/stream`;
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

function LogSocket(op) {
  const option = op || {};
  this.url = option.url;
  this.eventId = option.eventId;
  this.onOpen = option.onOpen || noop;
  this.onMessage = option.onMessage || noop;
  this.onError = option.onError || noop;
  this.onClose = option.onClose || noop;
  this.onTimeout = option.onTimeout || noop;
  this.onSuccess = option.onSuccess || noop;
  this.onComplete = option.onComplete || noop;
  this.onFail = option.onFail || noop;
  this.interval = option.interval || 10;
  this.closed = false;
  this.destroyed = false;
  this.terminalHandled = false;
  try {
    this.init();
  } catch (e) {
    // ignore init error
  }
}

LogSocket.prototype = {
  constructor: LogSocket,
  init() {
    this.timerQueue = new TimerQueue({
      onExecute: data => {
        if (!this.destroyed && this.onMessage) {
          this.onMessage(data);
        }
      },
      autoStart: true,
      interval: this.interval
    });
    const streamUrl = buildEventStreamUrl(this.url, this.eventId);
    if (!streamUrl) {
      return;
    }
    this.eventSource = new EventSource(streamUrl, { withCredentials: true });
    this.webSocket = this.eventSource;
    this.eventSource.onopen = this._onOpen.bind(this);
    this.eventSource.onmessage = this._onMessage.bind(this);
    this.eventSource.onerror = this._onError.bind(this);
  },
  getSocket() {
    return this.eventSource || this.webSocket;
  },
  close() {
    if (this.closed) {
      return;
    }
    this.closed = true;
    if (this.eventSource) {
      this.eventSource.onopen = null;
      this.eventSource.onmessage = null;
      this.eventSource.onerror = null;
      this.eventSource.close();
      this.eventSource = null;
    }
    this.webSocket = null;
    if (!this.destroyed) {
      this._onClose();
    }
  },
  _onOpen() {
    try {
      if (!this.destroyed && this.onOpen) {
        this.onOpen();
      }
    } catch (err) {
      return false;
    }
  },
  _onMessage(evt) {
    if (this.destroyed || this.closed || !evt || !evt.data || evt.data === 'ok') {
      return;
    }
    let data;
    try {
      data = JSON.parse(evt.data);
    } catch (e) {
      return;
    }

    // 判断是否最后一步
    if (data.step === 'callback' || data.step === 'last') {
      if (!this.terminalHandled) {
        this.terminalHandled = true;
        this.close();
        const status =
          data.status || (data.step === 'last' ? 'success' : 'failure');
        if (status === 'success') {
          this.onSuccess && this.onSuccess(data);
        } else if (status === 'timeout') {
          this.onTimeout && this.onTimeout(data);
        } else if (status === 'failure') {
          data.message = `<span style="color:#a94442">${data.message}</span>`;
          this.onFail && this.onFail(data);
        }
        this.onComplete && this.onComplete(data);
      }
    }
    if (!this.destroyed && this.timerQueue) {
      this.timerQueue.add(data);
    }
  },
  _onClose() {
    this.onClose && this.onClose();
  },
  _onError(err) {
    if (this.closed || this.destroyed || this.terminalHandled) {
      return;
    }
    this.onError && this.onError(err);
  },

  destroy() {
    this.onMessage = null;
    this.onError = null;
    this.onClose = null;
    this.onTimeout = null;
    this.onSuccess = null;
    this.onComplete = null;
    this.onFail = null;
    this.destroyed = true;
    if (this.timerQueue) {
      this.timerQueue.stop();
    }
    this.close();
  }
};

export { buildEventStreamUrl };
export default LogSocket;
