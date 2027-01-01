import { VM_LOGIN_METHODS, assertNoVmPasswordPayload, safeVmCredentialError, getVmPasswordUsernameError, getVmLoginPasswordError, normalizeVmLoginGroupId } from '../utils/vmLoginCredentials';
import { isLinuxQcow2QuickStart } from '../utils/vmQuickStart';
import apiconfig from '../../config/api.config';
import request from '../utils/request';
import sourceBuildPayload from '../utils/sourceBuildPayload';
import globalUtil from '../utils/global';
import { requestVmCreationStorage } from '../utils/vmCreationStorage';
import { buildAttemptHeaders, getComposeAttempt, getServiceAttempt } from '../utils/operationAttempt';

function getAttemptHeaders(body, telemetryOptions) {
  return buildAttemptHeaders((telemetryOptions || {}).attemptId || getServiceAttempt(body));
}

const { sanitizePackageToolPayload } = sourceBuildPayload;

/*
   源码创建应用
*/
export async function createAppByCode(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/source_code`,
    {
      method: 'post',
      data: {
        group_id: body.group_id,
        code_from: body.code_from,
        service_cname: body.service_cname,
        git_url: body.git_url,
        // 好雨git应用id
        git_project_id: body.git_project_id || '',
        code_version: body.code_version,
        username: body.username,
        password: body.password,
        server_type: body.server_type,
        k8s_component_name: body.k8s_component_name,
        k8s_component_name: body.k8s_component_name,
        k8s_app: body.k8s_app || '',
        is_demo: body.is_demo,
        arch: body.arch,
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}

/*
   源码第三方创建应用
*/
export async function createThirtAppByCodes(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/source_code`,
    {
      method: 'post',
      data: {
        service_id: body.service_id,
        code_version: body.code_version,
        git_url: body.git_url,
        group_id: body.group_id,
        server_type: body.server_type,
        service_cname: body.service_cname,
        is_oauth: body.is_oauth,
        git_project_id: body.git_project_id || '',
        check_uuid: body.check_uuid || '',
        event_id: body.event_id || '',
        open_webhook: body.open_webhook,
        full_name: body.full_name,
        k8s_component_name: body.k8s_component_name,
        arch: body.arch,
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}
/*
   源码创建应用
*/
export async function createThirdPartyServices(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/third_party`,
    {
      method: 'post',
      data: body,
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}
/*
   Jar、War包上传文件获取事件记录
*/
export async function createJarWarServices(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/record`,
    {
      method: 'post',
      handleError,
      data: {
        region: body.region,
        component_id: body && body.component_id ? body.component_id : ''
      }
    }
  );
}

/*
   Jar、War包上传文件状态
*/
export async function createJarWarUploadStatus(
  body = { enterprise_id, event_id },
  handleError
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/record`,
    {
      method: 'get',
      params: {
        region: body.region,
        event_id: body.event_id
      },
      handleError
    }
  );
}
/*
   Jar、War包 删除上传文件状态
*/
export async function deleteJarWarUploadStatus(
  body = { enterprise_id, event_id },
  handleError
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/record`,
    {
      method: 'put',
      data: {
        event_id: body.event_id
      },
      handleError
    }
  );
}
/*
   Jar、War包上传文件记录
*/
export async function createJarWarUploadRecord(
  body = {},
  handleError
) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build/last-record`,
    {
      method: 'get',
      params: {
        region: body.region,
        component_id: body && body.component_id ? body.component_id : '',
        file_type: body.file_type
      },
      handleError
    }
  );
}
/*
   Jar、War创建应用提交表单
*/
export async function createJarWarFormSubmit(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build`,
    {
      method: 'post',
      data: {
        region: body.region_name,
        event_id: body.event_id,
        group_id: body.group_id,
        service_cname: body.service_cname,
        k8s_component_name: body.k8s_component_name,
        arch: body.arch,
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}
/*
   Jar、War构建源修改重新上传文件
*/
export async function createJarWarSubmit(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/package_build`,
    {
      method: 'put',
      data: {
        region: body.region_name,
        event_id: body.event_id,
        group_id: body.group_id,
        service_cname: body.service_cname,
        service_id: body && body.service_id
      }
    }
  );
}

/*
   compose创建应用
*/
export async function createAppByCompose(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/docker_compose`,
    {
      method: 'post',
      data: {
        // group_name: body.group_name,
        image_type: 'docker_image',
        event_id: body.event_id,
        compose_file_path: body.compose_file_path || 'docker-compose.yml',
        user_name: body.user_name,
        password: body.password,
        registry_auth_id: body.registry_auth_id,
        group_id: body.group_id,
        // k8s_app: body.k8s_app,
        arch: body.arch,
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}

/*
   指定镜像或docuer run 创建应用
*/
export async function createAppByDockerrun(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/docker_run`,
    {
      method: 'post',
      data: {
        group_id: body.group_id,
        docker_cmd: body.docker_cmd,
        service_cname: body.service_cname,
        image_type: body.image_type,
        user_name: body.user_name,
        password: body.password,
        registry_auth_id: body.registry_auth_id,
        k8s_component_name: body.k8s_component_name,
        k8s_app: body.k8s_app || '',
        is_demo: body.is_demo,
        arch: body.arch,
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}

/*
   获取本地已有镜像
*/
export async function getImageRepositories(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/image_repositories`,
    {
      method: 'get',
    }
  );
}

/*
   获取本地已有镜像的tags
*/
export async function getImageTags(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/image_tags`,
    {
      method: 'get',
      params: {
        repository: body.repository
      }
    }
  );
}

/*
   检测通过之后选择镜像保存
*/
export async function saveTarImageName(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/tar_image`,
    {
      method: 'post',
      data: {
        image_name: body.image_name
      }
    }
  );
}

/*
   虚拟机镜像创建应用
*/
function vmPasswordFieldsAtHttpBoundary(body, options) {
  if (body.login_method !== 'password') return {};
  try {
    const active = () => typeof options.isActive === 'function' && options.isActive() === true;
    if (!active() || options.passwordBootstrapSupported !== true ||
        typeof options.readCredentials !== 'function' ||
        !normalizeVmLoginGroupId(body.group_id) ||
        !isLinuxQcow2QuickStart(body.source_type, body.vm_url) ||
        body.format !== 'qcow2' || body.arch !== 'amd64' || body.boot_mode !== 'uefi' ||
        body.os_family !== 'linux' || body.os_name !== 'Ubuntu 24.04' ||
        Object.prototype.hasOwnProperty.call(body, 'ssh_public_key') ||
        getVmPasswordUsernameError(body.ssh_username)) throw safeVmCredentialError();
    const credential = options.readCredentials({
      login_method: 'password', ssh_username: body.ssh_username,
      team_name: body.team_name, group_id: body.group_id, vm_url: body.vm_url
    });
    if (!active() || !credential || Object.keys(credential).length !== 1 ||
        getVmLoginPasswordError(credential.login_password)) throw safeVmCredentialError();
    return { login_password: credential.login_password };
  } catch (_) {
    // Provider or active-predicate errors can themselves contain input. Never propagate them.
    throw safeVmCredentialError();
  }
}

export async function createAppByVirtualMachine(body = {}, handleError, telemetryOptions = {}) {
  assertNoVmPasswordPayload(body);
  if (body.login_method !== undefined && !VM_LOGIN_METHODS.includes(body.login_method)) throw safeVmCredentialError();
  const passwordFields = vmPasswordFieldsAtHttpBoundary(body, telemetryOptions);
  return request(`${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/vm_run`, {
    method: 'post', handleError,
    sensitiveError: body.sensitiveError === true || body.login_method === 'password' ||
      typeof telemetryOptions.readCredentials === 'function' || body.ssh_username !== undefined || body.ssh_public_key !== undefined,
    data: {
      group_id: body.group_id, service_cname: body.service_cname,
      k8s_component_name: body.k8s_component_name, image_name: body.image_name,
      source_type: body.source_type, asset_id: body.asset_id, arch: body.arch,
      vm_url: body.vm_url, event_id: body.event_id, format: body.format, boot_mode: body.boot_mode,
      gpu_enabled: body.gpu_enabled, gpu_resources: body.gpu_resources, gpu_count: body.gpu_count,
      usb_enabled: body.usb_enabled, usb_resources: body.usb_resources,
      ...(body.os_name !== undefined ? { os_name: body.os_name } : {}),
      ...(body.os_family !== undefined ? { os_family: body.os_family } : {}),
      ...(body.login_method !== undefined ? { login_method: body.login_method } : {}),
      ...(body.ssh_username !== undefined ? { ssh_username: body.ssh_username } : {}),
      ...(body.login_method !== 'password' && body.ssh_public_key !== undefined ? { ssh_public_key: body.ssh_public_key } : {}),
      ...passwordFields
    },
    returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
    headers: getAttemptHeaders(body, telemetryOptions)
  });
}

/*
   虚拟机获取本地镜像
*/
export async function getAppByVirtualMachineImage(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/vm/assets`,
    {
      method: 'get',
      handleError
    }
  );
}

/*
   虚拟机删除本地镜像
*/
export async function deleteVirtualMachineImageAsset(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/vm/assets/${body.asset_id}`,
    {
      method: 'delete',
      handleError
    }
  );
}

/*
   虚拟机能力探测
*/
export async function getVMCapabilities(body = {}, handleError) {
  const url = `${apiconfig.baseUrl}/console/teams/${body.team_name}/vm/capabilities`;
  if (body.creationStorageRead === true) return requestVmCreationStorage(request, url, body, handleError, {
    team_name: globalUtil.getCurrTeamName(), region_name: globalUtil.getCurrRegionName()
  });
  return request(
    url,
    {
      method: 'get',
      ...(handleError ? { handleError } : {})
    }
  );
}

/*
   获取应用检测的事件Id
*/
export function getCreateCheckId(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/check`,
    {
      method: 'post',
      data: {
        event_id: body.event_id
      },
      handleError,
      headers: buildAttemptHeaders(getServiceAttempt(body))
    }
  );
}

/*
  获取应用检测结果
*/
export function getCreateCheckResult(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/check`,
    {
      method: 'get',
      params: {
        check_uuid: body.check_uuid,
        event_id: body.event_id
      },
      headers: buildAttemptHeaders(getServiceAttempt(body))
    }
  );
}

/*
  获取compose应用创建检测结果
*/
export function getCreateComposeCheckInfo(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/check`,
    {
      method: 'post',
      data: {
        compose_id: body.compose_id
      },
      headers: buildAttemptHeaders(getComposeAttempt(body))
    }
  );
}

/*
  获取compose应用创建检测结果
*/
export function getCreateComposeCheckResult(body = {}) {
  const params = {
    check_uuid: body.check_uuid,
    compose_id: body.compose_id
  };
  if (body.arch) {
    params.arch = body.arch;
  }
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/check`,
    {
      method: 'get',
      params,
      headers: buildAttemptHeaders(getComposeAttempt(body))
    }
  );
}

/*
   构建应用
*/
export function buildApp(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/build`,
    {
      method: 'post',
      sensitiveError: body.sensitiveError === true,
      data: {
        is_deploy: body.is_deploy,
        nodejs_type: body.nodejs_type,
        nodejs_dependency: body.nodejs_dependency,
        ...(body.region_name ? { team_name: body.team_name, region_name: body.region_name } : {}),
      },
      handleError,
      headers: buildAttemptHeaders(getServiceAttempt(body))
    }
  );
}

/*
  Node项目设置语言和依赖
*/
export async function setNodeLanguage(body = {}) {
  const payload = sanitizePackageToolPayload(body);
  return request(
    `${apiconfig.baseUrl}/console/teams/${payload.team_name}/apps/${payload.app_alias}/package_tool`,
    {
      method: 'post',
      data: {
        lang: payload.lang,
        package_tool: payload.package_tool,
        dist: payload.dist,
        build_strategy: payload.build_strategy,
        build_env_dict: payload.build_env_dict,
        // CNB 构建相关参数
        cnb_framework: payload.cnb_framework,
        cnb_build_script: payload.cnb_build_script,
        cnb_output_dir: payload.cnb_output_dir,
        cnb_node_version: payload.cnb_node_version,
        cnb_node_env: payload.cnb_node_env,
        cnb_start_script: payload.cnb_start_script,
        // CNB Mirror 配置
        cnb_mirror_source: payload.cnb_mirror_source,
        cnb_mirror_npmrc: payload.cnb_mirror_npmrc,
        cnb_mirror_yarnrc: payload.cnb_mirror_yarnrc,
        // 配置文件检测标志
        has_npmrc: payload.has_npmrc,
        has_yarnrc: payload.has_yarnrc,
      }
    }
  );
}
/*
  获取分支
*/
export function getCodeBranchs(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/code_repo/branchs`,
    {
      method: 'post',
      data: {
        type: body.type,
        service_code_clone_url: body.git_url,
        service_code_id: body.service_project_id
      }
    }
  );
}

/*
    获取创建应用的check_uuid
*/
export function getCheckuuid(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_alias}/get_check_uuid`,
    {
      method: 'get'
    }
  );
}

/*
    获取compose创建应用的check_uuid
*/
export function getComposeCheckuuid(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups/${body.group_id}/get_check_uuid`,
    {
      method: 'get',
      params: {
        compose_id: body.compose_id
      }
    }
  );
}

/*
   获取云市应用
*/
export function getMarketApp(body = {}) {
  return request(`${apiconfig.baseUrl}/console/apps`, {
    method: 'get',
    params: body
  });
}

/*
  从云市安装应用
*/
export async function getAvailableResources(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/available_resources`,
    {
      method: 'get',
      params: {
        region_name: body.region_name
      },
      handleError
    }
  );
}

export async function preflightInstallApp(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/market_create/preflight`,
    {
      method: 'post',
      data: {
        group_id: body.group_id,
        app_id: body.app_id,
        group_key: body.group_key,
        app_version: body.app_version,
        is_deploy: body.is_deploy,
        install_from_cloud: body.install_from_cloud
          ? body.install_from_cloud
          : false,
        market_name: body.marketName
      },
      params: {
        region_name: body.region_name
      },
      handleError
    }
  );
}

export async function installApp(body = {}, handleError, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/market_create`,
    {
      method: 'post',
      data: {
        group_id: body.group_id,
        app_id: body.app_id,
        group_key: body.group_key,
        app_version: body.app_version,
        is_deploy: body.is_deploy,
        install_from_cloud: body.install_from_cloud
          ? body.install_from_cloud
          : false,
        market_name: body.marketName,
        dry_run: body.dry_run
      },
      params: {
        region_name: body.region_name
      },
      handleError,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}
/*
  从云市安装应用下的插件
*/
export async function installAppPlugin(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/plugins`,
    {
      method: 'post',
      data: {
        app_id: body.app_id,
        group_key: body.group_key,
        app_version: body.app_version,
        is_deploy: body.is_deploy,
        install_from_cloud: body.install_from_cloud
          ? body.install_from_cloud
          : false,
        market_name: body.marketName
      },
      params: {
        region_name: body.region_name
      }
    }
  );
}
/*
  切换应用版本信息
*/
export async function changeAppVersions(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/plugins`,
    {
      method: 'get',
      params: {
        region_name: body.region_name,
        app_id: body.app_id,
        group_key: body.group_key,
        app_version: body.app_version,
        is_deploy: body.is_deploy,
        install_from_cloud: body.install_from_cloud
          ? body.install_from_cloud
          : false,
        market_name: body.marketName
      }
    }
  );
}

export async function installHelmApp(body = {}, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/groups`,
    {
      method: 'post',
      data: body,
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}

/*
   通过上传.tgz包，点击安装获取helm应用信息
*/
export async function getHelmUploadChartInfo(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/get_upload_chart_information`,
    {
      method: 'get',
      params: {
        event_id: body.event_id
      }
    }
  );
}

/*
   根据compose_id获取应用
*/
export async function getAppsByComposeId(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/compose/${body.compose_id}/services`,
    {
      method: 'get'
    }
  );
}

/*
   根据compose_id获取compose内容
*/
export async function getComposeByComposeId(body = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/compose/${body.compose_id}/content`,
    {
      method: 'get'
    }
  );
}
// 检测helm应用进度
export async function helmAppInstall(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/helm_app`,
    {
      method: 'get',
      params: {
        name: body.name,
        version: body.version,
        repo_name: body.repo_name,
        chart_name: body.chart_name,
        app_id: body.app_id
      },
      handleError
    }
  );
}
// 获取helm应用版本信息
export async function getHelmVersion(params, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${params.team_name}/chart/version`,
    {
      method: 'get',
      params: {
        repo_name: params.repo_name,
        chart_name: params.chart_name || 1,
        highest: params.highest || '',
        app_id: params.app_id
      },
      handleError
    }
  );
}
// helm命令行安装
export async function installHelmAppCmd(body = {}, handleError, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/helm_command`,
    {
      method: 'post',
      data: {
        app_id: body.app_id,
        command: body.command
      },
      handleError,
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}
// ram命令行安装
export async function installRamAppCmd(body = {}, handleError, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/cmd_create`,
    {
      method: 'post',
      data: {
        group_id: body.group_id,
        cmd: body.command
      },
      handleError,
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  );
}

// 通过helm包上传的应用检测helm包
export async function checkHelmChartApp(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/check_upload_chart`,
    {
      method: 'post',
      data: {
        event_id: body.event_id,
        name: body.name,
        version: body.version,
      },
      handleError
    }
  );
}

// 通过helm包上传获取yaml
export async function getHelmChartYaml(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/get_upload_chart_value`,
    {
      method: 'get',
      params: {
        event_id: body.event_id
      }
    }
  )
}

// 通过helm包上传部署组件
export async function installHelmUploadApp(body = {}, handleError, telemetryOptions = {}) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/import_upload_chart_resource`,
    {
      method: 'post',
      data: {
        resource: body.resource,
        app_id: body.group_id
      },
      returnErrorMetadata: (telemetryOptions || {}).returnErrorMetadata,
      headers: getAttemptHeaders(body, telemetryOptions)
    }
  )
}
// 用户自定义语言
export async function updateCustomLanguage(body = {}, handleError) {
  return request(
    `${apiconfig.baseUrl}/console/teams/${body.team_name}/apps/${body.app_id}/lang-update`,
    {
      method: 'put',
      params: {
        lang: body.lang
      },
      data: {
        dockerfile_path: body.dockerfile_path || ""
      }
    }
  )
}

function normalizeChunkUploadEventUrl(uploadUrl, eventId) {
  const normalizedBaseUrl = (uploadUrl || apiconfig.baseUrl || '').replace(/\/$/, '');
  const eventsPath = '/package_build/component/events';
  const eventPath = `${eventsPath}/${eventId}`;

  if (normalizedBaseUrl.endsWith(eventPath)) {
    return normalizedBaseUrl;
  }

  if (normalizedBaseUrl.endsWith(eventsPath)) {
    return `${normalizedBaseUrl}/${eventId}`;
  }

  return `${normalizedBaseUrl}${eventPath}`;
}

/*
  初始化分片上传会话
*/
function getChunkUploadEventUrl(body = {}) {
  const baseUrl = (body.upload_url || apiconfig.baseUrl || '').replace(/\/+$/, '');
  const eventPath = `/package_build/component/events/${body.event_id}`;
  if (baseUrl.endsWith(eventPath)) {
    return baseUrl;
  }
  return `${baseUrl}${eventPath}`;
}

export async function initChunkUpload(body = {}, handleError) {
  const uploadUrl = getChunkUploadEventUrl(body);

  return request(
    `${uploadUrl}/upload/init`,
    {
      method: 'post',
      data: {
        file_name: body.file_name,
        file_size: body.file_size,
        file_md5: body.file_md5,
        chunk_size: body.chunk_size
      },
      headers: {
        accept: '*/*'
      },
      handleError
    }
  );
}

/*
  上传分片
*/
export async function uploadChunk(body = {}, handleError) {
  const formData = new FormData();
  formData.append('session_id', body.session_id);
  formData.append('chunk_index', body.chunk_index);
  formData.append('file', body.file);

  const uploadUrl = getChunkUploadEventUrl(body);

  return request(
    `${uploadUrl}/upload/chunk`,
    {
      method: 'post',
      data: formData,
      cancelToken: body.cancelToken,
      showLoading: false,
      showMessage: false,
      skipSlowRequestTelemetry: true,
      headers: {
        accept: '*/*'
      },
      handleError
    }
  );
}

/*
  完成分片上传
*/
export async function completeChunkUpload(body = {}, handleError) {
  const uploadUrl = getChunkUploadEventUrl(body);

  return request(
    `${uploadUrl}/upload/complete`,
    {
      method: 'post',
      data: {
        session_id: body.session_id
      },
      headers: {
        accept: '*/*'
      },
      handleError
    }
  );
}

/*
  查询分片上传状态
*/
export async function getChunkUploadStatus(body = {}, handleError) {
  const uploadUrl = getChunkUploadEventUrl(body);

  return request(
    `${uploadUrl}/upload/status/${body.session_id}`,
    {
      method: 'get',
      headers: {
        accept: '*/*'
      },
      handleError
    }
  );
}

/*
  取消分片上传
*/
export async function cancelChunkUpload(body = {}, handleError) {
  const uploadUrl = getChunkUploadEventUrl(body);

  return request(
    `${uploadUrl}/upload/${body.session_id}`,
    {
      method: 'delete',
      headers: {
        accept: '*/*'
      },
      handleError
    }
  );
}
