import React, { PureComponent } from 'react';
import { Icon, Tooltip } from 'antd';
import ConfigIcon from './ConfigIcon';
import HelmIcon from './HelmIcon';
import NetworkIcon from './NetworkIcon';
import PodIcon from './PodIcon';
import StorageIcon from './StorageIcon';
import WorkloadIcon from './WorkloadIcon';
import styles from '../index.less';

function renderHeroIcon(icon, size) {
  if (icon === 'helm-custom') return <HelmIcon size={size} />;
  if (icon === 'workload-custom') return <WorkloadIcon size={size} />;
  if (icon === 'pod-custom') return <PodIcon size={size} />;
  if (icon === 'network-custom') return <NetworkIcon size={size} />;
  if (icon === 'config-custom') return <ConfigIcon size={size} />;
  if (icon === 'storage-custom') return <StorageIcon size={size} />;
  return <Icon type={icon} />;
}

class ResourceHero extends PureComponent {
  render() {
    const { meta, metrics } = this.props;
    return (
      <div className={styles.sectionHero}>
        <div className={styles.sectionHeroTop}>
          <div className={styles.sectionHeroIntro}>
            <span className={styles.sectionHeroIcon}>
              {renderHeroIcon(meta.icon, 18)}
            </span>
            <div className={styles.sectionHeroCopy}>
              <h2 className={styles.sectionHeroTitle}>{meta.title}</h2>
              <p className={styles.sectionHeroDescription}>{meta.description}</p>
            </div>
          </div>
          <div className={styles.metricStrip}>
            {(metrics || []).map(metric => {
              const toneSuffix = metric.tone
                ? `${metric.tone.charAt(0).toUpperCase()}${metric.tone.slice(1)}`
                : 'Default';
              const isZero = Number(metric.value) === 0;
              return (
                <Tooltip key={metric.label} title={metric.helper} placement="top">
                  <div className={styles.metricStripItem}>
                    <span className={styles.metricStripLabel}>{metric.label}</span>
                    <strong
                      className={`${styles.metricStripValue} ${
                        isZero
                          ? styles.metricValueZero
                          : styles[`metricValueBadge${toneSuffix}`] || ''
                      }`}
                    >
                      {metric.value}
                    </strong>
                  </div>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
}

export default ResourceHero;
