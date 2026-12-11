import { Tabs, Icon } from 'antd';
import classNames from 'classnames';
import { connect } from 'dva';
import { routerRedux } from 'dva/router';
import React, { PureComponent } from 'react';
import globalUtil from '@/utils/global';
import AppState from '../ApplicationState';
import styles from './index.less';

const { TabPane } = Tabs;

@connect()
export default class PageHeader extends PureComponent {
  static contextTypes = {};

  onChange = key => {
    if (this.props.onTabChange) {
      this.props.onTabChange(key);
    }
  };
  handleClose = () => {
    if (typeof this.props.onClose === 'function') {
      this.props.onClose();
      return;
    }
    this.props.dispatch(
      routerRedux.push(
        `/team/${globalUtil.getCurrTeamName()}/region/${globalUtil.getCurrRegionName()}/apps/${globalUtil.getAppID()}/overview`
      )
    );
    const iframe = document.querySelector('#myframe');
    iframe?.contentWindow?.postMessage(
      {
        type: 'TRIGGER_CLICK_BACKGROUND'
      },
      '*'
    );
  };

  render() {
    const {
      title,
      action,
      content,
      tabList,
      className,
      tabActiveKey,
      titleSvg,
      status
    } = this.props;
    const clsString = classNames(styles.pageHeader, className);
    let tabDefaultValue;
    if (tabActiveKey !== undefined && tabList) {
      tabDefaultValue = tabList.filter(item => item.default)[0] || tabList[0];
    }
    const activeKeyProps = {
      defaultActiveKey: tabDefaultValue && tabDefaultValue.key
    };
    if (tabActiveKey !== undefined) {
      activeKeyProps.activeKey = tabActiveKey;
    }

    return (
      <div className={styles.drawerStickyHead}>
        <div className={clsString}>
          <div className={styles.headerRow}>
            <div className={styles.headerLeft}>
              {titleSvg && <div className={styles.title_svg}>{titleSvg}</div>}
              {title && <div className={styles.title_style}>{title}</div>}
              {status && <AppState AppStatus={status} />}
            </div>
            <div className={styles.headerRight}>
              {action && <div className={styles.action}>{action}</div>}
              <span className={styles.closeDivider} aria-hidden="true" />
              <button
                type="button"
                onClick={this.handleClose}
                className={styles.close}
                aria-label="关闭面板"
                title="关闭"
              >
                <Icon type="close" />
              </button>
            </div>
          </div>
          {content && <div className={styles.content}>{content}</div>}
        </div>
        {tabList && tabList.length > 0 && (
          <div className={styles.tabsStyle}>
            <Tabs
              className={styles.tabs}
              {...activeKeyProps}
              onChange={this.onChange}
              animated={false}
            >
              {tabList.map(item => {
                const { key, tab } = item;
                return (
                  <TabPane
                    tab={<span className={styles.verticalCen}>{tab}</span>}
                    key={key}
                  />
                );
              })}
            </Tabs>
          </div>
        )}
      </div>
    );
  }
}
