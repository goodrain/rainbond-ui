export const categories = [
  ['market', 'shop'], ['code', 'branches'], ['image', 'container'],
  ['native', 'file-text'], ['extension', 'database']
];

export function legacyStudioQuery(view) {
  const queries = {
    localMarket: 'market&sub=local', localMarketInstall: 'market&sub=local',
    marketStore: 'market', marketInstall: 'market', yaml: 'native&sub=yaml',
    database: 'extension&sub=database', vm: 'extension&sub=vm',
    package: 'code&sub=jwar', thirdList: 'code', imageRepo: 'image'
  };
  const tab = categories.some(([key]) => key === view) ? view : 'market';
  return `?tab=${queries[view] || tab}`;
}
