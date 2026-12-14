import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { hideEdgeContextMenu, deleteEdge } from '../store/actions';

class EdgeContextMenu extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.handleDeleteEdge = this.handleDeleteEdge.bind(this);
    this.handleOutsideClick = this.handleOutsideClick.bind(this);
  }

  componentDidMount() {
    document.addEventListener('click', this.handleOutsideClick);
  }

  componentWillUnmount() {
    document.removeEventListener('click', this.handleOutsideClick);
  }

  handleOutsideClick(e) {
    if (this.props.visible && this.menuRef && !this.menuRef.contains(e.target)) {
      this.props.onHideMenu();
    }
  }

  handleDeleteEdge() {
    const { edgeId, onDeleteEdge, onHideMenu } = this.props;
    onHideMenu();
    onDeleteEdge(edgeId);
  }

  render() {
    const { visible, position } = this.props;
    if (!visible || !position) return null;

    const menuWidth = 240;
    const menuHeight = 125;
    const viewport = this.context ? this.context.getViewportSize() : { width: window.innerWidth, height: window.innerHeight };
    const mouseX = position.get('x');
    const mouseY = position.get('y');

    let menuX = mouseX;
    let menuY = mouseY;
    if (menuX + menuWidth > viewport.width) menuX = viewport.width - menuWidth - 10;
    if (menuY + menuHeight > viewport.height) menuY = viewport.height - menuHeight - 10;
    if (menuX < 10) menuX = 10;
    if (menuY < 10) menuY = 10;

    return (
      <div
        ref={ref => { this.menuRef = ref; }}
        className="rbd-topology-context-menu"
        style={{
          position: 'absolute',
          left: `${menuX}px`,
          top: `${menuY}px`,
          backgroundColor: 'white',
          border: 'none',
          borderRadius: '12px',
          boxShadow: '0 12px 48px rgba(0,0,0,0.18), 0 0 1px rgba(0,0,0,0.1)',
          zIndex: 1000,
          minWidth: '240px',
          overflow: 'hidden',
          backdropFilter: 'blur(10px)'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div
          style={{
            padding: '20px 24px',
            fontWeight: '600',
            fontSize: '16px',
            color: '#262626',
            borderBottom: 'none',
            background: 'linear-gradient(135deg, #f8f9fa 0%, #f0f2f5 100%)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            position: 'relative'
          }}
        >
          <span style={{ flex: 1 }}>连线操作</span>
        </div>
        <div
          style={{
            padding: '16px 24px',
            cursor: 'pointer',
            fontSize: '15px',
            color: '#262626',
            fontWeight: '500',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            position: 'relative',
            letterSpacing: '0.3px'
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(255, 77, 79, 0.12) 0%, rgba(255, 77, 79, 0.06) 100%)';
            e.currentTarget.style.color = '#ff4d4f';
            e.currentTarget.style.paddingLeft = '28px';
            e.currentTarget.style.borderLeft = '3px solid #ff4d4f';
            const icon = e.currentTarget.querySelector('.menu-icon');
            const arrow = e.currentTarget.querySelector('.menu-arrow');
            if (icon) icon.style.transform = 'scale(1.15) rotate(8deg)';
            if (arrow) {
              arrow.style.opacity = '1';
              arrow.style.transform = 'translateX(0)';
            }
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'white';
            e.currentTarget.style.color = '#262626';
            e.currentTarget.style.paddingLeft = '24px';
            e.currentTarget.style.borderLeft = 'none';
            const icon = e.currentTarget.querySelector('.menu-icon');
            const arrow = e.currentTarget.querySelector('.menu-arrow');
            if (icon) icon.style.transform = 'scale(1) rotate(0deg)';
            if (arrow) {
              arrow.style.opacity = '0';
              arrow.style.transform = 'translateX(-8px)';
            }
          }}
          onClick={this.handleDeleteEdge}
        >
          <i
            className="menu-icon iconfont icon-shanchu2"
            style={{ fontSize: '20px', transition: 'transform 0.3s ease', width: '24px', textAlign: 'center' }}
          />
          <span style={{ flex: 1 }}>删除连线</span>
          <span
            className="menu-arrow"
            style={{
              marginLeft: 'auto',
              fontSize: '14px',
              opacity: 0,
              transition: 'all 0.3s ease',
              transform: 'translateX(-8px)',
              fontWeight: 'bold'
            }}
          >
            →
          </span>
        </div>
      </div>
    );
  }
}

export default connectTopology(
  state => {
    const menu = state.get('edgeContextMenu');
    return {
      visible: menu.get('visible'),
      edgeId: menu.get('edgeId'),
      position: menu.get('position')
    };
  },
  {
    onHideMenu: hideEdgeContextMenu,
    onDeleteEdge: deleteEdge
  }
)(EdgeContextMenu);
