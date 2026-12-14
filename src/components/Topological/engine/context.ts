import React from 'react';
import { connect } from 'react-redux';
import type { TopologyRuntime } from '../types';

/**
 * Dedicated react-redux 7 context so each TopologyHost instance owns an isolated
 * Redux store without colliding with DVA's root store.
 */
export const TopologyStoreContext = React.createContext<any>(null);

/**
 * React context providing the per-instance TopologyRuntime (bridge, container/svg refs,
 * coordinate mapping, mode, timers, and unique SVG defs prefix).
 */
export const TopologyRuntimeContext = React.createContext<TopologyRuntime | null>(null);

export function connectTopology(
  mapStateToProps?: any,
  mapDispatchToProps?: any,
  mergeProps?: any,
  options: Record<string, any> = {}
) {
  return connect(mapStateToProps, mapDispatchToProps, mergeProps, {
    ...options,
    context: TopologyStoreContext as any
  });
}
