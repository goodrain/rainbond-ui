/* eslint-disable no-undef */
import apiconfig from '../../config/api.config';
import request from '../utils/request';

const teamRegionOverviewRequests = {};

// edit role
export async function editRole(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/roles/${body.role_id}`,
    {
      method: 'put',
      data: {
        name: body.name
      }
    }
  );
}

// putRolePermissions
export async function putRolePermissions(body = {}) {
  return request(
    // `https://doc.goodrain.org/mock/18/console/teams/${body.team_name}/roles/${body.role_id}/perms`,
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/roles/${body.role_id}/perms`,
    {
      method: 'put',
      data: {
        permissions: body.permissions
      }
    }
  );
}

// delete role
export async function removeRole(body = {}) {
  return request(
    // `https://doc.goodrain.org/mock/18/console/teams/{team_name}/roles/{role_id}`,
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/roles/${body.role_id}`,
    {
      method: 'delete'
    }
  );
}
// create role
export async function createRole(body = {}) {
  return request(
    // `https://doc.goodrain.org/mock/18/console/teams/{team_name}/roles`,{
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/roles`,
    {
      method: 'post',
      data: {
        name: body.name
      }
    }
  );
}

/* fetch teams Role list */
export async function getTeamRoles(body = {}) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/roles`, {
    method: 'get',
    params: body
  });
}
/* fetch teams Role Permissions list */
export async function getTeamRolesPermissions(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/roles/${body.role_id}/perms`,
    {
      method: 'get'
    }
  );
}

/* fetch team user Permissions */
export async function getTeamUserPermissions(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/users/${body.user_id}/perms`,
    {
      method: 'get',
      handleError
    }
  );
}

/*
	团队下用户的信息
*/
export async function userDetail(
  body = {
    team_name,
    user_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/${body.user_name}/details`,
    {
      method: 'get'
    }
  );
}

/*
	移交团队管理权限
*/
export async function moveTeam(
  body = {
    team_name,
    user_id
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/pemtransfer`,
    {
      method: 'post',
      data: {
        user_id: body.user_id
      }
    }
  );
}

/*
	获取团队所有的可选的权限
*/
export async function getTeamPermissions() {
  return request(`${apiconfig.baseUrl}/console/teams/user/identity`, {
    method: 'get'
  });
}

/*
	修改成员角色
*/
export async function editMember(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/users/${body.user_id}/roles`,
    {
      method: 'put',
      data: {
        roles: body.role_ids
      }
    }
  );
}

/*
   创建团队
*/
export async function createTeam(
  body = {
    team_name,
    useable_regions: [],
    namespace
  },
  handleError
) {
  const useableRegions = Array.isArray(body.useable_regions)
    ? body.useable_regions.slice(0, 1).join(',')
    : (body.useable_regions || '');
  return request(`${apiconfig.baseUrl}/console/teams/add-teams`, {
    method: 'post',
    data: {
      team_alias: body.team_name,
      useable_regions: useableRegions,
      namespace: body.namespace,
      logo: body.logo,
      bind_existing_namespace: body.bind_existing_namespace || false
    },
    handleError
  });
}

/*
	获取团队下的所有成员
*/
export async function getMembers(
  body = {
    team_name,
    page,
    pageSize
  }
) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/users`, {
    method: 'get',
    params: body
  });
}

/*
	获取团队下的所有成员
*/
export async function getTeamMembers(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/users/roles`,
    {
      method: 'get',
      params: body
    }
  );
}
export async function getUserTeamsRoles(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/users/${body.user_id}/roles`,
    {
      method: 'get',
      params: body
    }
  );
}
/*
	添加成员
*/
export async function addMember(
  body = {
    team_name,
    user_ids,
    role_ids
  }
) {
  return request(
    // `http://5000.gradb2e2.2c9v614j.17f4cc.grapps.cn/console/teams/${body.team_name}/add_team_user`,
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/add_team_user`,
    {
      method: 'post',
      data: {
        user_ids: body.user_ids,
        role_ids: body.role_ids
      }
    }
  );
}

/*
    删除成员
*/
export async function removeMember(
  body = {
    team_name,
    user_ids
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/users/batch/delete`,
    {
      method: 'delete',
      data: {
        user_ids: [body.user_ids]
      }
    }
  );
}

/*
	修改团队名称
*/
export async function editTeamName(
  body = {
    team_name,
    new_team_alias
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/modifyname`,
    {
      method: 'post',
      data: {
        new_team_alias: body.new_team_alias,
        new_logo: body.new_logo
      }
    }
  );
}

/*
	删除团队
*/
export async function deleteTeam(
  body = {
    team_name
  },
  handleError
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/delete?force=true`,
    {
      method: 'delete',
      handleError
    }
  );
}

/*
	获取团队下的集群
*/
export async function getRegions(
  body = {
    team_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/region/query`
  );
}

/*
   总览团队在某个集群下的信息
*/
export async function getTeamRegionOverview(
  body = {
    team_name,
    region_name
  },
  handleError,
  { skipDedup = false } = {}
) {
  // A mounted TeamLayout already shares its bootstrap. Its explicit refresh
  // or changed principal must never inherit another generation's HTTP Promise.
  if (skipDedup) {
    return request(
      `${apiconfig.baseUrl}/console/teams/${body.team_name}/overview`,
      {
        showLoading: false,
        params: { region_name: body.region_name },
        ...(handleError ? { handleError } : {})
      }
    );
  }
  const hasHandleError = Boolean(handleError);
  const requestKey = JSON.stringify([
    body.team_name,
    body.region_name,
    hasHandleError
  ]);
  const existingRequest = teamRegionOverviewRequests[requestKey];
  if (existingRequest) {
    if (handleError) {
      existingRequest.errorHandlers.push(handleError);
    }
    return existingRequest.promise;
  }

  const requestEntry = {
    errorHandlers: handleError ? [handleError] : [],
    promise: null
  };
  const clearRequest = () => {
    if (teamRegionOverviewRequests[requestKey] === requestEntry) {
      delete teamRegionOverviewRequests[requestKey];
    }
  };
  const notifyErrorHandlers = hasHandleError
    ? error => {
        clearRequest();
        let callbackError;
        requestEntry.errorHandlers.forEach(errorHandler => {
          try {
            errorHandler(error);
          } catch (currentError) {
            callbackError = callbackError || currentError;
          }
        });
        if (callbackError) {
          throw callbackError;
        }
      }
    : undefined;
  const pendingRequest = request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/overview`,
    {
      showLoading: false,
      params: {
        region_name: body.region_name
      },
      ...(hasHandleError ? { handleError: notifyErrorHandlers } : {})
    }
  );

  requestEntry.promise = pendingRequest.then(
    response => {
      clearRequest();
      return response;
    },
    error => {
      clearRequest();
      throw error;
    }
  );
  teamRegionOverviewRequests[requestKey] = requestEntry;
  return requestEntry.promise;
}

/*
  团队下的cpu架构信息
 */
  export async function getTeamArchOverview(
    body = {
      team_name,
      region_name
    },
    handleError
  ) {
    return request(
      `${apiconfig.baseUrl}/console/teams/${body.team_name}/arch`,
      {
        showLoading: false,
        params: {
          region_name: body.region_name
        },
        handleError
      }
    );
  }


export async function getTeamAppOverview(
  body = {
    team_name,
    region_name
  }
) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/size`, {
    showLoading: false
  });
}

/*
	获取团队在某个数据集群下的所有应用
*/
export async function getTeamRegionApps(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/overview/service/over`,
    {
      method: 'get',
      params: body,
      handleError,
      showLoading: false
    }
  );
}

/*
   查询某个团队在某个集群下的所有应用状态
*/
export async function getTeamRegionAppsStatus(
  body = {
    team_name,
    region_name,
    service_ids
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/${body.region_name}/overview/services/status`,
    {
      method: 'post',
      data: {
        service_ids: body.service_ids
      }
    }
  );
}

/*
	获取团队在某个集群下的所有应用组
*/

export async function getTeamRegionGroups(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/overview/groups`,
    {
      method: 'get',
      params: {
        query: body.query,
        region_name: body.region_name
      },
      noModels: body.noModels,
      handleError
    }
  );
}

/*
  获取团队在指定集群下的组件列表
*/
export async function getTeamRegionComponents(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/components`,
    {
      method: 'get',
      showLoading: false,
      handleError
    }
  );
}

/*
   获取团队下的证书
*/
export async function getCertificates(
  body = {
    team_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/certificates`,
    {
      method: 'get',
      params: {
        page: body.page,
        page_size: body.page_size
      }
    }
  );
}

/*
  添加证书
*/
export async function addCertificate(
  body = {
    team_name,
    alias,
    private_key,
    certificate
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/certificates`,
    {
      method: 'post',
      data: {
        alias: body.alias,
        private_key: body.private_key,
        certificate: body.certificate,
        certificate_type: body.certificate_type
      }
    }
  );
}

/*
  获取团队下最新操作动态
*/
export async function getNewestEvent(
  body = {
    team_name,
    page,
    page_size
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/services/event`,
    {
      method: 'get',
      params: {
        team_name: body.team_name,
        page: body.page,
        page_size: body.page_size
      }
    }
  );
}

/*
  获取团队未开通的集群列表
*/
export function unOpenRegion(
  body = {
    team_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/region/unopen`,
    {
      method: 'get'
    }
  );
}

/* 开通集群 */
export function openRegion(
  body = {
    team_name,
    region_names
  },
  handleError
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/region`,
    {
      method: 'patch',
      data: {
        region_names: body.region_names
      },
      handleError
    }
  );
}

/* 卸载集群 */
export function closeTeamRegion(
  body = {
    teamName,
    regionName
  },
  handleError
) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.teamName}/region`, {
    method: 'delete',
    data: {
      region_name: body.regionName
    },
    handleError
  });
}

/*
  获取团队授权绑定的github信息, 如果未绑定这个接口会返回去绑定的地址
*/
export function getGithubInfo(
  body = {
    team_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/code_repo/github`,
    {
      method: 'get',
      data: {
        tenantName: body.team_name
      }
    }
  );
}

/*
  获取团队授权绑定的gitlub信息
*/
export function getGitlabInfo(
  body = {
    team_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/code_repo/gitlab`,
    {
      method: 'get',
      data: {
        tenantName: body.team_name
      }
    }
  );
}

/*
  获取集群的key
*/
export async function getRegionKey(
  body = {
    team_name,
    region_name
  }
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/publickey`,
    { method: 'get' }
  );
}

/*
  退出团队
*/
export async function exitTeam(
  body = {
    team_name
  }
) {
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/exit`, {
    method: 'get'
  });
}

/*
  用户查询加入状态
 */
export async function getJoinTeamUsers(body = { team_name }) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/applicants`,
    {
      method: 'get'
    }
  );
}

/*
  审批用户加入
 */
export async function setJoinTeamUsers(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/applicants`,
    {
      method: 'put',
      data: {
        user_id: body.user_id,
        action: body.action,
        role_ids: body.role_ids
      }
    }
  );
}

/*
  撤销申请团队
 */
export async function undoTeamUsers(body = { team_name, user_id, action }) {
  return request(`${apiconfig.baseUrl}/console/user/applicants/join`, {
    method: 'put',
    data: {
      team_name: body.team_name
    }
  });
}

/*
  ADD Team
 */
export async function joinTeam(body = {}) {
  return request(`${apiconfig.baseUrl}/console/enterprise/admin/join-team`, {
    method: 'post',
    data: {
      team_name: body.team_name
    }
  });
}

export async function stopComponentInTeam(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/close`,
    {
      method: 'post',
      data: {},
      handleError
    }
  );
}

export async function stopComponentInTenant(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/close`,
    {
      method: 'post',
      data: {
        region_name: body.region_name
      },
      handleError
    }
  );
}

export async function fetchFeatures(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/regions/${body.region_name}/features`,
    {
      method: 'get',
      handleError
    }
  );
}

// 获取yaml文件上传返回信息
export async function getUploadInformation(body) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/resource-name`,
    {
      method: 'get',
      params: {
        event_id: body.event_id,
        group_id: body.group_id,
      }
    }
  );
}
// 获取yaml文件上传高级资源信息
export async function getAdvancedInformation(body) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/resource-detailed`,
    {
      method: 'get',
      params: {
        event_id: body.event_id,
        group_id: body.group_id,
      }
    }
  )
}
/* 获取团队下镜像仓库授权信息 */
export async function getAuthorizationMessage (body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/registry/auth`,
    {
      method: 'get',
      params: { region_name: body.region_name },
    }
  );
}
/* 添加团队下镜像仓库授权信息 */
export async function addAuthorizationMessage (body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/registry/auth`,
    {
      method: 'post',
      data: {
        domain:body.domain,
        username:body.username,
        password:body.password
      }
    }
  );
}
export async function confirmTheImport(body) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/resource-detailed`,
    {
      method: 'post',
      data: {
        event_id: body.event_id,
        group_id: body.group_id,
      }
    }
  )
}
/* 修改团队下镜像仓库授权信息 */
export async function editAuthorizationMessage (params) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/registry/auth/${params.secret_id}`,
    {
      method: 'put',
      data: {
        username:params.username,
        password:params.password
      }
    }
  );
}
/* 删除团队下镜像仓库授权信息 */
export async function delAuthorizationMessage (params) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/registry/auth/${params.secret_id}`,
    {
      method: 'delete',
    }
  );
}
// team下获取token
export async function fetchToken (params) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/access-token/${params.tokenNode}`,
    {
      method: 'get',
    }
  );
}
// 获取流水线url
export async function fetchPluginUrl (params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/enterprise/${params.enterprise_id}/regions/${params.region_name}/officialplugins`,
    {
      method: 'get',
      handleError
    }
  );
}
// 获取各个应用的内部域名
export async function fetchServiceID (params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/service`,
    {
      method: 'get',
      handleError
    }
  );
}
// 获取团队下所有应用的英文名称
// /console/teams/b7jnpowd/app_names 全部应用英文名接口 get 只有接口上的地址传参，无需另外传参
export async function fetchAppNames (params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/app_names`,
    {
      method: 'get',
      data: {
        region_name: params.region_name,
        team_name: params.team_name
      },
      handleError
    }
  );
}

// 获取从helm上传包来创建应用，识别高级资源信息
export async function getHelmAdvancedInfo(body) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/get_upload_chart_resource`,
    {
      method: 'get',
      params: {
        event_id: body.event_id,
        name: body.name,
        version: body.version,
        overrides: body.overrides,
      }
    }
  )
}

// 获取当前镜像的所有tag
export async function fetchImageTags (params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/v2/proxy-pass/registry/tags?repo=${params.repo}&region_name=${params.regionName}`,
    {
      method: 'post',
      data: {
        domain: params.domain,
        username: params.username,
        password: params.password
      },
      handleError
    }
  );
}

// 构建源获取组件语言版本
export async function getComponentLangVersion(body, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/lang_version`,
    {
      method: 'get',
      params: {
        lang: body.lang,
        show: 'component',
        build_strategy: body.build_strategy || ''
      },
      handleError
    }
  )
}

// 开始解析tar包镜像
export async function loadTarImage(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/tar-image/load`,
    {
      method: 'post',
      data: {
        event_id: body.event_id,
        region: body.region
      }
    }
  );
}

// 查询tar包解析结果
export async function getTarImageLoadResult(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/tar-image/load/${body.load_id}`,
    {
      method: 'get',
      params: {
        region: body.region
      }
    }
  );
}

export async function listClusterNamespaces(params = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/cluster/namespaces`,
    {
      method: 'get',
      params: { region: params.region }
    }
  );
}
