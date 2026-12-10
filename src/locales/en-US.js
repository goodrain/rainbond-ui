import agentExecution from './en-US/agentExecution';
import offlineUpgrade from './en-US/offlineUpgrade';
//英文入口文件

import globalHeader from './en-US/globalHeader';
import menu from './en-US/menu';
import settings from './en-US/settings';
import sidecar from './en-US/sidecar';
import app from './en-US/app';
import team from './en-US/team';
import enterprise from "./en-US/enterprise"
import common from './en-US/common';
import component from './en-US/component';
import global from './en-US/global';
import error from './en-US/error';
import ApplicationState from "./en-US/ApplicationState"
import utils from './en-US/utils'
import login from './en-US/login'
import versionUpdata from './en-US/versionUpdata'
import explore from './en-US/explore'
import resource from './en-US/resource'
import cliAuth from './en-US/cliAuth'
import deviceAuthorization from './en-US/deviceAuthorization'

import workspace from './en-US/workspace';

import delivery from './en-US/delivery';

import workflow from './en-US/workflow';
import vmCreation from './en-US/vmCreation';
import userDeletion from './en-US/userDeletion';
export default {
  ...agentExecution,
  ...offlineUpgrade,
  ...workflow,
  ...delivery,
  ...workspace,
  ...vmCreation,
  ...userDeletion,
  'navBar.lang': 'lang',
  'layout.user.link.help': 'help',
  'layout.user.link.privacy': 'privacy',
  'layout.user.link.terms': 'terms',
  'add.success': 'add success',
  'get.success': 'get success',
  'open.success': 'open success',
  ...globalHeader,
  ...menu,
  ...settings,
  ...sidecar,
  ...app,
  ...team,
  ...component,
  ...enterprise,
  ...common,
  ...global,
  ...ApplicationState,
  ...error,
  ...utils,
  ...login,
  ...versionUpdata,
  ...explore,
  ...resource,
  ...cliAuth,
  ...deviceAuthorization
};
