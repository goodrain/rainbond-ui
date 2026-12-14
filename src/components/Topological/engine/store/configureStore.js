import { createStore, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import { createRootReducer } from './reducer';

export function createTopologyStore(runtime) {
  const reducer = createRootReducer(runtime);
  return createStore(reducer, applyMiddleware(thunk.withExtraArgument(runtime)));
}
