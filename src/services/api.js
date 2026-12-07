import { stringify } from 'qs';
import apiconfig from '../../config/api.config';
import request from '../utils/request';
import { buildAttemptHeaders } from '../utils/operationAttempt';
import app from '@/locales/en-US/app';
import { getTeamRegionOverview as getSharedTeamRegionOverview } from './team';
import { isSuccessfulPluginResponse, notifyEnterprisePluginsChanged } from '../utils/pluginInitialization';

// fetch Permissions
export async function getPermissions(body) {
  return request(`${apiconfig.baseUrl}/console/perms`, {
    method: 'get',
    params: {
      tenant_id: body.tenant_id
    }
  });
}

/*
  获取企业所有集群的每小时按需消费明细
 */
export async function getAllRegionFee(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/team/${body.team_name}/all-region-fee`,
    {
      method: 'get',
      params: {
        date: body.date
      }
    }
  );
}

/*
  获取企业下应用列表
 */
export async function fetchEnterpriseApps(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/apps`,
    {
      method: 'get',
      params: {
        page: body.page,
        page_size: body.page_size,
        name: body.name
      }
    }
  );
}

/*
  获取应用列表下组件
 */

export async function fetchAppComponents(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/apps/${body.app_id}/components`,
    {
      method: 'get',
      params: {
        page: body.page,
        page_size: body.page_size,
        name: body.name
      }
    }
  );
}

/*
  获取用户可加入团队列表
 */
export async function getUserCanJoinTeams(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterpriseID}/jointeams`,
    {
      method: 'get'
    }
  );
}

/*
  用户加入团队
 */
export async function joinTeam(body = {}) {
  return request(`${apiconfig.baseUrl}/console/user/applicants/join`, {
    method: 'post',
    data: {
      team_name: body.team_name
    }
  });
}

/*
  用户查询加入状态
 */
export async function getJoinTeam(body = {}) {
  return request(`${apiconfig.baseUrl}/console/user/applicants/join`, {
    method: 'get',
    params: {
      user_id: body.user_id
    }
  });
}

/*
  用户删除团队状态
 */
export async function deleteJoinTeam(body = {}) {
  return request(`${apiconfig.baseUrl}/console/user/applicants/join`, {
    method: 'delete',
    data: {
      user_id: body.user_id,
      is_pass: body.is_pass,
      team_name: body.team_name
    }
  });
}

/* 内部市场删除插件 */
export async function deleteMarketPlugin(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/market/plugins/uninstall-template`,
    {
      method: 'post',
      data: {
        plugin_id: body.plugin_id
      }
    }
  );
}

/* 云端同步插件 */
export async function syncCloudPlugin() {
  return request(`${apiconfig.baseUrl}/console/market/plugins/sync`, {
    method: 'post'
  });
}

/* 获取云端插件 */
export async function getCloudPlugin(body = {}) {
  return request(`${apiconfig.baseUrl}/console/market/plugins`, {
    method: 'get',
    params: {
      plugin_name: body.plugin_name,
      page: body.page,
      limit: body.limit
    }
  });
}

/*
  获取企业充值记录
 */
export async function getPayHistory(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/team/${body.team_name}/recharge-records`,
    {
      method: 'get',
      params: {
        start: body.start,
        end: body.end,
        page: body.page,
        page_size: body.page_size
      }
    }
  );
}

/* 完成发布 */
export async function complatePluginShare(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/plugin-share/${body.share_id}/complete`,
    {
      method: 'post',
      data: {
        plugin_key: body.plugin_key,
        version: body.version
      }
    }
  );
}

/* 同步插件模版 */
export async function syncMarketPluginTmp(body = {}) {
  return request(`${apiconfig.baseUrl}/console/market/plugins/sync-template`, {
    method: 'post',
    data: {
      plugin_key: body.plugin_key,
      version: body.version
    }
  });
}

/* 同步云市插件 */
export async function syncMarketPlugins() {
  return request(`${apiconfig.baseUrl}/console/market/plugins/sync`, {
    method: 'post'
  });
}

/* 获取内部市场插件 */
export async function getMarketPlugins(body = {}) {
  return request(`${apiconfig.baseUrl}/console/plugins`, {
    method: 'get',
    params: {
      plugin_name: body.plugin_name,
      page: body.page,
      limit: body.limit
    }
  });
}

/*
  初始化一个团队
*/
export async function InitTeam(body = {}) {
  return request(`${apiconfig.baseUrl}/console/teams/init`, {
    method: 'post',
    data: body
  });
}

/* 获取某个集群的资源详情 */
export async function getRegionSource(body = {}) {
  return request(`${apiconfig.baseUrl}/console/enterprise/region/resource`, {
    method: 'get',
    params: {
      team_name: body.team_name,
      region: body.region
    }
  });
}
/* 获取团队应用模块 */
export async function getTeamAppList(body = {}, handleError) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/apps`, {
    method: 'get',
    handleError,
    params: {
      page: body.page,
      page_size: body.page_size,
      query: body.query,
      sort: body.sort
    }
  });
}

export async function getConfigurationList(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/configgroups`,
    {
      method: 'get',
      params: {
        page: body.page,
        page_size: body.page_size,
        query: body.query
      }
    }
  );
}

export async function getConfigurationDetails(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/configgroups/${body.name}`,
    {
      method: 'get'
    }
  );
}

export async function addConfiguration(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/configgroups`,
    {
      method: 'post',
      data: body
    }
  );
}

export async function editConfiguration(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/configgroups/${body.name}`,
    {
      method: 'put',
      data: {
        page: 1,
        page_size: 10,
        query: body.query,
        enable: body.enable,
        config_items: body.config_items,
        service_ids: body.service_ids,
        deploy_status: body.deploy_status
      }
    }
  );
}

export async function deleteConfiguration(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/configgroups/${body.name}`,
    {
      method: 'DELETE',
      data: {
        page: body.page,
        page_size: body.page_size,
        query: body.query
      }
    }
  );
}

/* 获取团队应用模块 */
export async function getGuideState(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/base-guidance`,
    {
      method: 'get'
    }
  );
}

/* 获取热门域名访问模块 */
export async function getDomainName(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/sort_domain/query?repo=${body.id}`,
    {
      method: 'get',
      params: {
        // query:`sort_desc(sum( ceil(increase(gateway_requests[1h]))) by (host))`,
        // query:`sort_desc(sum( ceil(increase(gateway_requests{namespace=”765738e17a294a74a704e381e018de80”}[1h]))) by (service))`,
        // query:`sort_desc(sum(ceil(increase(app_request{tenant_id=”765738e17a294a74a704e381e018de80”,method=”total”}[1h])))by (service_id))`,
        end: body.end || new Date().getTime() / 1000,
        start: body.start,
        step: body.step,
        page: body.page,
        page_size: body.page_size
      },
      handleError
    }
  );
}

/* 获取热门服务访问模块 */
export async function getService(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/sort_service/query`,
    {
      method: 'get',
      params: {
        // query:`sort_desc(sum(ceil(increase(app_request{method="total"}[1h])))by (service_id))`,
        // query: `sort_desc(sum( ceil(increase(gateway_requests[1h]))) by (service))`,
        page: body.page,
        page_size: body.page_size
      }
    }
  );
}
// https://console.goodrain.com/console/teams/23ehgni5/apps/gr3698ab/monitor/query_range?query=sum(ceil(increase(app_request%7Bservice_id%3D%22dde947ccc8cc6fe46c734dddd13698ab%22,method%3D%22total%22%7D[1m])%2F12))
/*
   获取应用吞吐率监控数据(一段时间内数据)
*/
export async function getDomainTime(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/query_range/query`,
    {
      method: 'get',
      showMessage: false,
      params: {
        query: `ceil(sum(increase(gateway_requests{namespace=”${body.tenant_id}”}[1h])))`
      }
    }
  );
}

/* 查询当前组下的云市应用 */
export async function getApplication(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/apps`,
    {
      method: 'get'
    }
  );
}
/* 基于记录重新部署 */
export async function getAppRedeploy(body = {}, handleError, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-records/${body.record_id}/deploy`,
    {
      method: 'post',
      handleError,
      headers: buildAttemptHeaders((telemetryOptions || {}).attemptId)
    }
  );
}

export async function getHelmApplication(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/proxy/enterprise-server/api/v1/enterprises/${body.enterprise_id}/appstores/${body.appStoreName}/apps/${body.app_name}`,
    {
      method: 'get',
      handleError
    }
  );
}

/* 获取企业详情 */
export async function getCompanyInfo(body = {}) {
  return request(`${apiconfig.baseUrl}/console/enterprise/account`, {
    method: 'get',
    params: {
      team_name: body.team_name
    }
  });
}

/* 获取某集群下某一天的资源费用数据 */
export async function getRegionOneDayMoney(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/team/${body.team_name}/fee`,
    {
      method: 'get',
      params: {
        date: body.date,
        region: body.region
      }
    }
  );
}

/* 认证企业 */
export async function authEnterprise(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/active/optimiz`,
    {
      method: 'post',
      handleError,
      data: {
        market_info: body.market_info.replace(/\s+/g, '')
      }
    }
  );
}

/* 获取当前团队的企业ID */
export async function getTeamOverview(body = {}, handleError, options) {
  return options
    ? getSharedTeamRegionOverview(body, handleError, options)
    : getSharedTeamRegionOverview(body, handleError);
}

/* 创建升级任务 */
export async function postUpdatedTasks(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-records/${body.upgrade_record_id}/upgrade`,
    {
      method: 'post',
      data: {
        upgrade_record_id: body.upgrade_record_id,
        group_key: body.group_key,
        version: body.version,
        services: body.services,
        upgrade_group_id: body.upgrade_group_id
      },
      handleError
    }
  );
}

/* 查询某云市应用的更新版本 */

export async function getUpdatedVersion(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-versions`,
    {
      method: 'get',
      params: {
        group_key: body.group_key,
        upgrade_group_id: body.upgrade_group_id
      }
    }
  );
}

/* 查询某云市应用下服务的更新信息 */

export async function getUpdatedInfo(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-info`,
    {
      method: 'get',
      params: {
        group_key: body.app_model_key,
        version: body.version,
        market_name: body.marketName,
        upgrade_group_id: body.upgradeGroupID
      },
      handleError
    }
  );
}

/* 查询某应用的更新记录列表 */

export async function getUpdateRecordsList(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-records`,
    {
      method: 'get',
      params: {
        group_key: body.group_key ? body.group_key : null,
        version: body.version ? body.version : null,
        page: body.page ? body.page : '',
        page_size: body.pageSize ? body.pageSize : '',
        status__gt: body.status__gt ? body.status__gt : 1
      }
    }
  );
}

export async function getAppVersionOverview(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions/overview`,
    {
      method: 'get',
      showLoading: false,
      showMessage: false,
      shouldApply: body.shouldApply,
      handleError: error => Promise.reject(error)
    }
  );
}

export async function getAppVersionSnapshots(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions`,
    {
      method: 'get',
      params: { page: body.page || 1, page_size: body.page_size || 10 },
      showLoading: false,
      showMessage: false,
      shouldApply: body.shouldApply,
      handleError: error => Promise.reject(error)
    }
  );
}

export async function createAppVersionSnapshot(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions`,
    {
      method: 'post',
      noModels: true,
      data: {
        version: body.version || '',
        version_alias: body.version_alias || '',
        app_version_info: body.app_version_info || '',
        share_service_list: body.share_service_list || [],
        share_plugin_list: body.share_plugin_list || [],
        share_k8s_resources: body.share_k8s_resources || []
      }
    }
  );
}

export async function getAppVersionSnapshotDetail(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions/${body.version_id}`,
    {
      method: 'get',
      showLoading: false,
      showMessage: false,
      shouldApply: body.shouldApply,
      handleError: error => Promise.reject(error)
    }
  );
}

export async function deleteAppVersionSnapshot(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions/${body.version_id}`,
    {
      method: 'delete'
    }
  );
}

export async function rollbackAppVersionSnapshot(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-versions/${body.version_id}/rollback`,
    {
      method: 'post'
    }
  );
}

export async function getAppVersionRollbackRecords(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-version-rollback-records`,
    {
      method: 'get'
    }
  );
}

export async function getAppVersionRollbackRecordDetail(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-version-rollback-records/${body.record_id}`,
    {
      method: 'get'
    }
  );
}

export async function deleteAppVersionRollbackRecord(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/app-version-rollback-records/${body.record_id}`,
    {
      method: 'delete'
    }
  );
}

export async function getUpgradeRecordsHelmList(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/releases`,
    {
      method: 'get'
    }
  );
}

/* 查询某应用的更新记录列表 */

export async function getUpdateRecordsInfo(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-records/${body.record_id}`,
    {
      method: 'get',
      handleError,
      params: {
        record_id: body.record_id
      }
    }
  );
}

/* 查询某应用的更新记录列表 */
export async function getUpdateRollback(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/upgrade-records/${body.record_id}/rollback`,
    {
      method: 'post',
      data: {
        service_ids: body.service_ids
      },
      handleError
    }
  );
}

/* 从云市同步应用的详细模板 */
export async function getVersion(body = {}) {
  return request(`${apiconfig.baseUrl}/console/app_market/version`, {
    method: 'get',
    params: {
      app_name: body.app_name,
      version: body.version,
      group_key: body.group_key
    }
  });
}

/* 卸载云市已下载的应用 */
export async function deleteAppModel(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/app-model/${body.app_id}`,
    {
      method: 'DELETE'
    }
  );
}

/* 从云市同步应用的详细模板 */
export async function syncMarketAppDetail(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/cloud/app-models/download`,
    {
      method: 'post',
      data: body.body
    }
  );
}

/* 查询所有同步的应用 */
export async function getMarketApp(body = {}) {
  return request(`${apiconfig.baseUrl}/console/app_market/all`, {
    method: 'get',
    params: {
      app_name: body.app_name,
      page: body.page,
      page_size: body.pageSize,
      is_complete: body.is_complete
    }
  });
}

/*
  从好雨云市同步应用
*/
export async function syncMarketApp(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/all_apps`,
    {
      method: 'get'
    }
  );
}

/*
   获取云帮的公共信息、配置信息
*/
export function getRainbondInfo(handleError) {
  //
  return request(`${apiconfig.baseUrl}/console/config/info`, {
    passAuthorization: false,
    handleError
  });
}
/*
   获取云帮的公共报警信息
*/
export function getRainbondAlert(params, handleError) {
  return request(`${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/alerts`, {
    method: 'get',
    handleError
  });
}

/*
   绑定github
*/
export async function bindGithub(body = {}) {
  return request(`${apiconfig.baseUrl}/console/github/callback`, {
    method: 'post',
    data: {
      code: body.code,
      state: body.state
    }
  });
}

/*
  获取github授权地址
*/

/* 判断是否是公有云云帮 */
export async function isPubCloud() {
  return request(`${apiconfig.baseUrl}/console/checksource`);
}

// 获取全部数据中心
export function getAllRegion(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/regions`,
    {
      method: 'get',
      noModels: true,
      params: {
        status: param.status
      }
    }
  );
}

export async function queryProjectNotice() {
  return request('/api/project/notice');
}

export async function queryActivities() {
  return request('/api/activities');
}

export async function queryRule(params) {
  return request(`/api/rule?${stringify(params)}`);
}

export async function removeRule(params) {
  return request('/api/rule', {
    method: 'POST',
    body: {
      ...params,
      method: 'delete'
    }
  });
}

export async function addRule(params) {
  return request('/api/rule', {
    method: 'POST',
    body: {
      ...params,
      method: 'post'
    }
  });
}

export async function fakeSubmitForm(params) {
  return request('/api/forms', {
    method: 'POST',
    body: params
  });
}

export async function fakeChartData() {
  return request('/api/fake_chart_data');
}

export async function queryTags() {
  return request('/api/tags');
}

export async function queryBasicProfile() {
  return request('/api/profile/basic');
}

export async function queryAdvancedProfile() {
  return request('/api/profile/advanced');
}

export async function queryFakeList(params) {
  return request(`/api/fake_list?${stringify(params)}`);
}

export async function fakeAccountLogin(params) {
  return request('/api/login/account', {
    method: 'POST',
    body: params
  });
}

export async function fakeRegister(params) {
  return request('/api/register', {
    method: 'POST',
    body: params
  });
}

export async function queryNotices() {
  return request('/api/notices');
}

/* 查询用户站内信 */
export async function getuserMessage(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/message`,
    {
      method: 'get',
      params: {
        page_num: body.page_num,
        page_size: body.page_size,
        msg_type: body.msg_type,
        is_read: body.is_read
      }
    }
  );
}

/* 消息标记为已读未读 */
export async function putMsgAction(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/message`,
    {
      method: 'put',
      data: {
        action: body.action,
        msg_ids: body.msg_ids
      }
    }
  );
}

/* 删除站内信 */
export async function deleteMsg(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/message`,
    {
      method: 'delete',
      data: {
        msg_ids: body.msg_ids
      }
    }
  );
}

/* 资源价格计算 */
export async function resPrice(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/regions/${body.region_name}/res-price`,
    {
      method: 'post',
      data: {
        team_name: body.team_name,
        region_name: body.region_name,
        memory: body.memory,
        disk: body.disk,
        rent_time: body.rent_time
      }
    }
  );
}

/* 资源购买 */
export async function buyPurchase(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/regions/${body.region_name}/purchase`,
    {
      method: 'post',
      data: {
        team_name: body.team_name,
        region_name: body.region_name,
        memory: body.memory,
        disk: body.disk,
        rent_time: body.rent_time
      }
    }
  );
}

/* 查询企业信息 */
export async function fetchEnterpriseInfo(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/info`,
    {
      method: 'get'
    }
  );
}

export async function setNewbieGuide(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/info?key=NEWBIE_GUIDE`,
    {
      method: 'put',
      data: body.data
    }
  );
}
export async function getCreateAppTeams(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/create-app-teams`,
    {
      method: 'get',
      params: {
        name: param.name
      }
    }
  );
}

/* save log */
export async function saveLog(body = {}) {
  return request(`${apiconfig.baseUrl}/console/errlog`, {
    method: 'post',
    data: body
  });
}
/* 查询企业下所有团队 */
export async function fetchEnterpriseTeams(param, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/teams`,
    {
      method: 'get',
      params: {
        page: param.page,
        page_size: param.page_size,
        name: param.name
      },
      handleError
    }
  );
}

/* 获取企业管理员列表 */
export async function fetchEnterpriseAdmin(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/admin/user`,
    {
      method: 'get'
    }
  );
}
export async function getEnterpriseRoles(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/admin/roles`,
    {
      method: 'get'
    }
  );
}
/* 设置签发证书类型功能 */
export async function setBasicInformation(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/configs`,
    {
      method: 'put',
      data: body
    }
  );
}
/* 获取企业用户列表 */
export async function fetchEnterpriseUsers(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/users`,
    {
      method: 'get',
      params: {
        page: param.page,
        page_size: param.page_size,
        query: param.name
      }
    }
  );
}

/* 添加企业管理员 */
export async function addEnterpriseAdminTeams(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/admin/user`,
    {
      method: 'post',
      data: {
        user_id: param.user_id,
        roles: param.roles
      }
    }
  );
}

export async function upDataEnterpriseAdminTeams(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/admin/user/${body.user_id}`,
    {
      method: 'put',
      data: body
    }
  );
}
/* 删除 企业管理员 */

export async function deleteEnterpriseAdmin(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/admin/user/${param.user_id}`,
    {
      method: 'delete'
    }
  );
}

/* 获取当前用户团队列表（搜索） */
export async function fetchMyTeams(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/myteams`,
    {
      method: 'get',
      params: {
        page: param.page,
        page_size: param.page_size,
        name: param.name
      }
    }
  );
}
/* 获取当前用户团队列表下所有动态 */
export async function fetchMyTeamsDynamic(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/my_events`,
    {
      method: 'get',
      params: {
        page: param.page,
        page_size: param.page_size,
        region_names: param.region_names
      }
    }
  );
}

export async function fetchUserTeams(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/user/${param.user_id}/teams`,
    {
      method: 'get',
      params: {
        page: param.page,
        page_size: param.page_size,
        name: param.name
      }
    }
  );
}

/* 查询企业列表 */
export async function fetchEnterpriseList(handleError) {
  return request(`${apiconfig.baseUrl}/console/enterprises`, {
    method: 'get',
    handleError
  });
}
export async function fetchNewbieGuideConfig(handleError) {
  return request(`${apiconfig.baseUrl}/console/custom_configs`, {
    method: 'get',
    handleError
  });
}
export async function putNewbieGuideConfig(body, handleError) {
  return request(`${apiconfig.baseUrl}/console/custom_configs`, {
    method: 'put',
    data: body.arr,
    handleError
  });
}

/* 查询企业下组件 应用下信息 */
export async function fetchOverviewApp(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/overview/app`,
    {
      method: 'get'
    }
  );
}

/* 查询企业下的组件 团队 用户数量 */
export async function fetchOverview(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/overview`,
    {
      method: 'get'
    }
  );
}

/* 查询企业下团队信息 */
export async function fetchOverviewTeam(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/overview/team`,
    {
      method: 'get'
    }
  );
}

/* 查询企业下监控 */
export async function fetchOverviewMonitor(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/monitor`,
    {
      method: 'get'
    }
  );
}

/* 平台总览：数据库快速摘要 */
export async function fetchPlatformOverviewShell(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterpriseId}/platform-overview`,
    {
      method: 'get',
      showLoading: false,
      showMessage: false,
      noModels: true
    }
  );
}

/* 平台总览：多集群运行态 */
export async function fetchPlatformOverviewRuntime(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterpriseId}/platform-overview/runtime`,
    {
      method: 'get',
      showLoading: false,
      showMessage: false,
      noModels: true
    }
  );
}

/* 平台总览：当前集群快照 */
export async function fetchPlatformClusterOverview(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterpriseId}/regions/${encodeURIComponent(
      body.regionName
    )}/platform-overview`,
    {
      method: 'get',
      showLoading: false,
      showMessage: false,
      noModels: true
    }
  );
}

/* 平台总览：服务端白名单监控趋势 */
export async function fetchPlatformOverviewMetrics(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterpriseId}/regions/${encodeURIComponent(
      body.regionName
    )}/platform-overview/metrics`,
    {
      method: 'get',
      params: {
        metric: body.metric,
        range: body.range
      },
      showLoading: false,
      showMessage: false,
      noModels: true
    }
  );
}

/* 设置注册功能 */
export async function setRegist(body = {}) {
  return request(`${apiconfig.baseUrl}/console/enterprise/registerstatus`, {
    method: 'put',
    data: { is_regist: body.isRegist }
  });
}

/* 设置签发证书类型功能 */
export async function setCertificateType(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/info?key=auto_ssl`,
    {
      method: 'put',
      data: body
    }
  );
}

/* 设置注册功能 */
export async function getRegist() {
  return request(`${apiconfig.baseUrl}/console/enterprise/registerstatus`, {
    method: 'get'
  });
}

/* 获取oath信息 */
export async function queryOauthInfo(body) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/oauth/oauth-services`,
    {
      method: 'get',
      params: {
        system: body.system
      }
    }
  );
}

/** 创建Oauth 2.0 */
export async function toCreatOauth(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/oauth/oauth-services`,
    {
      method: 'post',
      data: {
        oauth_services: params.arr
      }
    }
  );
}

/** 修改Oauth 2.0 */
export async function toEditOauth(params) {
  return request(`${apiconfig.baseUrl}/console/oauth/oauth-config`, {
    method: 'put',
    data: {
      oauth_services: params.arr
    }
  });
}
/** 修改镜像仓库信息 */
export async function toEditImageHub(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/appstoreimagehub`,
    {
      method: 'put',
      data: {
        enable: params.enable,
        hub_url: params.hub_url || '',
        namespace: params.namespace || '',
        hub_user: params.hub_user || '',
        hub_password: params.hub_password || ''
      }
    }
  );
}
/** 修改云端对象存储信息 */
export async function editCloudStorage(params) {
  return request(
    `${apiconfig.baseUrl}/console/config/oss`,
    {
      method: 'put',
      data: {
        oss_access_key: params.oss_access_key,
        oss_access_key_secret: params.oss_access_key_secret,
        oss_endpoint: params.oss_endpoint,
        oss_bucket: params.oss_bucket,
        enable: params.enable
      }
    }
  );
}
/** 获取云端对象存储信息 */
export async function fetchCloudStorage() {
  return request(
    `${apiconfig.baseUrl}/console/config/oss`,
    {
      method: 'get',
      params: {}
    }
  );
}

/** 修改云端备份配置 */
export async function toEditCloudBackup(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/objectstorage`,
    {
      method: 'put',
      data: {
        enable: params.enable,
        provider: params.provider || '',
        endpoint: params.endpoint || '',
        bucket_name: params.bucket_name || '',
        access_key: params.access_key || '',
        secret_key: params.secret_key || ''
      }
    }
  );
}
/* 删除 oath信息 */

export async function deleteOauth(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/oauth-services/${body.service_id}`,
    {
      method: 'delete',
      data: {
        service_id: body.service_id
      }
    }
  );
}

/** 获取代码仓库信息 */
export async function queryCodeWarehouseInfo(params) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/service/${params.oauth_service_id}/user/repositories`,
    {
      method: 'get',
      params: {
        page: params.page || 1,
        search: params.search || null
      }
    }
  );
}
/** 获取类型 */
export async function queryCodeWarehouseType(params) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/service/${params.oauth_service_id}/user/repository/branches`,
    {
      method: 'get',
      params: {
        type: params.type || 'tags',
        full_name: params.full_name
      }
    }
  );
}

/** 第三方oauth认证信息 */
export async function queryThirdInfo(params) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/service/${params.oauth_service_id}/user/repository/${params.full_name}`,
    {
      method: 'get'
    }
  );
}

/** 代码检测 */
export async function queryTestCode(params) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/service/${params.oauth_service_id}/user/repository/code_detection`,
    {
      method: 'post',
      data: {
        region_name: params.region_name,
        tenant_name: params.tenant_name,
        project_url: params.project_url,
        version: params.version
      }
    }
  );
}

/** 代码检测结果 */
export async function queryDetectionTestCode(params) {
  return request(
    `${apiconfig.baseUrl}/console/oauth/service/${params.oauth_service_id}/user/repository/code_detection`,
    {
      method: 'get',
      params: {
        region: params.region,
        tenant_name: params.tenant_name,
        check_uuid: params.check_uuid
      }
    }
  );
}

/** 创建第三方认证组件 */
export async function toCeateSourceCode(params) {
  return request(`${apiconfig.baseUrl}/console/apps/source_code`, {
    method: 'post',
    data: {
      code_from: params.code_from,
      oauth_service_id: params.oauth_service_id,
      group_name: params.group_name,
      project: params.project,
      branche: params.branche,
      tag: params.tag,
      code_type: params.code_type,
      project_url: params.project_url,
      oauth_type: params.oauth_type,
      group_id: params.group_id,
      service_cname: params.service_cname,
      is_auto_construct: params.is_auto_construct
    }
  });
}

/** 创建用户 */
export async function toCreatUser(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/users`,
    {
      method: 'post',
      handleError,
      data: {
        tenant_name: params.tenant_name,
        user_name: params.user_name,
        phone: params.phone,
        real_name: params.real_name,
        email: params.email,
        password: params.password,
        re_password: params.password,
        role_ids: params.role_ids
      }
    }
  );
}

/** 编辑用户 */
export async function upEnterpriseUsers(params = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/user/${params.user_id}`,
    {
      method: 'PUT',
      data: {
        real_name: params.real_name,
        tenant_name: params.tenant_name,
        user_name: params.user_name,
        phone: params.phone,
        email: params.email,
        password: params.password,
        re_password: params.password,
        role_ids: params.role_ids
      },
      handleError
    }
  );
}

/** 删除用户 */
export async function deleteEnterpriseUsers(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/user/${params.user_id}`,
    {
      method: 'DELETE',
      data: {
        default_owner_id: params.default_owner_id,
        owner_overrides: params.owner_overrides,
        ownership_version: params.ownership_version
      },
      handleError,
      showMessage: !handleError
    }
  );
}

/** 构建拓扑图 */
export async function toBuildShape(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.tenantName}/groups/${params.group_id}/common_operation `,
    {
      method: 'post',
      data: {
        tenantName: params.tenantName,
        group_id: params.group_id,
        action: params.action
      },
      handleError
    }
  );
}

/** 获取所有的拓扑图 */
export async function toQueryTopology(params) {
  const { team_name: teamName, groupId, region_name: regionName } = params;
  return request(
    `${apiconfig.baseUrl}/console/teams/${teamName}/regions/${regionName}/topological?group_id=${groupId}`,
    {
      method: 'get'
    }
  );
}

/** 获取所有可访问的link */
export async function toQueryLinks(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/group/service/visit?service_alias=${params.service_alias}`,
    {
      method: 'get',
      handleError
    }
  );
}

export async function toSearchTenant(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.eid}/teams`,
    {
      method: 'get',
      params: {
        name: params.tenant,
        page_num: params.page_num || 1,
        page_size: params.page_size || 1000
      }
    }
  );
}

/** 应用报警信息 */
export async function fetchAppAlertInfo(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/service_alarm`,
    {
      method: 'get',
      handleError
    }
  );
}

// 创建shell-pod
export async function createShellPod(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/shell-pod`,
    {
      method: 'post',
      data: {
        region_name: params.region_name
      }
    }
  );
}
// 删除shell-pod
export async function deleteShellPod(params) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/shell-pod`,
    {
      method: 'DELETE',
      data: {
        region_name: params.region_name,
        pod_name: params.pod_name
      }
    }
  );
}
// 获取插件
// options 透传给 request（如 showMessage / showLoading），默认为空以保持既有调用方行为不变；
// AI 助手更新检测以静默模式调用该接口（showMessage: false, showLoading: false）。
export async function getEnterprisePluginList(body, handleError, options = {}) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/platform-plugins`,
    {
      method: 'get',
      handleError,
      ...options
    }
  );
}
// 获取插件
export async function getPluginList(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/plugins`,
    {
      method: 'get',
      handleError
    }
  );
}
// 安装插件
export async function installPlugin(body, handleError) {
  const enterpriseId = body.enterprise_id;
  const regionName = body.region_name;
  const response = await request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/platform-plugins/${body.plugin_id}/install`,
    {
      method: 'post',
      handleError
    }
  );
  if (response && response.status_code === 200 && isSuccessfulPluginResponse(response, false)) {
    notifyEnterprisePluginsChanged({ enterpriseId, regionName });
  }
  return response;
}
// 获取能力列表
export async function getAbilitiesList(body) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/abilities`,
    {
      method: 'get',
    }
  );
}
// 能力编辑
export async function abilitiesEdit(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/abilities/${body.ability_id}`,
    {
      method: 'put',
      data: {
        object: body.data
      },
      handleError
    }
  );
}
// 获取能力详情
export async function abilitiesDetail(body) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_name}/abilities/${body.ability_id}`,
    {
      method: 'get',
    }
  );
}
// dind 初始化集群
export async function fetchInitCluster(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/init`,
    {
      method: 'post',
      handleError
    }
  );
}
// 获取报警开关信息
export async function fetchAlarmSwitch(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/monitor_alarm`,
    {
      method: 'get',
      handleError
    }
  );
}
// 修改报警开关信息
export async function updateAlarmSwitch(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/monitor_alarm`,
    {
      method: 'put',
      data: {
        is_alarm: body.is_alarm
      },
      handleError
    }
  );
}
// 获取企业下下所有团队的英文名称
// 1. /console/enterprise/e18af629c408acc7b54de97424f4447b/team_names
export async function fetchTeamNames(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.eid}/team_names`,
    {
      method: 'get',
      handleError
    }
  );
}

// 获取平台镜像仓库数据
export async function fetchPlatformImageHub(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/hub/registry`,
    {
      method: 'get',
      handleError
    }
  );
}

// 添加平台镜像仓库数据
export async function addPlatformImageHub(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/hub/registry`,
    {
      method: 'post',
      data: {
        secret_id: body.secret_id,
        domain: body.domain,
        access_key: body.access_key,
        access_secret: body.access_secret,
        username: body.username,
        password: body.password,
        hub_type: body.hub_type
      },
      handleError
    }
  );
}

// 修改平台镜像仓库数据
export async function updatePlatformImageHub(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/hub/registry?secret_id=${body.secret_id}`,
    {
      method: 'put',
      data: {
        domain: body.domain,
        access_key: body.access_key,
        access_secret: body.access_secret,
        username: body.username,
        password: body.password,
        hub_type: body.hub_type
      },
      handleError
    }
  );
}

// 删除平台镜像仓库数据
export async function deletePlatformImageHub(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/hub/registry`,
    {
      method: 'delete',
      params: {
        secret_id: body.secret_id
      },
      handleError
    }
  );
}

// 获取企业全局镜像仓库数据
export async function fetchEnterpriseImageHub(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/hub/registry`,
    {
      method: 'get',
      handleError
    }
  );
}

// 添加企业全局镜像仓库数据
export async function addEnterpriseImageHub(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/hub/registry`,
    {
      method: 'post',
      data: {
        secret_id: body.secret_id,
        domain: body.domain,
        access_key: body.access_key,
        access_secret: body.access_secret,
        username: body.username,
        password: body.password,
        hub_type: body.hub_type
      },
      handleError
    }
  );
}

// 修改企业全局镜像仓库数据
export async function updateEnterpriseImageHub(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/hub/registry/${body.secret_id}`,
    {
      method: 'put',
      data: {
        domain: body.domain,
        access_key: body.access_key,
        access_secret: body.access_secret,
        username: body.username,
        password: body.password,
        hub_type: body.hub_type
      },
      handleError
    }
  );
}

// 删除企业全局镜像仓库数据
export async function deleteEnterpriseImageHub(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/hub/registry/${body.secret_id}`,
    {
      method: 'delete',
      handleError
    }
  );
}

// 检查仓库链接状态
export async function checkHubLink(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/v2/proxy-pass/registry/check?region_name=${body.regionName}`,
    {
      method: 'post',
      data: {
        domain: body.domain,
        username: body.username,
        password: body.password,
      },
      handleError
    }
  );
}
// 获取所有主机版本数据
export async function fetchAllVersion(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/update/versions`,
    {
      method: 'get',
      handleError
    }
  );
}
// 获取某个主机版本详情
export async function fetchVersionDetails(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/update/versions/${body.version}`,
    {
      method: 'get',
      handleError
    }
  );
}
// 获取某个主机版本data
export async function fetchVersionData(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/update/versions/${body.version}/images`,
    {
      method: 'get',
      handleError
    }
  );
}

// 更新某个主机版本
export async function updateVersion(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/update`,
    {
      method: 'post',
      data: JSON.stringify(body.value),
      handleError
    }
  );
}

// 获取集群下的语言版本信息
export async function fetchLanguageVersion(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/regions/${params.region_id}/lang_version`,
    {
      method: 'get',
      params: params.data,
      handleError
    }
  );
}
// 设为默认
export async function editLanguageDefault(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_id}/lang_version`,
    {
      method: 'put',
      data: body.data,
      handleError
    },
  );
}
// 上传语言包版本
export async function uploadLanguageFile(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_id}/lang_version`,
    {
      method: 'post',
      data: body.data,
      handleError
    }
  );
}
// 删除语言包版本
export async function deleteLanguageFile(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${body.enterprise_id}/regions/${body.region_id}/lang_version`,
    {
      method: 'delete',
      data: body.data,
      handleError
    }
  );
}
// 插件启用与禁用
export async function editPluginsStatus(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/regions/${body.region_name}/plugins/${body.plugin_name}/status`,
    {
      method: 'post',
      data: {
        action: body.action
      },
      handleError
    }
  );
}
// 平台更新状态查询
export async function updatePlatform(params, handleError) {
  return request(
    `${apiconfig.baseUrl}console/update/regions/${params.region_name}/status`,
    {
      method: 'get',
      handleError
    }
  );
}
// 获取超分数据
// /console/over_score
export async function fetchOverScore(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/over_score`,
    {
      method: 'get',
      handleError
    }
  );
}
// 更新超分数据
export async function updateOverScore(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/over_score`,
    {
      method: 'put',
      data: params,
      handleError
    }
  );
}
// 获取定价配置
export async function getPricingConfig() {
  return request(
    `${apiconfig.baseUrl}/api/v1/pricing`,
    {
      method: 'get'
    }
  );
}

// 获取定价配置
export async function getUserBalance() {
  return request(
    `${apiconfig.baseUrl}/api/v1/user/account/financial`,
    {
      method: 'get'
    }
  );
}
// 获取团队详情
export async function fetchTeamDetails(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/users/team_details`,
    {
      method: 'get',
      handleError
    }
  );
}

// 同步数据
export async function syncData(data, handleError) {
  return request(
    `${apiconfig.baseUrl}/api/v1/user/sync/data`,
    {
      method: 'post',
      data: JSON.stringify(data),
      handleError
    }
  );
}

// 获取存储真实占用量
export async function fetchStorageUsed(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/storage_statistics`,
    {
      method: 'get',
      params: {
        tenant_id: params.tenant_id,
        app_id: params.app_id,
        service_id: params.service_id,
        region_name: params.region_name
      },
      handleError
    }
  );
}

// 获取短信配置
export async function getSmsConfig(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprises/${params.enterprise_id}/sms-config`,
    {
      method: 'get',
      handleError
    }
  );
}

// 更新短信配置
export async function updateSmsConfig(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprises/${params.enterprise_id}/sms-config`,
    {
      method: 'put',
      data: {
        sms_config: params.sms_config,
      },
      handleError
    }
  );
}

// 获取集群实际使用量
export async function fetchClusterUsed(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/monitor/query`,
    {
      method: 'get',
      params: {
        query: params.query,
        region_name: params.regionName,
      },
      handleError
    }
  );
}

// 获取新手引导配置
export async function fetchUserNewbieGuideConfig(handleError) {
  return request(`${apiconfig.baseUrl}/console/users/custom_configs`, {
    method: 'get',
    handleError
  });
}

// 更新新手引导配置
export async function putUserNewbieGuideConfig(body, handleError) {
  return request(`${apiconfig.baseUrl}/console/users/custom_configs`, {
    method: 'put',
    data: body.arr,
    handleError
  });
}

export async function fetchLoginLogs(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/login-events`,
    {
      method: 'get',
      params: param
    }
  );
}

export async function fetchOperationLogs(param) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${param.enterprise_id}/operation-logs`,
    {
      method: 'get',
      params: {
        operation_type: param.operation_type,
        page: param.page,
        page_size: param.page_size,
        username: param.name,
        start_time: param.start_time,
        end_time: param.end_time,
        query: param.query
      }
    }
  );
}

export async function fetchUserSource(params) {
  return request(`${apiconfig.baseUrl}/console/user_source`, {
    method: 'get',
    params: {
      content: params.content
    }
  });
}

// 获取 CNB 构建支持的框架列表
export async function fetchCNBFrameworks(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/regions/${params.region_id}/cnb/frameworks`,
    {
      method: 'get',
      params: { lang: params.lang || 'nodejs' },
      handleError
    }
  );
}
