import React, { PureComponent } from 'react';
import { Form, Input, Modal } from 'antd';
import { formatMessage } from '@/utils/intl';

@Form.create()
export default class RenameAppModal extends PureComponent {
  handleSubmit = e => {
    if (e) e.preventDefault();
    const { form, loading, onOk } = this.props;
    if (loading) return;
    form.validateFields((err, values) => {
      if (!err) onOk(values.group_name.trim());
    });
  };

  render() {
    const { form, groupName, loading, onCancel } = this.props;
    return (
      <Modal
        title={formatMessage({ id: 'teamOverview.renameAppTitle' })}
        visible
        confirmLoading={loading}
        onOk={this.handleSubmit}
        onCancel={onCancel}
        cancelButtonProps={{ disabled: loading }}
        closable={!loading}
        maskClosable={!loading}
        keyboard={!loading}
      >
        <Form onSubmit={this.handleSubmit}>
          <Form.Item label={formatMessage({ id: 'popover.newApp.appName' })}>
            {form.getFieldDecorator('group_name', {
              initialValue: groupName,
              rules: [
                {
                  required: true,
                  whitespace: true,
                  message: formatMessage({ id: 'popover.newApp.appName.placeholder' }),
                },
                {
                  max: 24,
                  transform: value => value && value.trim(),
                  message: formatMessage({ id: 'placeholder.max24' }),
                },
              ],
            })(
              <Input
                autoFocus
                disabled={loading}
                placeholder={formatMessage({ id: 'popover.newApp.appName.placeholder' })}
              />
            )}
          </Form.Item>
        </Form>
      </Modal>
    );
  }
}
