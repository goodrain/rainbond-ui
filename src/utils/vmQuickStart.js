const { normalizeVmCreationStorageOptions } = require('./vmCreationStorage');
const { assertNoVmPasswordPayload, getVmLoginMethod, getVmPasswordUsernameError } = require('./vmLoginCredentials');

const UBUNTU_NOBLE_QCOW2_URL =
  'https://plugins.tos-cn-beijing.volces.com/vm/ubuntu-24.04-minimal-cloudimg-amd64.img';
const UBUNTU_NOBLE_ARM64_QCOW2_URL =
  'https://mirrors.nju.edu.cn/ubuntu-cloud-images/minimal/releases/noble/release/ubuntu-24.04-minimal-cloudimg-arm64.img';
const UBUNTU_NOBLE_QCOW2_URLS_BY_ARCH = Object.freeze({
  amd64: UBUNTU_NOBLE_QCOW2_URL,
  arm64: UBUNTU_NOBLE_ARM64_QCOW2_URL
});

function getUbuntuNobleQuickStartUrl(arch) {
  const normalized = typeof arch === 'string' ? arch.trim().toLowerCase() : '';
  return UBUNTU_NOBLE_QCOW2_URLS_BY_ARCH[normalized] || UBUNTU_NOBLE_QCOW2_URL;
}

function getUbuntuNobleQuickStartArch(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed === UBUNTU_NOBLE_QCOW2_URL) return 'amd64';
  if (trimmed === UBUNTU_NOBLE_ARM64_QCOW2_URL) return 'arm64';
  return '';
}

function resolveUbuntuNobleQuickStartArch(archInfo = [], preferredArch = '') {
  const arches = Array.isArray(archInfo) ? archInfo : [];
  const preferred = typeof preferredArch === 'string' ? preferredArch.trim().toLowerCase() : '';
  if (preferred && UBUNTU_NOBLE_QCOW2_URLS_BY_ARCH[preferred] && (!arches.length || arches.includes(preferred))) {
    return preferred;
  }
  if (arches.includes('arm64') && !arches.includes('amd64')) return 'arm64';
  if (arches.includes('amd64')) return 'amd64';
  if (arches.includes('arm64')) return 'arm64';
  return '';
}
const PUBLIC_KEY_TYPES = /^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(?:256|384|521))$/;
const ADDITIONAL_PUBLIC_KEY = /(?:^| )(?:ssh-(?:rsa|ed25519|dss)|ecdsa-sha2-nistp(?:256|384|521)|sk-(?:ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com) +[A-Za-z0-9+/]+={0,2}(?: |$)/;
const ALIAS_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const SUPPORTED_VM_SOURCE_FORMATS = Object.freeze(['img', 'iso', 'qcow2', 'raw', 'vmdk', 'vdi', 'vhd', 'vhdx', 'img.gz', 'raw.gz', 'tar.gz', 'tar.xz', 'gz', 'xz', 'tar']);
const VM_UPLOAD_ACCEPT = SUPPORTED_VM_SOURCE_FORMATS.map(format => `.${format}`).join(',');
let imageNameSequence = 0;

function uniqueImageName(prefix) {
  imageNameSequence += 1;
  // Import names identify distinct assets. Keep the trusted image prefix, but
  // never reuse the catalog name or an untrusted caller's fixed asset name.
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${prefix}-${timestamp}-${imageNameSequence.toString(36)}-${random}`;
}

function createQuickStartImageName() {
  return uniqueImageName('ubuntu-noble');
}

function createVmImageName() {
  return uniqueImageName('vm-image');
}

function inferVmSourceFormat(fileOrUrl) {
  if (typeof fileOrUrl !== 'string') return '';
  let path = fileOrUrl;
  try { path = new URL(fileOrUrl).pathname; } catch (_) { path = path.split(/[?#]/)[0]; }
  try { path = decodeURIComponent(path); } catch (_) { /* Keep an undecodable path unchanged. */ }
  const transport = path.match(/\.(img\.gz|raw\.gz)$/i);
  if (transport) return transport[1].toLowerCase();
  // A filename can identify the inner media before a supported compression
  // suffix. This is only a source hint, never inspection of archive contents.
  const media = path.match(/\.(iso|qcow2|raw|img|vmdk|vdi|vhd|vhdx)(?:\.(?:gz|xz))?$/i);
  if (media) return media[1].toLowerCase();
  const archive = path.match(/\.(tar\.gz|tar\.xz|gz|xz|tar)$/i);
  return archive ? archive[1].toLowerCase() : '';
}

function getVmSourceImportIssue(fileOrUrl) {
  if (typeof fileOrUrl !== 'string') return '';
  let path = fileOrUrl;
  try { path = new URL(fileOrUrl).pathname; } catch (_) { path = path.split(/[?#]/)[0]; }
  try { path = decodeURIComponent(path); } catch (_) { /* The importer validates undecodable paths. */ }
  if (/\.vmdk(?:\.(?:gz|xz|tar|tgz|txz|zip|bz2|zst))+$/i.test(path)) return 'vmdkCompressedUnsupported';
  return /\.(?:vdi|vhd|vhdx)(?:\.(?:gz|xz|tar|tgz|txz|zip|bz2|zst))+$/i.test(path) ? 'diskCompressedUnsupported' : '';
}

const VM_UPLOAD_HEADER_BYTES = 64 * 1024;

function readVmUploadHeader(blob) {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new Error('VM image header could not be read'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reader.onabort = () => reject(new Error('VM image header could not be read'));
    reader.readAsArrayBuffer(blob);
  });
}

function isVhdFooter(bytes) {
  if (bytes.length !== 512 || String.fromCharCode(...bytes.slice(0, 8)) !== 'conectix') return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(12) !== 0x00010000 || ![2, 3].includes(view.getUint32(60))) return false;
  // VHD uses a big-endian footer and the one's complement of its byte sum,
  // excluding the checksum at offset 64. This is a format hint, not validation
  // of the full disk or its parent/dependency metadata; Builder owns that check.
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    if (i < 64 || i >= 68) sum += bytes[i];
  }
  return ((~sum) >>> 0) === view.getUint32(64);
}

// Read at most the header and a VHD footer. These are source-format hints only;
// the backend validates the complete disk before publishing its original bytes.
async function inspectVmUploadFormat(file) {
  const bytes = new Uint8Array(await readVmUploadHeader(file.slice(0, VM_UPLOAD_HEADER_BYTES)));
  // Existing compressed transports keep their filename hints. Do not inspect
  // compressed payload bytes as if they were a plain disk or optical image.
  if ((bytes[0] === 0x1f && bytes[1] === 0x8b) ||
      (bytes.length >= 6 && [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0].every((value, index) => bytes[index] === value))) return '';
  if (bytes.length >= 8 && bytes[0] === 0x51 && bytes[1] === 0x46 && bytes[2] === 0x49 && bytes[3] === 0xfb &&
      bytes[4] === 0 && bytes[5] === 0 && bytes[6] === 0 && [2, 3].includes(bytes[7])) return 'qcow2';
  // A signature identifies the disk family, not a verified standalone disk.
  const magic = String.fromCharCode(...bytes.slice(0, 4));
  if (magic === 'KDMV' || magic === 'COWD') return 'vmdk';
  if (bytes.length >= 68 && new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(64, true) === 0xbeda107f)
    return 'vdi';
  if (bytes.length >= 8 && String.fromCharCode(...bytes.slice(0, 8)) === 'vhdxfile') return 'vhdx';
  const textStart = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const descriptor = String.fromCharCode(...bytes.slice(textStart, textStart + 256)).trimStart();
  if (descriptor.startsWith('# Disk DescriptorFile')) {
    const error = new Error('VM image requires a standalone VMDK');
    error.code = 'vm_vmdk_requires_single_file';
    throw error;
  }
  // A fixed VHD's footer is at the end, not the beginning. Check it before ISO
  // markers because guest data inside a VHD may itself contain an ISO image.
  if (Number.isSafeInteger(file.size) && file.size >= 512) {
    const footer = new Uint8Array(await readVmUploadHeader(file.slice(file.size - 512, file.size)));
    if (isVhdFooter(footer)) return 'vhd';
  }
  // ISO9660 volume descriptors start at logical sector 16.
  if (bytes.length >= 32775 && String.fromCharCode(...bytes.slice(32769, 32774)) === 'CD001') return 'iso';
  return '';
}

function normalizeVmSourceFormat(value) {
  if (typeof value !== 'string') return '';
  const format = value.trim().toLowerCase();
  return SUPPORTED_VM_SOURCE_FORMATS.includes(format) ? format : '';
}

function normalizeVmAssetFormat(asset = {}) {
  if (!asset || typeof asset !== 'object' || Array.isArray(asset)) return '';
  const disks = Array.isArray(asset.disks) ? asset.disks
    : Array.isArray(asset.extra?.disks) ? asset.extra.disks : [];
  const roots = disks.filter(disk => disk && disk.disk_role === 'root');
  const actual = roots.length === 1 ? normalizeVmSourceFormat(roots[0].format) : '';
  return actual || normalizeVmSourceFormat(asset.format);
}

function normalizeVmOperatingSystem(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value)) return null;
  const normalized = value.trim();
  return normalized && normalized.length <= 128 ? normalized : null;
}

function safeVmRuntimeFields(value = {}) {
  const fields = {};
  if (['bios', 'uefi'].includes(value.boot_mode)) fields.boot_mode = value.boot_mode;
  ['gpu_enabled', 'usb_enabled'].forEach(key => {
    if (typeof value[key] === 'boolean') fields[key] = value[key];
  });
  ['gpu_resources', 'usb_resources'].forEach(key => {
    if (Array.isArray(value[key])) fields[key] = value[key].filter(resource =>
      typeof resource === 'string' && resource.length <= 128 &&
      /^[A-Za-z0-9][A-Za-z0-9_.:/=-]*$/.test(resource) && !resource.includes('://')).slice(0, 64);
  });
  if (Number.isInteger(value.gpu_count) && value.gpu_count >= 0 && value.gpu_count <= 64)
    fields.gpu_count = value.gpu_count;
  return fields;
}

function isLinuxQcow2QuickStart(sourceType, url) {
  return sourceType === 'url' && Boolean(getUbuntuNobleQuickStartArch(url));
}

function getSshUsernameError(value) {
  if (typeof value !== 'string' || !value.trim()) return 'sshUsernameRequired';
  if (value.trim() === 'root') return 'sshUsernameRootUnsupported';
  return /^[a-z_][a-z0-9_-]{0,31}$/.test(value.trim()) ? '' : 'sshUsernameInvalid';
}

function getSshPublicKeyError(value) {
  if (typeof value !== 'string' || !value.trim()) return 'sshPublicKeyRequired';
  // A copied .pub file commonly ends in a newline. Match Console's trim-first
  // contract; all controls remaining inside the single key are still invalid.
  const normalized = value.trim();
  if (normalized.length > 8192 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(normalized) ||
    /PRIVATE[ _-]+KEY|[-]{4,}\s*(?:BEGIN|END)\b|\b(?:BEGIN|END) +(?:(?:OPENSSH|SSH2|RSA|EC) +)?(?:PUBLIC|PRIVATE) +KEY\b/i.test(normalized))
    return 'sshPublicKeyInvalid';
  // Everything after the key blob is one optional, printable comment. Inspect
  // it explicitly: a second key or an armored header must not hide there.
  const match = normalized.match(/^(\S+) +([A-Za-z0-9+/]+={0,2})(?: +(.*))?$/);
  if (!match || !PUBLIC_KEY_TYPES.test(match[1]) || match[2].length % 4 === 1 ||
    (match[3] && ADDITIONAL_PUBLIC_KEY.test(match[3])))
    return 'sshPublicKeyInvalid';
  try {
    // A public key starts with a length-prefixed SSH algorithm name. Checking
    // that prefix rejects arbitrary base64 without retaining its decoded data.
    const decoded = atob(match[2]);
    if (decoded.length < 5) return 'sshPublicKeyInvalid';
    const length = decoded.charCodeAt(0) * 16777216 + decoded.charCodeAt(1) * 65536 +
      decoded.charCodeAt(2) * 256 + decoded.charCodeAt(3);
    if (decoded.slice(4, 4 + length) !== match[1] || decoded.length <= 4 + length)
      return 'sshPublicKeyInvalid';
  } catch (_) {
    return 'sshPublicKeyInvalid';
  }
  return '';
}

function resourceValues(payload, resume) {
  const source = payload.resources || (resume && resume.resources) || { cpu: 4, memory: 8, disk: 80 };
  return { cpu: Number(source.cpu), memory: Number(source.memory), disk: Number(source.disk) };
}

function validResources(resources) {
  return [['cpu', 1, 64], ['memory', 1, 256], ['disk', 20, 2048]].every(([key, min, max]) =>
    Number.isInteger(resources[key]) && resources[key] >= min && resources[key] <= max);
}

function successful(response) {
  if (!response || typeof response !== 'object') return false;
  const status = Number(response.status_code || response._code);
  const businessCode = response.business_code === undefined ? response._condition : response.business_code;
  return status >= 200 && status < 300 &&
    (businessCode === undefined || Number(businessCode) === 200);
}

function storageChoices(response) {
  return normalizeVmCreationStorageOptions(response.list);
}

function sanitizeVmErrorDetail(value, excluded = []) {
  if (typeof value !== 'string') return '';
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(trimmed)) return '';
  if (/PRIVATE[ _-]+KEY|ssh-(?:rsa|ed25519|dss)|ecdsa-sha2|login_password|ssh_public_key|-----BEGIN|-----END/i.test(trimmed)) {
    return '';
  }
  for (const secret of excluded) {
    if (typeof secret === 'string' && secret.trim().length >= 4 && trimmed.includes(secret.trim())) {
      return '';
    }
  }
  return trimmed.slice(0, 200);
}

function extractSanitizedBackendError(source, excluded = []) {
  if (!source || typeof source !== 'object') return '';
  const target = source.__vmRequestError || source;
  if (!target || typeof target !== 'object' || target.name === 'SensitiveRequestError') return '';
  const responseData = target.response?.data || target.response_data || target.data || target;
  const bean = responseData?.data?.bean || responseData?.bean || target.bean || {};
  const msgShow = sanitizeVmErrorDetail(
    target.msg_show || responseData?.msg_show || bean?.error?.message,
    excluded
  );
  const rawCode = bean?.error?.code || target.error_code || target.requestTelemetry?.error_code ||
    (Number(target.business_code) >= 400 ? String(target.business_code) : '') ||
    (Number(responseData?.code) >= 400 ? String(responseData.code) : '') ||
    (Number(target.response?.status || target.status_code) >= 400 ? `HTTP ${target.response?.status || target.status_code}` : '');
  const safeCode = typeof rawCode === 'string' && /^[A-Za-z0-9_.: -]{1,64}$/.test(rawCode.trim())
    ? rawCode.trim() : '';
  if (msgShow) {
    return safeCode && !msgShow.includes(safeCode) ? `${msgShow} (${safeCode})` : msgShow;
  }
  return safeCode;
}

function snapshot(state, status) {
  return {
    ...(status ? { status } : {}),
    stage: state.stage,
    serviceAlias: state.serviceAlias,
    groupId: state.groupId,
    portConfigured: state.portConfigured,
    resourceConfigured: state.resourceConfigured,
    sshRequired: state.sshRequired,
    storageOptions: state.storageOptions.map(option => ({ value: option.value, label: option.label })),
    resources: { ...state.resources },
    error: state.error,
    ...(state.errorDetail ? { errorDetail: state.errorDetail } : {})
  };
}

const IMAGE_NAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

function resolveOrdinaryImageName(value) {
  if (value === undefined || value === null) return createVmImageName();
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return createVmImageName();
  return IMAGE_NAME_PATTERN.test(trimmed) ? trimmed : null;
}

function ordinaryCreationPayload(payload) {
  if (!['url', 'upload', 'existing'].includes(payload.source_type) ||
    typeof payload.arch !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,31}$/.test(payload.arch) ||
    (payload.boot_mode && !['bios', 'uefi'].includes(payload.boot_mode))) return null;
  const creation = {
    team_name: payload.team_name,
    group_id: payload.group_id,
    service_cname: payload.service_cname,
    k8s_component_name: payload.k8s_component_name,
    source_type: payload.source_type,
    arch: payload.arch,
    sensitiveError: true,
    ...safeVmRuntimeFields(payload)
  };
  if (Object.prototype.hasOwnProperty.call(payload, 'os_name')) {
    const osName = normalizeVmOperatingSystem(payload.os_name);
    if (!osName) return null;
    creation.os_name = osName;
  }
  if (payload.source_type === 'url') {
    if (getVmSourceImportIssue(payload.vm_url)) return null;
    try {
      const url = new URL(payload.vm_url);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || payload.event_id)
        return null;
    } catch (_) { return null; }
    const imageName = resolveOrdinaryImageName(payload.image_name);
    if (!imageName) return null;
    creation.vm_url = payload.vm_url.trim();
    creation.image_name = imageName;
  } else if (payload.source_type === 'upload') {
    if (typeof payload.event_id !== 'string' || !/^[\w-]{1,128}$/.test(payload.event_id) || payload.vm_url)
      return null;
    const imageName = resolveOrdinaryImageName(payload.image_name);
    if (!imageName) return null;
    creation.event_id = payload.event_id;
    creation.image_name = imageName;
  } else {
    if (!/^[1-9]\d*$/.test(String(payload.asset_id || '')) ||
      typeof payload.image_name !== 'string' || !IMAGE_NAME_PATTERN.test(payload.image_name) ||
      payload.vm_url || payload.event_id) return null;
    creation.asset_id = payload.asset_id;
    creation.image_name = payload.image_name;
  }
  const sourceFormat = normalizeVmSourceFormat(payload.format) ||
    (payload.source_type === 'url' ? inferVmSourceFormat(payload.vm_url) : '');
  if (sourceFormat)
    creation.format = sourceFormat;
  // Ordinary media never borrows Linux credentials or firmware metadata from
  // the Noble example. Console resolves any omitted guest/image information.
  return creation;
}

async function runCreationPipeline({ payload = {}, resume, onProgress } = {}, api = {}, sshRequired) {
  const resources = resourceValues(payload, resume);
  const groupId = String(payload.group_id || (resume && resume.groupId) || '');
  const state = {
    stage: 'create', serviceAlias: '', groupId,
    portConfigured: false, resourceConfigured: false,
    storageOptions: [], resources: validResources(resources) ? resources : { cpu: 4, memory: 8, disk: 80 },
    sshRequired, error: '', errorDetail: ''
  };
  const excludedSecrets = [payload.ssh_public_key].filter(Boolean);
  const fail = (error, source) => {
    state.error = error;
    state.errorDetail = extractSanitizedBackendError(source, excludedSecrets);
    return snapshot(state, 'failed');
  };
  const progress = stage => {
    state.stage = stage;
    state.error = '';
    state.errorDetail = '';
    if (typeof onProgress === 'function') {
      try { onProgress(snapshot(state)); } catch (_) { /* Observers cannot alter request order. */ }
    }
  };
  const existingAlias = resume && resume.serviceAlias;
  try { assertNoVmPasswordPayload(payload); } catch (_) { return fail('quickStartInvalidRequest'); }
  if (existingAlias && typeof existingAlias === 'string' && ALIAS_PATTERN.test(existingAlias))
    state.serviceAlias = existingAlias;
  if (!validResources(resources) || !/^[\w-]+$/.test(payload.team_name || '') ||
    !/^[1-9]\d*$/.test(groupId) || (existingAlias && !state.serviceAlias)) return fail('quickStartInvalidRequest');
  const resourceAlreadyConfigured = !!state.serviceAlias && resume.resourceConfigured === true &&
    ['cpu', 'memory', 'disk'].every(key => resume.resources && resources[key] === Number(resume.resources[key]));
  state.resourceConfigured = resourceAlreadyConfigured;

  if (!state.serviceAlias) {
    const loginMethod = getVmLoginMethod(payload.login_method);
    if ((!sshRequired && payload.login_method === 'password') ||
      (sshRequired && (!loginMethod || !isLinuxQcow2QuickStart(payload.source_type, payload.vm_url) ||
      (loginMethod === 'password'
        ? getVmPasswordUsernameError(payload.ssh_username) || Object.prototype.hasOwnProperty.call(payload, 'ssh_public_key')
        : getSshUsernameError(payload.ssh_username) || getSshPublicKeyError(payload.ssh_public_key)) ||
      (payload.boot_mode && !['bios', 'uefi'].includes(payload.boot_mode))))) return fail('quickStartInvalidRequest');
    const quickStartArch = getUbuntuNobleQuickStartArch(payload.vm_url) || 'amd64';
    const quickStartUrl = getUbuntuNobleQuickStartUrl(quickStartArch);
    const creation = sshRequired ? {
      team_name: payload.team_name,
      group_id: payload.group_id,
      service_cname: payload.service_cname,
      k8s_component_name: payload.k8s_component_name,
      image_name: createQuickStartImageName(),
      source_type: 'url',
      arch: quickStartArch,
      vm_url: quickStartUrl,
      format: 'qcow2',
      boot_mode: 'uefi',
      os_name: 'Ubuntu 24.04',
      os_family: 'linux',
      ssh_username: payload.ssh_username.trim(),
      ...(loginMethod === 'password' ? { login_method: 'password' }
        : { ...(payload.login_method === undefined ? {} : { login_method: 'ssh_key' }), ssh_public_key: payload.ssh_public_key.trim() }),
      sensitiveError: true
    } : ordinaryCreationPayload(payload);
    if (!creation) return fail('quickStartInvalidRequest');
    progress('create');
    try {
      const created = await api.createVm(creation);
      const alias = created && created.bean && created.bean.service_alias;
      if (!successful(created) || typeof alias !== 'string' || !ALIAS_PATTERN.test(alias))
        return fail('quickStartCreateFailed', created);
      state.serviceAlias = alias;
    } catch (error) {
      return fail('quickStartCreateFailed', error);
    }
  }

  const component = { team_name: payload.team_name, app_alias: state.serviceAlias };
  if (sshRequired) {
    progress('ssh');
    try {
      const response = await api.getPortDetail({ ...component, port: 22, sensitiveError: true });
      const port = response && response.bean && response.bean.port;
      if (!successful(response) || !port || port.container_port !== 22 || port.protocol !== 'tcp' ||
        port.is_inner_service !== true || port.is_outer_service !== false) return fail('quickStartSshUnconfirmed', response);
      state.portConfigured = true;
    } catch (error) {
      return fail('quickStartSshUnconfirmed', error);
    }
  }

  if (!resourceAlreadyConfigured) {
    progress('storage');
    try {
      const response = await api.getVolumeOpts({ ...component, sensitiveError: true });
      if (!successful(response)) return fail('quickStartStorageFailed', response);
      state.storageOptions = storageChoices(response);
      if (!state.storageOptions.length) return fail('quickStartStorageFailed', response);
    } catch (error) {
      return fail('quickStartStorageFailed', error);
    }
    let selectedType = payload.disk_volume_type;
    if (!selectedType && state.storageOptions.length === 1) selectedType = state.storageOptions[0].value;
    if (!state.storageOptions.some(option => option.value === selectedType)) {
      state.error = 'quickStartStorageRequired';
      return snapshot(state, 'storage-required');
    }

    progress('configure');
    try {
      const response = await api.configure({
        ...component,
        min_cpu: resources.cpu * 1000,
        min_memory: resources.memory * 1024,
        disk_cap: resources.disk,
        disk_volume_type: selectedType,
        sensitiveError: true
      });
      if (!successful(response)) return fail('quickStartConfigureFailed', response);
      state.resourceConfigured = true;
    } catch (error) {
      return fail('quickStartConfigureFailed', error);
    }
  }

  progress('build');
  try {
    const response = await api.build({ ...component, is_deploy: true, sensitiveError: true });
    if (!successful(response)) return fail('quickStartBuildFailed', response);
  } catch (error) {
    return fail('quickStartBuildFailed', error);
  }
  return snapshot(state, 'submitted');
}

function runVmQuickStart(options, api) {
  return runCreationPipeline(options, api, true);
}

function runVmCreation(options = {}, api) {
  const { payload = {}, resume } = options;
  const sshRequired = resume && resume.serviceAlias
    ? resume.sshRequired === true : isLinuxQcow2QuickStart(payload.source_type, payload.vm_url);
  return runCreationPipeline(options, api, sshRequired);
}

module.exports = {
  UBUNTU_NOBLE_QCOW2_URL,
  UBUNTU_NOBLE_ARM64_QCOW2_URL,
  UBUNTU_NOBLE_QCOW2_URLS_BY_ARCH,
  getUbuntuNobleQuickStartUrl,
  getUbuntuNobleQuickStartArch,
  resolveUbuntuNobleQuickStartArch,
  createQuickStartImageName,
  createVmImageName,
  SUPPORTED_VM_SOURCE_FORMATS,
  VM_UPLOAD_ACCEPT,
  inferVmSourceFormat,
  getVmSourceImportIssue,
  inspectVmUploadFormat,
  normalizeVmSourceFormat,
  normalizeVmAssetFormat,
  normalizeVmOperatingSystem,
  safeVmRuntimeFields,
  isLinuxQcow2QuickStart,
  getSshUsernameError,
  getSshPublicKeyError,
  sanitizeVmErrorDetail,
  extractSanitizedBackendError,
  runVmQuickStart,
  runVmCreation
};
