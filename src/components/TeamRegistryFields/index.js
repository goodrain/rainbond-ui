import React, { Component, Fragment } from 'react';
import { Form, Select } from 'antd';
import { formatMessage } from '@/utils/intl';

export default class TeamRegistryFields extends Component {
  state = { options: [] };

  componentDidMount() {
    this.active = true;
    const { dispatch, team, region } = this.props;
    dispatch({
      type: 'teamControl/getAuthorizationMessage',
      payload: { team_name: team, region_name: region },
      callback: response => {
        if (this.active) {
          const options = (response.list || [])
            .filter(item => item.secret_id && (!item.state || item.state === 'ready'))
            .map(({ secret_id, domain, username }) => ({ id: secret_id, domain, username }));
          this.setState({ options });
        }
      }
    });
  }

  componentWillUnmount() {
    this.active = false;
  }

  render() {
    const { form, children, layout } = this.props;
    const { options } = this.state;
    if (!options.length) return children;
    return (
      <Fragment>
        <Form.Item {...layout} label={formatMessage({ id: 'teamAdd.create.image.teamCredential' })}>
          {form.getFieldDecorator('registry_auth_id')(
            <Select allowClear placeholder={formatMessage({ id: 'teamAdd.create.image.manualCredential' })}>
              {options.map(({ id, domain, username }) => (
                <Select.Option key={id} value={id}>{domain} ({username})</Select.Option>
              ))}
            </Select>
          )}
        </Form.Item>
        {!form.getFieldValue('registry_auth_id') && children}
      </Fragment>
    );
  }
}
