import React, { PureComponent } from 'react';
import ImageRegistryPanel from '../../components/ImageRegistryPanel';
import globalUtil from '../../utils/global';

export default class ImageWarehouse extends PureComponent {
  render() {
    const { mode, teamName, teamAlias, onChange, embedded } = this.props;
    const resolvedMode = mode === 'team' ? 'team' : 'global';
    return (
      <ImageRegistryPanel
        mode={resolvedMode}
        teamName={teamName || globalUtil.getCurrTeamName()}
        teamAlias={teamAlias}
        embedded={embedded}
        onChange={onChange}
      />
    );
  }
}
