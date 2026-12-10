import { formatMessage } from '@/utils/intl';

export const label = key => formatMessage({ id: `studio.${key}` });
const modalLabel = key => formatMessage({ id: `componentOverview.body.CreateComponentModal.${key}` });

export function sourcesFor(props) {
  const { studio, componentMode, marketItems, codeItems, imageItems, nativeItems,
    advancedItems, extensionItems, canAccessResourceCenter } = props;
  const thirdParty = advancedItems.find(item => item.key === 'third-party');
  switch (studio.tab) {
    case 'market':
      return [
        ...marketItems.filter(item => item.storeName),
        { key: 'local', title: modalLabel('local_market'), showLocalMarketModal: true },
        ...marketItems.filter(item => item.path)
      ];
    case 'code': {
      const providers = codeItems.filter(item => item.oauthService);
      return [
        ...(providers.length ? providers : [{ key: 'connect', title: label('gitProvider') }]),
        { key: 'custom', title: label('gitUrl'), showForm: true, formType: 'code-custom' },
        { key: 'jwar', title: modalLabel('package'), showForm: true, formType: 'code-jwar' }
      ];
    }
    case 'image':
      return [
        imageItems[0],
        ...advancedItems.filter(item => item.formType === 'docker-compose').map(item => ({ ...item, key: 'compose' })),
        ...imageItems.filter(item => item.secretId)
      ];
    case 'native':
      if (componentMode || !canAccessResourceCenter) return [thirdParty];
      return [
        { ...nativeItems[0], key: 'yaml', title: label('yaml') },
        advancedItems.find(item => item.key === 'helm'),
        { ...nativeItems[1], key: 'k8s' }, thirdParty
      ];
    default:
      return extensionItems;
  }
}
