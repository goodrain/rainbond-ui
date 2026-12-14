import React from 'react';
import { Provider } from 'react-redux';
import { requestTopology } from '../../services/topology';
import { TopologyRuntimeContext, TopologyStoreContext } from './engine/context';
import { createTopologySelectors } from './engine/store/selectors';
import { createTopologyStore } from './engine/store/configureStore';
import {
  clearSelectionSilent,
  setViewportDimensions,
  syncSelectedServiceAlias
} from './engine/store/actions';
import TopologyApp from './engine/components/TopologyApp';
import './engine/styles/topology.less';
import type {
  CancelableRequest,
  LegacyRequestOptions,
  TopologyHostHandle,
  TopologyHostProps,
  TopologyMode,
  TopologyRuntime
} from './types';

const TopologyProvider = Provider as unknown as React.ComponentType<{
  store: any;
  context: any;
  children?: React.ReactNode;
}>;

let nextInstanceSeq = 0;

function createTopologyRuntime(
  mode: TopologyMode,
  bridge: TopologyHostProps['bridge'],
  getContainer: () => HTMLDivElement | null
): TopologyRuntime & { selectors: ReturnType<typeof createTopologySelectors> } {
  let disposed = false;
  let svgElement: SVGSVGElement | null = null;
  const timeouts = new Set<number>();
  const intervals = new Set<number>();
  const requests = new Set<CancelableRequest>();
  nextInstanceSeq += 1;

  const runtime: TopologyRuntime & { selectors: any } = {
    instanceId: `rbd-topo-${nextInstanceSeq}`,
    mode,
    bridge,
    getContainer,
    getSvg: () => svgElement,
    setSvg: svg => {
      svgElement = svg;
    },
    getPointFromClient(clientX: number, clientY: number) {
      const el = getContainer();
      if (!el) return { x: clientX, y: clientY };
      const rect = el.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    },
    getViewportSize() {
      const el = getContainer();
      if (!el) {
        return {
          width: typeof window !== 'undefined' ? window.innerWidth : 0,
          height: typeof window !== 'undefined' ? window.innerHeight : 0
        };
      }
      return { width: el.clientWidth, height: el.clientHeight };
    },
    request(options: LegacyRequestOptions) {
      const transport = bridge.request || requestTopology;
      const op = transport(options);
      requests.add(op);
      Promise.resolve(op).then(
        () => requests.delete(op),
        () => requests.delete(op)
      );
      return op;
    },
    setTimeout(callback: (...args: any[]) => void, delay?: number, ...args: any[]) {
      if (disposed) return 0;
      const id = window.setTimeout(() => {
        timeouts.delete(id);
        if (!disposed) callback(...args);
      }, delay);
      timeouts.add(id);
      return id;
    },
    clearTimeout(id: number) {
      window.clearTimeout(id);
      timeouts.delete(id);
    },
    setInterval(callback: (...args: any[]) => void, delay?: number, ...args: any[]) {
      if (disposed) return 0;
      const id = window.setInterval(() => {
        if (!disposed) callback(...args);
      }, delay);
      intervals.add(id);
      return id;
    },
    clearInterval(id: number) {
      window.clearInterval(id);
      intervals.delete(id);
    },
    isDisposed: () => disposed,
    layoutCaches: {},
    previousNodesById: null,
    accessAppInfo: [],
    pollingController: null,
    selectors: null,
    destroy() {
      if (disposed) return;
      disposed = true;
      if (runtime.pollingController) {
        runtime.pollingController.stop();
        runtime.pollingController = null;
      }
      timeouts.forEach(id => window.clearTimeout(id));
      intervals.forEach(id => window.clearInterval(id));
      requests.forEach(op => {
        if (op && typeof op.abort === 'function') op.abort();
      });
      timeouts.clear();
      intervals.clear();
      requests.clear();
      runtime.previousNodesById = null;
      runtime.accessAppInfo = [];
    }
  };

  runtime.selectors = createTopologySelectors(runtime);
  return runtime;
}

interface State {
  runtime: TopologyRuntime & { selectors: any };
  store: any;
}

export default class TopologyHost
  extends React.PureComponent<TopologyHostProps, State>
  implements TopologyHostHandle {
  private container: HTMLDivElement | null = null;
  private observer?: ResizeObserver;

  constructor(props: TopologyHostProps) {
    super(props);
    this.state = this.createInstance(props);
  }

  private createInstance(props: TopologyHostProps): State {
    const mode: TopologyMode = props.mode === 'access' ? 'access' : 'application';
    const runtime = createTopologyRuntime(mode, props.bridge, () => this.container);
    const store = createTopologyStore(runtime);
    return { runtime, store };
  }

  componentDidMount() {
    this.attachResizeObserver();
    this.syncDimensions();
  }

  componentDidUpdate(prevProps: TopologyHostProps, prevState: State) {
    if (prevProps.bridge !== this.props.bridge || prevProps.mode !== this.props.mode) {
      prevState.runtime.destroy();
      const next = this.createInstance(this.props);
      this.setState(next, () => {
        this.syncDimensions();
      });
      return;
    }

    if (prevProps.selectedServiceAlias !== this.props.selectedServiceAlias) {
      if (!this.props.selectedServiceAlias) {
        this.clearSelection();
      } else {
        this.selectServiceAlias(this.props.selectedServiceAlias);
      }
    }
  }

  componentWillUnmount() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = undefined;
    }
    this.state.runtime.destroy();
  }

  private attachResizeObserver() {
    if (!this.container || typeof ResizeObserver === 'undefined') return;
    this.observer = new ResizeObserver(() => this.syncDimensions());
    this.observer.observe(this.container);
  }

  private syncDimensions() {
    if (!this.container || !this.state.store) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width > 0 && height > 0) {
      this.state.store.dispatch(setViewportDimensions(width, height));
    }
  }

  refresh = () => {
    if (this.state.runtime && this.state.runtime.pollingController) {
      this.state.runtime.pollingController.refresh();
    }
  };

  clearSelection = () => {
    if (this.state.store) {
      this.state.store.dispatch(clearSelectionSilent());
    }
  };

  selectServiceAlias = (alias?: string) => {
    if (this.state.store) {
      this.state.store.dispatch(syncSelectedServiceAlias(alias || ''));
    }
  };

  render() {
    const { runtime, store } = this.state;
    return (
      <div
        ref={el => { this.container = el; }}
        className={`rbd-topology-root rbd-topology-root--${runtime.mode}`}
        tabIndex={0}
      >
        <TopologyRuntimeContext.Provider value={runtime}>
          <TopologyProvider store={store} context={TopologyStoreContext}>
            <TopologyApp key={runtime.instanceId} />
          </TopologyProvider>
        </TopologyRuntimeContext.Provider>
      </div>
    );
  }
}
