export const STABLE_INTERVAL_MS = 15000;
export const TRANSITIONAL_INTERVAL_MS = 5000;
export const ERROR_INITIAL_INTERVAL_MS = 5000;
export const ERROR_MAX_INTERVAL_MS = 60000;
export const BOOST_DURATION_MS = 20000;

export const TRANSITIONAL_STATUSES = new Set([
  'starting',
  'startting',
  'stopping',
  'creating',
  'building',
  'upgrade',
  'upgrading',
  'restarting',
  'waiting',
  'waitting',
  'running_abnormal',
  'some_abnormal'
]);

export function hasTransitionalStatus(data: any): boolean {
  const nodes = data && data.json_data;
  if (!nodes || typeof nodes !== 'object') {
    return false;
  }
  return Object.keys(nodes).some(key => {
    const item = nodes[key];
    const status = String((item && item.cur_status) || '').toLowerCase();
    return TRANSITIONAL_STATUSES.has(status);
  });
}

export function getNextDelay(
  data: any,
  now: number,
  boostUntil: number,
  options: { stableMs?: number; transitionalMs?: number } = {}
): number {
  const stableMs = options.stableMs || STABLE_INTERVAL_MS;
  const transitionalMs = options.transitionalMs || TRANSITIONAL_INTERVAL_MS;
  if (now < boostUntil || hasTransitionalStatus(data)) {
    return transitionalMs;
  }
  return stableMs;
}

export interface TopologyPollingOptions {
  getScope?: () => string;
  isVisible?: () => boolean;
  request: (scope: string, onSuccess: (data: any) => void, onError: (error: any) => void) => void;
  onSuccess?: (data: any, scope: string) => void;
  onError?: (error: any, scope: string) => void;
  setTimeout?: (fn: () => void, delay: number) => number;
  clearTimeout?: (id: number) => void;
  now?: () => number;
  stableMs?: number;
  transitionalMs?: number;
  errorInitialMs?: number;
  errorMaxMs?: number;
  boostMs?: number;
}

export function createTopologyPolling(options: TopologyPollingOptions) {
  const getScope = options.getScope || (() => '');
  const isVisible = options.isVisible || (() => true);
  const scheduleTimer = options.setTimeout || ((fn, delay) => window.setTimeout(fn, delay));
  const cancelTimer = options.clearTimeout || (id => window.clearTimeout(id));
  const now = options.now || (() => Date.now());
  const stableMs = options.stableMs || STABLE_INTERVAL_MS;
  const transitionalMs = options.transitionalMs || TRANSITIONAL_INTERVAL_MS;
  const errorInitialMs = options.errorInitialMs || ERROR_INITIAL_INTERVAL_MS;
  const errorMaxMs = options.errorMaxMs || ERROR_MAX_INTERVAL_MS;
  const boostMs = options.boostMs || BOOST_DURATION_MS;

  let active = false;
  let inFlight = false;
  let pendingRefresh = false;
  let timerId: number | null = null;
  let errorDelay = errorInitialMs;
  let boostUntil = 0;
  let generation = 0;

  function clearScheduled() {
    if (timerId !== null) {
      cancelTimer(timerId);
      timerId = null;
    }
  }

  function schedule(delay: number) {
    clearScheduled();
    if (!active || !isVisible()) {
      return;
    }
    timerId = scheduleTimer(() => {
      timerId = null;
      poll();
    }, delay);
  }

  function poll() {
    if (!active || !isVisible()) {
      return;
    }
    if (inFlight) {
      return;
    }
    const scope = getScope();
    if (!scope) {
      schedule(stableMs);
      return;
    }
    inFlight = true;
    const requestGeneration = ++generation;
    const finish = (handler: (() => void) | undefined) => {
      inFlight = false;
      if (!active || requestGeneration !== generation || getScope() !== scope) {
        if (pendingRefresh && active && isVisible()) {
          pendingRefresh = false;
          poll();
        }
        return;
      }
      if (handler) handler();
      if (pendingRefresh) {
        pendingRefresh = false;
        poll();
      }
    };

    try {
      options.request(
        scope,
        data => finish(() => {
          errorDelay = errorInitialMs;
          if (options.onSuccess) {
            options.onSuccess(data, scope);
          }
          schedule(getNextDelay(data, now(), boostUntil, { stableMs, transitionalMs }));
        }),
        error => finish(() => {
          if (options.onError) {
            options.onError(error, scope);
          }
          const delay = errorDelay;
          errorDelay = Math.min(errorDelay * 2, errorMaxMs);
          schedule(delay);
        })
      );
    } catch (error) {
      finish(() => {
        if (options.onError) {
          options.onError(error, scope);
        }
        const delay = errorDelay;
        errorDelay = Math.min(errorDelay * 2, errorMaxMs);
        schedule(delay);
      });
    }
  }

  return {
    start() {
      if (active) {
        return;
      }
      active = true;
      errorDelay = errorInitialMs;
      poll();
    },
    stop() {
      active = false;
      pendingRefresh = false;
      generation += 1;
      clearScheduled();
    },
    refresh() {
      if (!active) {
        return;
      }
      boostUntil = now() + boostMs;
      errorDelay = errorInitialMs;
      if (!isVisible()) {
        return;
      }
      if (inFlight) {
        pendingRefresh = true;
        return;
      }
      clearScheduled();
      poll();
    },
    onVisibilityChange() {
      if (!active) {
        return;
      }
      if (!isVisible()) {
        clearScheduled();
        return;
      }
      if (!inFlight && timerId === null) {
        poll();
      }
    }
  };
}
