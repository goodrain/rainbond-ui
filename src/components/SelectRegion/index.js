import { Dropdown, Icon } from 'antd';
import { connect } from 'dva';
import { Link } from 'dva/router';
import React, { PureComponent } from 'react';
import { FormattedMessage } from 'umi';
import style from '../SelectTeam/index.less';

@connect(({ user }) => ({
  currentUser: user.currentUser
}))
export default class SelectRegion extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {
      teamRegions: [],
      loading: true,
      visible: false
    };
  }
  componentDidMount() {
    this.loadTeamRegions();
  }

  loadTeamRegions = () => {
    const { currentTeam } = this.props;
    this.setState({
      loading: false,
      teamRegions: currentTeam && currentTeam.region
    });
  };

  handleEnter = () => {
    this.setState({ visible: true });
  };
  handleOut = () => {
    this.setState({ visible: false });
  };

  render() {
    const {
      className,
      currentTeam,
      currentRegion
    } = this.props;
    const { teamRegions, visible } = this.state;
    const currentTeamRegionLink = `/team/${currentTeam?.team_name}/region/${currentRegion?.team_region_name}/index`;
    const dropdown = (
      <div className={style.dropBox}>
        <div>
          <div className={style.dropBoxList}>
            <ul>
              {teamRegions &&
                teamRegions.map(item => {
                  const link = `/team/${currentTeam?.team_name}/region/${item.team_region_name}/index`;
                  return (
                    <li key={item.team_region_alias}>
                      <Link to={link} title={item.team_region_alias}>
                        <span>{item.team_region_alias}</span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      </div>
    );

    return (
      <div
        className={className}
        onMouseLeave={this.handleOut}
        onMouseEnter={this.handleEnter}
      >
        <Dropdown overlay={dropdown} visible={visible}>
          <div className={style.selectButton}>
            <div className={style.selectButtonName}>
              <span>
                <FormattedMessage id="header.region.name" />
              </span>
              <Icon className={style.selectButtonArray} type="caret-down" />
            </div>
          </div>
        </Dropdown>
        <Link className={style.selectButtonLink} to={currentTeamRegionLink}>
          {currentRegion.team_region_alias}
        </Link>
      </div>
    );
  }
}
