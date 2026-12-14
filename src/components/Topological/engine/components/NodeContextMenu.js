import React from 'react';
import { connectTopology, TopologyRuntimeContext } from '../context';
import { hideNodeContextMenu, startEdgeCreate } from '../store/actions';

const MENU_ICON_MAP = {
  创建依赖: 'icon-lianxian1',
  访问地址: 'icon-icon_web',
  web终端: 'icon-terminalzhongduan',
  构建组件: 'icon-dabaoxiazai',
  更新组件: 'icon-shuaxin',
  启动组件: 'icon-qidong1',
  关闭组件: 'icon-guanbi',
  删除组件: 'icon-shanchu2'
};

class NodeContextMenu extends React.Component {
  static contextType = TopologyRuntimeContext;

  constructor(props) {
    super(props);
    this.handleCreateEdge = this.handleCreateEdge.bind(this);
    this.handleTerminal = this.handleTerminal.bind(this);
    this.handleVisit = this.handleVisit.bind(this);
    this.handleBuild = this.handleBuild.bind(this);
    this.handleUpdate = this.handleUpdate.bind(this);
    this.handleStart = this.handleStart.bind(this);
    this.handleStop = this.handleStop.bind(this);
    this.handleDelete = this.handleDelete.bind(this);
    this.handleOutsideClick = this.handleOutsideClick.bind(this);
  }

  componentDidMount() {
    document.addEventListener('click', this.handleOutsideClick);
  }

  componentWillUnmount() {
    document.removeEventListener('click', this.handleOutsideClick);
  }

  getNodeDetails() {
    const { nodeId, nodes } = this.props;
    if (!nodes) return null;
    const nodesObj = nodes.toJSON();
    return nodesObj[nodeId] || null;
  }

  handleOutsideClick(e) {
    if (this.props.visible && this.menuRef && !this.menuRef.contains(e.target)) {
      this.props.onHideMenu();
    }
  }

  handleCreateEdge() {
    const { nodeId, position, onStartEdgeCreate, onHideMenu } = this.props;
    onHideMenu();
    onStartEdgeCreate(nodeId, position ? position.toJS() : undefined);
  }

  handleTerminal() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickTerminal) bridge.handleClickTerminal(nodeDetails);
  }

  handleVisit() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickVisit) bridge.handleClickVisit(nodeDetails);
  }

  handleBuild() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickBuild) bridge.handleClickBuild('build', nodeDetails);
  }

  handleUpdate() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickUpdate) bridge.handleClickUpdate('update', nodeDetails);
  }

  handleStart() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickStart) bridge.handleClickStart('start', nodeDetails);
  }

  handleStop() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickCloses) bridge.handleClickCloses('closes', nodeDetails);
  }

  handleDelete() {
    const bridge = this.context && this.context.bridge;
    const nodeDetails = this.getNodeDetails();
    this.props.onHideMenu();
    if (bridge && bridge.handleClickDelete) bridge.handleClickDelete('deleteApp', nodeDetails);
  }

  renderMenuItem(label, onClick, menuType = 'normal') {
    const isDelete = menuType === 'delete';
    const isCreate = menuType === 'create';
    const hoverColor = isDelete ? '#ff4d4f' : '#1890ff';
    const hoverBgStart = isDelete ? 'rgba(255, 77, 79, 0.12)' : 'rgba(24, 144, 255, 0.12)';
    const hoverBgEnd = isDelete ? 'rgba(255, 77, 79, 0.06)' : 'rgba(24, 144, 255, 0.06)';

    return (
      <div
        key={label}
        style={{
          padding: '16px 24px',
          cursor: 'pointer',
          borderBottom: isCreate ? '1px solid rgba(0,0,0,0.1)' : 'none',
          borderTop: isDelete ? '1px solid rgba(0,0,0,0.1)' : 'none',
          fontSize: '15px',
          color: isDelete ? '#ff4d4f' : '#262626',
          fontWeight: '500',
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          position: 'relative',
          letterSpacing: '0.3px'
        }}
        onMouseEnter={e => {
          e.currentTarget.style.background = `linear-gradient(135deg, ${hoverBgStart} 0%, ${hoverBgEnd} 100%)`;
          e.currentTarget.style.color = hoverColor;
          e.currentTarget.style.paddingLeft = '28px';
          e.currentTarget.style.borderLeft = `3px solid ${hoverColor}`;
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
          e.currentTarget.style.color = isDelete ? '#ff4d4f' : '#262626';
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
        onClick={onClick}
      >
        <i
          className={`menu-icon iconfont ${MENU_ICON_MAP[label] || 'icon-lianxian1'}`}
          style={{
            fontSize: '20px',
            transition: 'transform 0.3s ease',
            width: '24px',
            textAlign: 'center',
            color: isDelete ? '#ff4d4f' : 'inherit'
          }}
        />
        <span style={{ flex: 1 }}>{label}</span>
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
    );
  }

  render() {
    const { visible, position, nodeLabel } = this.props;
    if (!visible || !position) return null;

    const nodeDetails = this.getNodeDetails();
    if (!nodeDetails) return null;

    const appStatus = nodeDetails.rank;
    const isThirdParty = nodeDetails.cur_status;
    const isKubeblocks = nodeDetails.service_source;
    const menuItems = [];
    const isKubeblocksOrThirdParty = isKubeblocks === 'kubeblocks' || isThirdParty === 'third_party';

    if (isKubeblocksOrThirdParty) {
      if (appStatus === 'closed') {
        menuItems.push({ label: '启动组件', onClick: this.handleStart });
      } else if (appStatus !== 'undeploy') {
        menuItems.push({ label: '关闭组件', onClick: this.handleStop });
      }
      menuItems.push({ label: '删除组件', onClick: this.handleDelete });
    } else {
      menuItems.push({ label: '创建依赖', onClick: this.handleCreateEdge });
      menuItems.push({ label: '更新组件', onClick: this.handleUpdate });
      if (appStatus === 'closed') {
        menuItems.push({ label: '启动组件', onClick: this.handleStart });
      } else if (appStatus !== 'undeploy') {
        menuItems.push({ label: '关闭组件', onClick: this.handleStop });
      }
      if (appStatus !== 'undeploy') {
        menuItems.push({ label: 'web终端', onClick: this.handleTerminal });
      }
      menuItems.push({ label: '删除组件', onClick: this.handleDelete });
    }

    const menuWidth = 240;
    const menuHeight = 68 + menuItems.length * 57;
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
          <span style={{ flex: 1 }}>{nodeLabel}</span>
        </div>
        {menuItems.map(item => {
          let menuType = 'normal';
          if (item.label === '创建依赖') menuType = 'create';
          else if (item.label === '删除组件') menuType = 'delete';
          return this.renderMenuItem(item.label, item.onClick, menuType);
        })}
      </div>
    );
  }
}

export default connectTopology(
  state => {
    const menu = state.get('nodeContextMenu');
    return {
      visible: menu.get('visible'),
      nodeId: menu.get('nodeId'),
      nodeLabel: menu.get('nodeLabel'),
      position: menu.get('position'),
      nodes: state.get('nodes')
    };
  },
  {
    onHideMenu: hideNodeContextMenu,
    onStartEdgeCreate: startEdgeCreate
  }
)(NodeContextMenu);
