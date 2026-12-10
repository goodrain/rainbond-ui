import { Select, Spin } from 'antd';
import { connect } from 'dva';
import React from 'react';
import { formatMessage } from '@/utils/intl';
import globalUtil from '../../utils/global';

const { Option } = Select;
@connect()
class UserRemoteSelect extends React.Component {
  constructor(props) {
    super(props);
    this.lastFetchId = 0;
    this.state = {
      data: [],
      value: props.value || [],
      fetching: false
    };
  }
  componentDidMount() {
    this.fetchUser();
  }
  componentDidUpdate(prevProps) {
    if (
      prevProps.teamName !== this.props.teamName ||
      prevProps.refreshKey !== this.props.refreshKey
    ) {
      this.fetchUser();
    }
    if (
      this.props.value !== undefined &&
      prevProps.value !== this.props.value
    ) {
      this.setState({ value: this.props.value || [] });
    }
  }
  fetchUser = value => {
    const { dispatch, teamName } = this.props;
    const team_name = teamName || globalUtil.getCurrTeamName();
    if (!team_name) {
      this.setState({ data: [], fetching: false });
      return;
    }
    this.lastFetchId += 1;
    const fetchId = this.lastFetchId;
    this.setState({ data: [], fetching: true });

    dispatch({
      type: 'user/searchEnterpriseNoTeamUser',
      payload: {
        team_name,
        query: value,
        page_size: 99,
        page: 1
      },
      callback: response => {
        if (fetchId !== this.lastFetchId) {
          return;
        }
        if (response) {
          const data = response.list || [];
          this.setState({ data, fetching: false });
        } else {
          this.setState({ fetching: false });
        }
      }
    });
  };
  handleChange = value => {
    this.setState({
      value,
      fetching: false
    });
    this.props.onChange && this.props.onChange(value);
  };
  render() {
    const { fetching, data, value } = this.state;
    const { placeholder } = this.props;
    const currentValue = this.props.value !== undefined ? this.props.value : value;
    return (
      <Select
        getPopupContainer={triggerNode => triggerNode.parentNode}
        mode="multiple"
        labelInValue
        value={currentValue}
        placeholder={placeholder || formatMessage({id:'placeholder.userName.search'})}
        notFoundContent={fetching ? <Spin size="small" /> : null}
        filterOption={false}
        onSearch={this.fetchUser}
        onChange={this.handleChange}
        style={{ width: '100%' }}
      >
        {data.map(d => (
          <Option key={d.user_id} value={d.user_id}>
            {d.real_name && d.real_name !== d.nick_name
              ? `${d.nick_name} (${d.real_name})`
              : d.nick_name}
          </Option>
        ))}
      </Select>
    );
  }
}

export default UserRemoteSelect;
