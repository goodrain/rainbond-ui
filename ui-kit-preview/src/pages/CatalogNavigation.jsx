import React, { PureComponent } from 'react';
import {
  Check,
  ChevronDown,
  Code2,
  Database,
  FileCode2,
  Globe2,
  Terminal
} from 'lucide-react';
import { Badge, Button, StatusDot, Tabs } from '../components/ui';
import { ChoiceGroup, SpecRule } from '../components/catalog';

const roots = [
  { value: 'overview', label: '概览' },
  { value: 'components', label: '组件', count: 4 },
  { value: 'config', label: '配置' },
  { value: 'monitor', label: '监控', disabled: true }
];
const children = {
  overview: [
    { value: 'metrics', label: '资源使用' },
    { value: 'events', label: '操作记录' }
  ],
  components: [
    { value: 'services', label: '服务列表' },
    { value: 'logs', label: '运行日志' },
    { value: 'build', label: '构建日志' }
  ],
  config: [
    { value: 'env', label: '环境变量' },
    { value: 'ports', label: '端口配置' },
    { value: 'yaml', label: 'YAML' }
  ]
};
export default class CatalogNavigation extends PureComponent {
  state = {
    primary: 'overview',
    views: { overview: 'metrics', components: 'services', config: 'env' },
    channel: 'stdout',
    level: 'all',
    narrow: 'overview'
  };
  render() {
    const { primary, views, channel, level, narrow } = this.state;
    const secondary = views[primary];
    return (
      <>
        <div className="hierarchy-rules">
          {[
            {
              n: 'L1',
              title: '一级 · 页面内容导航',
              name: '下划线文字 Tabs',
              desc: '40px 高，底部指示线。区分同一对象的主要内容。',
              style: 'primary'
            },
            {
              n: 'L2',
              title: '二级 · 面板内视图',
              name: '灰底分段器',
              desc: '34px 高，只占需要的宽度。承接一级内容的局部切换。',
              style: 'secondary'
            },
            {
              n: 'L3',
              title: '三级 · 内容细分',
              name: '轻量文字胶囊',
              desc: '28px 高，无整组背景。用于确有必要的最后一级视图。',
              style: 'tertiary'
            }
          ].map((rule) => (
            <div className="hierarchy-rule" key={rule.n}>
              <span className="hierarchy-level mono">{rule.n}</span>
              <h3>{rule.title}</h3>
              <strong>{rule.name}</strong>
              <p>{rule.desc}</p>
              <div
                className={`hierarchy-mini hierarchy-mini-${rule.style}`}
                aria-hidden="true"
              >
                <i className="active">概览</i>
                <i>配置</i>
                <i>日志</i>
              </div>
            </div>
          ))}
        </div>
        <div className="nested-example">
          <div className="example-context">
            <span>
              <Code2 size={15} />
              java-demo
            </span>
            <Badge>可交互 · 保留各层选择</Badge>
          </div>
          <Tabs
            idPrefix="catalog-l1"
            label="一级页面内容导航"
            variant="primary"
            items={roots}
            value={primary}
            onChange={(value) => this.setState({ primary: value })}
          />
          {roots
            .filter((item) => !item.disabled)
            .map((root) => (
              <div
                key={root.value}
                role="tabpanel"
                id={`catalog-l1-panel-${root.value}`}
                aria-labelledby={`catalog-l1-tab-${root.value}`}
                hidden={primary !== root.value}
                className="nested-panel"
              >
                <div className="example-level-caption">
                  <span className="mono">L2</span>
                  <span>{root.label}内的局部视图</span>
                </div>
                <Tabs
                  idPrefix={`catalog-l2-${root.value}`}
                  label={`${root.label}二级视图`}
                  variant="secondary"
                  items={children[root.value]}
                  value={views[root.value]}
                  onChange={(value) =>
                    this.setState((state) => ({
                      views: { ...state.views, [root.value]: value }
                    }))
                  }
                />
                {children[root.value].map((child) => (
                  <div
                    key={child.value}
                    role="tabpanel"
                    id={`catalog-l2-${root.value}-panel-${child.value}`}
                    aria-labelledby={`catalog-l2-${root.value}-tab-${child.value}`}
                    hidden={views[root.value] !== child.value}
                    className="nested-content"
                  >
                    {child.value === 'metrics' ? (
                      <div className="nested-metrics">
                        <div>
                          <span>CPU 配额</span>
                          <strong className="mono">
                            500 <small>m</small>
                          </strong>
                          <div className="resource-track">
                            <i style={{ width: '38%' }} />
                          </div>
                        </div>
                        <div>
                          <span>内存配额</span>
                          <strong className="mono">
                            1.00 <small>GB</small>
                          </strong>
                          <div className="resource-track">
                            <i style={{ width: '54%' }} />
                          </div>
                        </div>
                        <StatusDot status="RUNNING" />
                      </div>
                    ) : child.value === 'events' ? (
                      <div className="example-events">
                        <span>
                          <Check size={14} />
                          健康检查通过<time className="mono">10:42:08</time>
                        </span>
                        <span>
                          <Check size={14} />
                          构建完成<time className="mono">10:41:38</time>
                        </span>
                      </div>
                    ) : child.value === 'services' ? (
                      <div className="example-services">
                        {[
                          'web-frontend',
                          'api-service',
                          'postgresql',
                          'redis-cache'
                        ].map((name) => (
                          <div key={name}>
                            <span>
                              <Database size={14} />
                              {name}
                            </span>
                            <StatusDot status="RUNNING" />
                          </div>
                        ))}
                      </div>
                    ) : ['logs', 'build'].includes(child.value) ? (
                      <>
                        <div className="tertiary-toolbar">
                          <Tabs
                            idPrefix={`catalog-l3-${child.value}`}
                            label={`${child.label}三级内容`}
                            variant="tertiary"
                            items={[
                              { value: 'stdout', label: '标准输出' },
                              { value: 'stderr', label: '错误输出' }
                            ]}
                            value={channel}
                            onChange={(value) =>
                              this.setState({ channel: value })
                            }
                          />
                          <ChoiceGroup
                            label={`${child.label}级别筛选`}
                            value={level}
                            onChange={(value) =>
                              this.setState({ level: value })
                            }
                            items={[
                              { value: 'all', label: '全部级别' },
                              { value: 'error', label: '仅错误' }
                            ]}
                          />
                        </div>
                        {['stdout', 'stderr'].map((value) => (
                          <div
                            role="tabpanel"
                            key={value}
                            id={`catalog-l3-${child.value}-panel-${value}`}
                            aria-labelledby={`catalog-l3-${child.value}-tab-${value}`}
                            hidden={channel !== value}
                            className="catalog-log mono"
                          >
                            {value === 'stderr'
                              ? '10:42:09  No stderr output.'
                              : level === 'error'
                                ? '当前没有 ERROR 级别日志。'
                                : child.value === 'build'
                                  ? '10:41:38  Build completed successfully.'
                                  : '10:42:02  Listening on :8080\n10:42:08  Health check passed\n10:42:09  Ready to serve requests'}
                          </div>
                        ))}
                      </>
                    ) : child.value === 'env' ? (
                      <div className="catalog-code mono">
                        <span>APP_ENV</span>=production
                        <br />
                        <span>LOG_LEVEL</span>=info
                      </div>
                    ) : child.value === 'ports' ? (
                      <div className="example-port">
                        <Globe2 size={17} />
                        <strong className="mono">8080 / TCP</strong>
                        <Badge>容器端口</Badge>
                      </div>
                    ) : (
                      <pre className="catalog-code mono">
                        {
                          'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: java-demo'
                        }
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            ))}
        </div>
        <SpecRule>
          不把三条下划线 Tabs
          叠在一起。一般最多两层；第三级优先改用筛选器或选择器。这里的三级示例用于明确确需嵌套时的视觉差异。
        </SpecRule>
        <div className="spec-two-columns navigation-guidelines">
          <div>
            <h3>导航、Tabs 与筛选各司其职</h3>
            <ul>
              <li>全局模块：单列文字主导航。</li>
              <li>应用功能入口：右侧工作区视图选择器。</li>
              <li>对象主要内容：一级下划线 Tabs。</li>
              <li>局部内容：二级分段器。</li>
              <li>状态、环境、级别过滤：筛选器，不伪装成新导航。</li>
            </ul>
          </div>
          <div>
            <h3>窄容器与键盘操作</h3>
            <p className="spec-example-caption">
              单行不换行；当前项只横向滚入可视区。方向键切换，Home / End
              跳到首尾，跳过禁用项。
            </p>
            <div className="narrow-tab-demo">
              <Tabs
                variant="primary"
                label="窄容器导航演示"
                value={narrow}
                onChange={(value) => this.setState({ narrow: value })}
                items={[
                  'overview',
                  'config',
                  'logs',
                  'monitor',
                  'dependencies',
                  'advanced',
                  'history'
                ].map((value, index) => ({
                  value,
                  label: [
                    '概览',
                    '配置',
                    '日志',
                    '监控',
                    '依赖',
                    '高级设置',
                    '操作记录'
                  ][index]
                }))}
              />
            </div>
            <Button
              size="sm"
              onClick={() => this.setState({ narrow: 'history' })}
            >
              定位到末尾「操作记录」
            </Button>
          </div>
        </div>
      </>
    );
  }
}
