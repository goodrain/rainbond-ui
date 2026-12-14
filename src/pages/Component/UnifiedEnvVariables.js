/* eslint-disable camelcase */
/* eslint-disable react/no-multi-comp */
import {
  Button,
  Card,
  Empty,
  Form,
  Icon,
  Input,
  Modal,
  notification,
  Popconfirm,
  Table,
  Tooltip
} from 'antd';
import React, { Fragment, PureComponent } from 'react';
import { CopyToClipboard } from 'react-copy-to-clipboard';
import { FormattedMessage } from 'umi';
import handleAPIError from '@/utils/error';
import { formatMessage } from '@/utils/intl';
import ScrollerX from '../../components/ScrollerX';
import {
  addInnerEnvs,
  deleteEnvs,
  editEvns,
  getInnerEnvs
} from '../../services/app';
import globalUtil from '../../utils/global';

const { Search } = Input;
const FormItem = Form.Item;

const MONO_FONT =
  "SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace";

const FORM_LAYOUT = {
  labelCol: { xs: { span: 24 }, sm: { span: 5 } },
  wrapperCol: { xs: { span: 24 }, sm: { span: 19 } }
};

function isSensitiveEnvName(name = '') {
  const upper = String(name || '').toUpperCase();
  return (
    upper.includes('PASS') ||
    upper.includes('SECRET') ||
    upper.includes('TOKEN')
  );
}

@Form.create()
class EnvFormModal extends PureComponent {
  handleSubmit = e => {
    e.preventDefault();
    const { form, onSubmit } = this.props;
    form.validateFields((err, values) => {
      if (!err && onSubmit) {
        onSubmit({
          attr_name: (values.attr_name || '').trim(),
          attr_value: values.attr_value || '',
          name: (values.name || '').trim()
        });
      }
    });
  };

  render() {
    const { form, record, loading, onCancel } = this.props;
    const { getFieldDecorator } = form;
    const isEdit = Boolean(record);

    return (
      <Modal
        title={formatMessage({
          id: isEdit
            ? 'componentOverview.body.EnvUnified.editTitle'
            : 'componentOverview.body.EnvUnified.addTitle'
        })}
        width={520}
        centered
        visible
        maskClosable={false}
        onCancel={onCancel}
        footer={[
          <Button key="cancel" onClick={onCancel} disabled={loading}>
            <FormattedMessage id="button.cancel" />
          </Button>,
          <Button
            key="save"
            type="primary"
            data-testid="rbd-env-save-btn"
            loading={loading}
            onClick={this.handleSubmit}
          >
            <FormattedMessage id="button.save" />
          </Button>
        ]}
      >
        <Form onSubmit={this.handleSubmit}>
          <FormItem
            {...FORM_LAYOUT}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.attr_name'
            })}
          >
            {getFieldDecorator('attr_name', {
              initialValue: record ? record.attr_name : '',
              rules: [
                {
                  required: true,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.required'
                  })
                },
                {
                  max: 1024,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.max'
                  })
                },
                {
                  pattern: /^[-._a-zA-Z][-._a-zA-Z0-9]*$/,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_name.pattern'
                  })
                }
              ]
            })(
              <Input
                data-testid="rbd-env-key-input"
                style={{ fontFamily: MONO_FONT }}
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_name.placeholders'
                })}
              />
            )}
          </FormItem>

          <FormItem
            {...FORM_LAYOUT}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.attr_value'
            })}
          >
            {getFieldDecorator('attr_value', {
              initialValue: record ? record.attr_value : '',
              rules: [
                {
                  max: 65535,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_value.max'
                  })
                }
              ]
            })(
              <Input.TextArea
                data-testid="rbd-env-value-input"
                autoSize={{ minRows: 1, maxRows: 4 }}
                style={{ fontFamily: MONO_FONT }}
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_value.placeholders'
                })}
              />
            )}
          </FormItem>

          <FormItem
            {...FORM_LAYOUT}
            style={{ marginBottom: 0 }}
            label={formatMessage({
              id: 'componentOverview.body.tab.env.table.column.name'
            })}
          >
            {getFieldDecorator('name', {
              initialValue: record ? record.name : '',
              rules: [
                {
                  max: 1024,
                  message: formatMessage({
                    id: 'componentOverview.body.tab.env.table.attr_path.max'
                  })
                }
              ]
            })(
              <Input
                placeholder={formatMessage({
                  id: 'componentOverview.body.tab.env.table.attr_path.placeholders'
                })}
              />
            )}
          </FormItem>
        </Form>
      </Modal>
    );
  }
}

export default class UnifiedEnvVariables extends PureComponent {
  constructor(props) {
    super(props);
    this.unmounted = false;
    this.state = {
      loading: true,
      envList: [],
      search: '',
      revealedKeys: {},
      showFormModal: false,
      editingVar: null,
      formSubmitting: false,
      showBatchModal: false,
      batchContent: '',
      batchSaving: false
    };
  }

  componentDidMount() {
    this.loadEnvs();
  }

  componentDidUpdate(prevProps) {
    if (prevProps.appAlias !== this.props.appAlias && this.props.appAlias) {
      this.loadEnvs();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  loadEnvs = () => {
    const { appAlias } = this.props;
    if (!appAlias) return;
    const teamName = globalUtil.getCurrTeamName();
    this.setState({ loading: true });
    getInnerEnvs({
      team_name: teamName,
      app_alias: appAlias,
      page: 1,
      page_size: 1000,
      env_name: ''
    })
      .then(res => {
        if (this.unmounted) return;
        const list = ((res && res.list) || [])
          .filter(item => item && Number(item.container_port || 0) === 0)
          .sort((a, b) =>
            String(a.attr_name || '').localeCompare(String(b.attr_name || ''))
          );
        this.setState({ envList: list, loading: false });
      })
      .catch(() => {
        if (!this.unmounted) this.setState({ loading: false });
      });
  };

  handleSubmitForm = values => {
    const { appAlias } = this.props;
    const { editingVar } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    this.setState({ formSubmitting: true });

    const req = editingVar
      ? editEvns({
          team_name: teamName,
          app_alias: appAlias,
          ID: editingVar.ID,
          attr_name: values.attr_name,
          attr_value: values.attr_value,
          name: values.name
        })
      : addInnerEnvs({
          team_name: teamName,
          app_alias: appAlias,
          attr_name: values.attr_name,
          attr_value: values.attr_value,
          name: values.name,
          scope: 'inner'
        });

    req
      .then(res => {
        if (this.unmounted) return;
        if (!res || res.status_code !== 200) {
          this.setState({ formSubmitting: false });
          return;
        }
        notification.success({
          message: formatMessage({
            id: editingVar
              ? 'notification.success.edit'
              : 'notification.success.add'
          })
        });
        this.setState({
          showFormModal: false,
          editingVar: null,
          formSubmitting: false
        });
        this.loadEnvs();
      })
      .catch(err => {
        if (!this.unmounted) this.setState({ formSubmitting: false });
        handleAPIError(err);
      });
  };

  handleDelete = row => {
    const { appAlias } = this.props;
    const teamName = globalUtil.getCurrTeamName();
    deleteEnvs({
      team_name: teamName,
      app_alias: appAlias,
      ID: row.ID
    })
      .then(res => {
        if (this.unmounted) return;
        if (res && res.status_code === 200) {
          notification.success({
            message: formatMessage({ id: 'notification.success.delete' })
          });
          this.loadEnvs();
        }
      })
      .catch(err => handleAPIError(err));
  };

  openBatchEdit = () => {
    const { envList } = this.state;
    const content = envList
      .map(env => {
        const comment = env.name ? ` # ${env.name}` : '';
        return `${env.attr_name || ''}=${env.attr_value || ''}${comment}`;
      })
      .join('\n');
    this.setState({ showBatchModal: true, batchContent: content });
  };

  parseDotenv = content => {
    if (!content || !content.trim()) return [];
    return content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'))
      .map(line => {
        const commentIndex = line.indexOf(' #');
        let envLine = line;
        let comment = '';
        if (commentIndex !== -1) {
          envLine = line.substring(0, commentIndex);
          comment = line.substring(commentIndex + 2).trim();
        }
        const eqIdx = envLine.indexOf('=');
        if (eqIdx === -1) return null;
        const attr_name = envLine.substring(0, eqIdx).trim();
        const attr_value = envLine.substring(eqIdx + 1).trim();
        if (!attr_name) return null;
        return { attr_name, attr_value, name: comment };
      })
      .filter(Boolean);
  };

  handleSaveBatch = async () => {
    const { appAlias } = this.props;
    const { batchContent, envList } = this.state;
    const teamName = globalUtil.getCurrTeamName();
    const parsed = this.parseDotenv(batchContent);

    const origMap = new Map();
    envList.forEach(v => origMap.set(v.attr_name, v));
    const newMap = new Map();
    parsed.forEach(v => newMap.set(v.attr_name, v));

    const toAdd = [];
    const toUpdate = [];
    const toDelete = [];

    parsed.forEach(item => {
      const orig = origMap.get(item.attr_name);
      if (!orig) {
        toAdd.push(item);
      } else if (
        (orig.attr_value || '') !== (item.attr_value || '') ||
        (orig.name || '') !== (item.name || '')
      ) {
        toUpdate.push({ ...item, ID: orig.ID });
      }
    });
    envList.forEach(orig => {
      if (!newMap.has(orig.attr_name)) {
        toDelete.push(orig);
      }
    });

    if (!toAdd.length && !toUpdate.length && !toDelete.length) {
      notification.info({
        message: formatMessage({ id: 'notification.success.save' })
      });
      this.setState({ showBatchModal: false });
      return;
    }

    this.setState({ batchSaving: true });
    try {
      const results = await Promise.all([
        ...toDelete.map(env =>
          deleteEnvs({ team_name: teamName, app_alias: appAlias, ID: env.ID })
        ),
        ...toUpdate.map(env =>
          editEvns({
            team_name: teamName,
            app_alias: appAlias,
            ID: env.ID,
            attr_value: env.attr_value,
            name: env.name
          })
        ),
        ...toAdd.map(env =>
          addInnerEnvs({
            team_name: teamName,
            app_alias: appAlias,
            attr_name: env.attr_name,
            attr_value: env.attr_value,
            name: env.name,
            scope: 'inner'
          })
        )
      ]);
      if (this.unmounted) return;
      const allOk = results.every(r => r && r.status_code === 200);
      this.setState({ showBatchModal: !allOk, batchSaving: false });
      if (allOk) {
        notification.success({
          message: formatMessage({ id: 'notification.success.save' })
        });
      }
      this.loadEnvs();
    } catch (err) {
      if (!this.unmounted) this.setState({ batchSaving: false });
      handleAPIError(err);
    }
  };

  toggleReveal = keyId => {
    this.setState(prev => ({
      revealedKeys: { ...prev.revealedKeys, [keyId]: !prev.revealedKeys[keyId] }
    }));
  };

  render() {
    const {
      loading,
      envList,
      search,
      revealedKeys,
      showFormModal,
      editingVar,
      formSubmitting,
      showBatchModal,
      batchContent,
      batchSaving
    } = this.state;

    const q = search.trim().toLowerCase();
    const visibleVars = envList.filter(v => {
      if (!q) return true;
      return (
        String(v.attr_name || '')
          .toLowerCase()
          .includes(q) ||
        String(v.attr_value || '')
          .toLowerCase()
          .includes(q) ||
        String(v.name || '')
          .toLowerCase()
          .includes(q)
      );
    });

    const columns = [
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.attr_name'
        }),
        dataIndex: 'attr_name',
        width: '26%',
        render: v => (
          <span
            style={{
              fontFamily: MONO_FONT,
              fontSize: 12.5,
              fontWeight: 500,
              color: '#0f172a',
              wordBreak: 'break-all'
            }}
          >
            {v}
          </span>
        )
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.attr_value'
        }),
        dataIndex: 'attr_value',
        width: '34%',
        render: (v, row) => {
          const sensitive = isSensitiveEnvName(row.attr_name);
          const revealed = Boolean(revealedKeys[row.ID]);
          const displayVal = sensitive && !revealed ? '••••••••' : v;
          return (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8
              }}
            >
              <span
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 12.5,
                  color: '#334155',
                  wordBreak: 'break-all'
                }}
              >
                {displayVal !== '' && displayVal !== undefined ? displayVal : '—'}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  flexShrink: 0
                }}
              >
                {sensitive && (
                  <Icon
                    type={revealed ? 'eye-invisible' : 'eye'}
                    style={{ color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}
                    onClick={() => this.toggleReveal(row.ID)}
                  />
                )}
                <CopyToClipboard
                  text={v || ''}
                  onCopy={() =>
                    notification.success({
                      message: formatMessage({ id: 'notification.success.copy' })
                    })
                  }
                >
                  <Icon
                    type="copy"
                    style={{ color: '#94a3b8', cursor: 'pointer', fontSize: 12 }}
                  />
                </CopyToClipboard>
              </span>
            </div>
          );
        }
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.name'
        }),
        dataIndex: 'name',
        width: '24%',
        render: v => (
          <span style={{ color: v ? '#475569' : '#cbd5e1', fontSize: 12.5 }}>
            {v || '—'}
          </span>
        )
      },
      {
        title: formatMessage({
          id: 'componentOverview.body.tab.env.table.column.action'
        }),
        dataIndex: 'action',
        width: '16%',
        render: (_, row) => (
          <Fragment>
            <a
              onClick={() =>
                this.setState({ showFormModal: true, editingVar: row })
              }
              style={{ marginRight: 12 }}
            >
              <FormattedMessage id="componentOverview.body.tab.env.table.column.edit" />
            </a>
            <Popconfirm
              title={formatMessage(
                { id: 'componentOverview.body.EnvUnified.deleteConfirm' },
                { name: row.attr_name }
              )}
              onConfirm={() => this.handleDelete(row)}
              okText={formatMessage({ id: 'button.confirm' })}
              cancelText={formatMessage({ id: 'button.cancel' })}
            >
              <a style={{ color: '#ef4444' }}>
                <FormattedMessage id="componentOverview.body.tab.env.table.column.delete" />
              </a>
            </Popconfirm>
          </Fragment>
        )
      }
    ];

    return (
      <Fragment>
        <div style={{ marginBottom: 20 }}>
          <Card
            style={{ borderRadius: 5 }}
            loading={loading}
            title={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>
                  <FormattedMessage id="componentOverview.body.tab.env.environmentVariable.title" />
                </span>
                <Tooltip
                  title={formatMessage({
                    id: 'componentOverview.body.EnvUnified.tooltip'
                  })}
                >
                  <Icon
                    type="question-circle"
                    style={{ color: '#8c8c8c', fontSize: 13 }}
                  />
                </Tooltip>
              </span>
            }
            extra={
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Button onClick={this.openBatchEdit}>
                  <Icon type="edit" />
                  <FormattedMessage id="componentOverview.body.tab.env.table.column.batchEdit" />
                </Button>
                <Button
                  data-testid="rbd-env-add-btn"
                  onClick={() =>
                    this.setState({ showFormModal: true, editingVar: null })
                  }
                >
                  <Icon type="plus" />
                  <FormattedMessage id="componentOverview.body.tab.env.table.column.add" />
                </Button>
              </div>
            }
          >
            {envList.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  marginBottom: 14
                }}
              >
                <Search
                  allowClear
                  style={{ width: 240 }}
                  value={search}
                  onChange={e => this.setState({ search: e.target.value })}
                  placeholder={formatMessage({
                    id: 'componentOverview.body.tab.env.table.column.placeholder'
                  })}
                />
              </div>
            )}

            {visibleVars.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={formatMessage({
                  id: 'componentOverview.body.EnvUnified.empty'
                })}
                style={{ margin: '20px 0' }}
              />
            ) : (
              <ScrollerX sm={600}>
                <Table
                  rowKey="ID"
                  columns={columns}
                  dataSource={visibleVars}
                  pagination={{
                    pageSize: 5,
                    showSizeChanger: true,
                    pageSizeOptions: ['5', '10', '20'],
                    hideOnSinglePage: visibleVars.length <= 5
                  }}
                />
              </ScrollerX>
            )}
          </Card>
        </div>

        {showFormModal && (
          <EnvFormModal
            record={editingVar}
            loading={formSubmitting}
            onSubmit={this.handleSubmitForm}
            onCancel={() =>
              this.setState({ showFormModal: false, editingVar: null })
            }
          />
        )}

        {showBatchModal && (
          <Modal
            title={
              <FormattedMessage id="componentOverview.body.tab.env.table.column.batchEditModal.title" />
            }
            visible
            centered
            width={760}
            onCancel={() => this.setState({ showBatchModal: false })}
            footer={[
              <Button
                key="cancel"
                disabled={batchSaving}
                onClick={() => this.setState({ showBatchModal: false })}
              >
                <FormattedMessage id="button.cancel" />
              </Button>,
              <Button
                key="save"
                type="primary"
                loading={batchSaving}
                onClick={this.handleSaveBatch}
              >
                <FormattedMessage id="button.save" />
              </Button>
            ]}
          >
            <Input.TextArea
              value={batchContent}
              onChange={e => this.setState({ batchContent: e.target.value })}
              rows={14}
              placeholder="KEY=value # comment"
              style={{ fontFamily: MONO_FONT, fontSize: 13 }}
            />
          </Modal>
        )}
      </Fragment>
    );
  }
}
