import React, { PureComponent } from 'react';
import ModernIcon from '../ModernIcon';

class AgentEntryIcon extends PureComponent {
  render() {
    const { size = 16, className, style } = this.props;
    return <ModernIcon name="botMessageSquare" size={size} className={className} style={style} />;
  }
}

export default AgentEntryIcon;
