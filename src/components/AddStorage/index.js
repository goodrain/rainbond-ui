import { Alert, Button, Form, Input, InputNumber, Modal, Radio, Tooltip } from 'antd';
import React, { PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import { formatMessage } from '@/utils/intl';
import CodeMirrorForm from '../../components/CodeMirrorForm';

const FormItem = Form.Item;
const RadioGroup = Radio.Group;

@Form.create()
export default class AddVolumes extends PureComponent {
  isVirtualMachine = () =>
    this.props?.appBaseInfo?.service?.extend_method === 'vm' ||
    this.props?.appDetail?.service?.extend_method === 'vm' ||
    this.props?.method === 'vm';

  handleSubmit = e => {
    e.preventDefault();
    const { form, onSubmit } = this.props;
    const { validateFields } = form;
    const isVirtualMachine = this.isVirtualMachine();

    this.fillVolumeNameFromPath();

    validateFields((err, values) => {
      if (!err && onSubmit) {
        const submitValues = isVirtualMachine
          ? {
            ...values
          }
          : values;
        onSubmit(submitValues);
      }
    });
  };
  handleCancel = () => {
    const { onCancel } = this.props;
    if (onCancel) {
      onCancel();
    }
  };

  modeCheck = (_, value, callback) => {
    if (value && !/^[0-7]{1,3}$/.test(value)) {
      callback(<FormattedMessage id='componentOverview.body.tab.AddStorage.limit' />);
      return;
    }
    callback();
  };

  volumePathCheck = (_, value, callback) => {
    if (!value || /\s/.test(value)) {
      callback();
      return;
    }
    if (this.isVirtualMachine()) {
      if (value.includes('/')) {
        callback('请输入文件名，不要包含路径');
        return;
      }
      callback();
      return;
    }
    if (!value.startsWith('/') || value.endsWith('/')) {
      callback(formatMessage({ id: 'componentOverview.body.tab.AddStorage.full_file_path' }));
      return;
    }
    callback();
  };

  getVolumeNameFromPath = value => {
    if (this.isVirtualMachine()) {
      return '';
    }
    if (!value || !value.startsWith('/') || value.endsWith('/')) {
      return '';
    }
    const fileName = value.split('/').filter(Boolean).pop();
    if (!fileName) {
      return '';
    }
    return fileName
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30);
  };

  fillVolumeNameFromPath = () => {
    const { editor, form } = this.props;
    const { getFieldValue, setFieldsValue } = form;
    if (editor || getFieldValue('volume_name')) {
      return;
    }
    const volumeName = this.getVolumeNameFromPath(getFieldValue('volume_path'));
    if (volumeName) {
      setFieldsValue({ volume_name: volumeName });
    }
  };

  render() {
    const { data, editor, form, inline, backLabel } = this.props;
    const { getFieldDecorator, setFieldsValue } = form;
    const isVirtualMachine = this.isVirtualMachine();

    const formItemLayout = {
      labelCol: {
        xs: { span: 24 },
        sm: { span: 24 }
      },
      wrapperCol: {
        xs: { span: 24 },
        sm: { span: 24 }
      }
    };

    const titleText = editor
      ? formatMessage({ id: 'componentOverview.body.tab.AddStorage.edit' })
      : formatMessage({ id: 'componentOverview.body.tab.AddStorage.add' });

    const nameField = (
      <FormItem {...formItemLayout} label={<FormattedMessage id="componentOverview.body.tab.AddStorage.name" />}>
        {getFieldDecorator('volume_name', {
          initialValue: data.volume_name || '',
          rules: [
            {
              required: true,
              message: formatMessage({ id: 'componentOverview.body.tab.AddStorage.input' })
            },
            {
              pattern: /^[^\s]*$/,
              message: formatMessage({ id: 'placeholder.no_spaces' })
            },
            {
              max: 30,
              message: formatMessage({ id: 'componentOverview.body.tab.AddStorage.max' })
            }
          ]
        })(
          <Input
            placeholder={formatMessage({ id: 'componentOverview.body.tab.AddStorage.input' })}
            disabled={!!this.props.editor}
          />
        )}
      </FormItem>
    );

    const pathField = (
      <FormItem {...formItemLayout} label={isVirtualMachine ? '配置盘文件名' : <FormattedMessage id="componentOverview.body.tab.AddStorage.path" />}>
        {getFieldDecorator('volume_path', {
          initialValue: data.volume_path || '',
          rules: [
            {
              required: true,
              message: isVirtualMachine ? '请输入配置盘文件名' : formatMessage({ id: 'componentOverview.body.tab.AddStorage.full_file_path' })
            },
            {
              pattern: /^[^\s]*$/,
              message: formatMessage({ id: 'placeholder.no_spaces' })
            },
            {
              validator: this.volumePathCheck
            },
            {
              max: 255,
              message: formatMessage({ id: 'componentOverview.body.tab.AddStorage.Maximum_length' })
            }
          ]
        })(
          <Input
            style={{ fontFamily: 'SFMono-Regular, Consolas, Liberation Mono, Menlo, monospace' }}
            placeholder={isVirtualMachine ? '例如 app.env 或 rainbond.env' : formatMessage({ id: 'componentOverview.body.tab.AddStorage.input_path' })}
            onBlur={this.fillVolumeNameFromPath}
          />
        )}
      </FormItem>
    );

    const modeField = isVirtualMachine ? null : (
      <FormItem {...formItemLayout} label={<FormattedMessage id="componentOverview.body.tab.AddStorage.mode" />}>
        {getFieldDecorator('mode', {
          initialValue: data.mode ?? 777,
          rules: [{ required: true, validator: this.modeCheck }]
        })(<InputNumber min={0} style={{ width: '100%' }} />)}
      </FormItem>
    );

    const hiddenTypeField = (
      <div style={{ display: 'none' }}>
        <FormItem {...formItemLayout} label={<FormattedMessage id="componentOverview.body.tab.AddStorage.type" />}>
          {getFieldDecorator('volume_type', {
            initialValue: 'config-file',
            rules: [
              {
                required: true,
                message: formatMessage({ id: 'componentOverview.body.tab.AddStorage.input_type' })
              }
            ]
          })(
            <RadioGroup>
              <Radio value="config-file" disabled={!!this.props.editor}>
                <Tooltip title={<FormattedMessage id='componentOverview.body.tab.AddStorage.content' />}>
                  <FormattedMessage id='enterpriseColony.import.recognition.tabs.configFiles' />
                </Tooltip>
              </Radio>
            </RadioGroup>
          )}
        </FormItem>
      </div>
    );

    const vmAlert = isVirtualMachine ? (
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: '20px' }}
        message="虚拟机配置文件会作为只读配置盘注入到 guest。这里填写的是配置盘中的文件名，不表示 guest 内路径。"
      />
    ) : null;

    return (
      <Modal
        title={titleText}
        width={680}
        centered
        onCancel={this.handleCancel}
        visible
        maskClosable={false}
        bodyStyle={{ maxHeight: '72vh', overflowY: 'auto' }}
        footer={[
          <Button key="cancel" onClick={this.handleCancel}>
            <FormattedMessage id='button.cancel' />
          </Button>,
          <Button key="submit" onClick={this.handleSubmit} type="primary">
            <FormattedMessage id='button.determine' />
          </Button>
        ]}
      >
        <Form onSubmit={this.handleSubmit} labelAlign="left">
          {nameField}
          {pathField}
          {hiddenTypeField}
          {modeField}
          {vmAlert}
          <CodeMirrorForm
            setFieldsValue={setFieldsValue}
            formItemLayout={formItemLayout}
            Form={Form}
            style={{ marginBottom: '20px' }}
            getFieldDecorator={getFieldDecorator}
            name="file_content"
            label={<FormattedMessage id="componentOverview.body.tab.AddStorage.Document" />}
            message={<FormattedMessage id="componentOverview.body.tab.AddStorage.edit_content" />}
            data={data.file_content || ''}
          />
        </Form>
      </Modal>
    );
  }
}
