import React from 'react';
import { Empty } from 'antd';
import { getLocale } from 'umi';

export default function DeferredConsolePage() {
  const english = getLocale().startsWith('en');
  return (
    <section data-capability-status="deferred">
      <Empty description={english ? 'Unavailable in this release' : '此功能在当前版本暂缓提供'} />
    </section>
  );
}
