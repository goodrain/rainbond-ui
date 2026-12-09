import React from 'react';
import SelectTeam from '../../components/SelectTeam';
import headerStype from '../../components/GlobalHeader/index.less';
import { formatMessage } from '@/utils/intl';
import { Spin, Icon, Tooltip } from 'antd';
import { Link } from 'dva/router';

export default function TeamHeader(props) {
  const {
    teamName,
    regionName,
    currentEnterprise,
    currentTeam,
    currentRegion,
    upDataHeader,
    changeTeam,
    hideLeadingSlash,
    showRegion,
    showTeamSettingsLink
  } = props;
  const resolvedRegionName =
    regionName || (currentRegion && currentRegion.team_region_name) || '';
  return (
    <div className={headerStype.itemBox}>
      {upDataHeader ? (
        <Spin size="small" />
      ) : (
        <div className={headerStype.breadCrumb}>
          {!hideLeadingSlash && (
            <div style={{ padding: '0 4px', fontSize: 14, fontWeight: 600, color: 'rgb(16 24 40/0.14)' }}>
              /
            </div>
          )}
          <SelectTeam
            active
            showRegion={showRegion}
            upDataHeader={upDataHeader}
            className={headerStype.select}
            teamName={teamName}
            currentEnterprise={currentEnterprise}
            currentTeam={currentTeam}
            currentRegion={currentRegion}
            changeTeam={changeTeam}
          />
          {showTeamSettingsLink && teamName && resolvedRegionName && (
            <Tooltip
              title={formatMessage({ id: 'menu.sidebar.teamSettingsTip', defaultMessage: '当前团队设置' })}
              placement="bottom"
            >
              <Link
                to={`/team/${teamName}/region/${resolvedRegionName}/team`}
                className={headerStype.railwayIconBtn}
                style={{ marginLeft: 2 }}
                aria-label={formatMessage({ id: 'menu.sidebar.teamSettingsTip', defaultMessage: '当前团队设置' })}
              >
                <Icon type="setting" />
              </Link>
            </Tooltip>
          )}
        </div>
      )}
    </div>
  );
}
