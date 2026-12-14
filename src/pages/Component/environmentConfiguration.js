import { connect } from 'dva';
import React, { Fragment, PureComponent } from 'react';
import NoPermTip from '../../components/NoPermTip';
import CustomEnvironmentVariables from './customEnvironmentVariables';
import Mnt from './mnt';
import UnifiedEnvVariables from './UnifiedEnvVariables';
import UnifiedVolumeMounts from './UnifiedVolumeMounts';

@connect(
  ({ appControl }) => ({
    appDetail: appControl.appDetail
  }),
  null,
  null,
  { pure: false, withRef: true }
)
export default class EnvironmentConfiguration extends PureComponent {
  render() {
    const {
      componentPermissions: { isEnv, isStorage } = {},
      appDetail,
      method,
      appAlias
    } = this.props;

    if (!isEnv && !isStorage) {
      return <NoPermTip />;
    }

    const currentMethod =
      method || (appDetail && appDetail.service && appDetail.service.extend_method);

    if (currentMethod === 'vm') {
      return (
        <div>
          {isEnv && (
            <div style={{ marginBottom: isStorage ? 20 : 0 }}>
              <CustomEnvironmentVariables {...this.props} />
            </div>
          )}
          {isStorage && <Mnt {...this.props} />}
        </div>
      );
    }

    return (
      <Fragment>
        {isEnv && <UnifiedEnvVariables appAlias={appAlias} />}
        <UnifiedVolumeMounts
          {...this.props}
          canEnv={Boolean(isEnv)}
          canStorage={Boolean(isStorage)}
        />
      </Fragment>
    );
  }
}
