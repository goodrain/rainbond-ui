const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(text) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(String(text || ''));
  }
  const encoded = unescape(encodeURIComponent(String(text || '')));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i += 1) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

/**
 * Build a minimal, standards-compliant uncompressed (STORE) PKZIP archive
 * containing a single UTF-8 file so inline YAML reuses the existing compose
 * package upload & parse pipeline across both old and new Region clusters.
 */
function buildSingleFileZipBytes(fileName, content) {
  const nameBytes = encodeUtf8(fileName || 'docker-compose.yml');
  const dataBytes = encodeUtf8(content || '');
  const checksum = crc32(dataBytes);

  const localHeaderSize = 30 + nameBytes.length;
  const centralHeaderSize = 46 + nameBytes.length;
  const eocdSize = 22;
  const cdOffset = localHeaderSize + dataBytes.length;
  const totalSize = cdOffset + centralHeaderSize + eocdSize;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // Local file header
  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true); // UTF-8 filename flag
  view.setUint16(8, 0, true); // compression method: STORE
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint32(14, checksum, true);
  view.setUint32(18, dataBytes.length, true);
  view.setUint32(22, dataBytes.length, true);
  view.setUint16(26, nameBytes.length, true);
  view.setUint16(28, 0, true);
  out.set(nameBytes, 30);
  out.set(dataBytes, localHeaderSize);

  // Central directory file header
  view.setUint32(cdOffset + 0, 0x02014b50, true);
  view.setUint16(cdOffset + 4, 20, true);
  view.setUint16(cdOffset + 6, 20, true);
  view.setUint16(cdOffset + 8, 0x0800, true);
  view.setUint16(cdOffset + 10, 0, true);
  view.setUint16(cdOffset + 12, 0, true);
  view.setUint16(cdOffset + 14, 0, true);
  view.setUint32(cdOffset + 16, checksum, true);
  view.setUint32(cdOffset + 20, dataBytes.length, true);
  view.setUint32(cdOffset + 24, dataBytes.length, true);
  view.setUint16(cdOffset + 28, nameBytes.length, true);
  view.setUint16(cdOffset + 30, 0, true);
  view.setUint16(cdOffset + 32, 0, true);
  view.setUint16(cdOffset + 34, 0, true);
  view.setUint16(cdOffset + 36, 0, true);
  view.setUint32(cdOffset + 38, 0, true);
  view.setUint32(cdOffset + 42, 0, true);
  out.set(nameBytes, cdOffset + 46);

  // End of central directory record
  const eocdOffset = cdOffset + centralHeaderSize;
  view.setUint32(eocdOffset + 0, 0x06054b50, true);
  view.setUint16(eocdOffset + 4, 0, true);
  view.setUint16(eocdOffset + 6, 0, true);
  view.setUint16(eocdOffset + 8, 1, true);
  view.setUint16(eocdOffset + 10, 1, true);
  view.setUint32(eocdOffset + 12, centralHeaderSize, true);
  view.setUint32(eocdOffset + 16, cdOffset, true);
  view.setUint16(eocdOffset + 20, 0, true);

  return out;
}

function buildInlineComposeZipBlob(yamlContent) {
  const bytes = buildSingleFileZipBytes('docker-compose.yml', yamlContent);
  return new Blob([bytes], { type: 'application/zip' });
}

function stripYamlComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && line[i - 1] !== '\\') {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Detect references to local files/directories (relative bind mounts, env_file,
 * build contexts) in pasted Compose YAML so the UI can remind users to switch
 * to project package upload when companion files are required.
 */
function detectLocalComposeReferences(yamlContent) {
  const text = String(yamlContent || '');
  if (!text.trim()) {
    return [];
  }
  const findings = [];
  const seen = new Set();
  const addFinding = (label) => {
    if (!seen.has(label)) {
      seen.add(label);
      findings.push(label);
    }
  };

  const lines = text.split(/\r?\n/);
  let inVolumes = false;
  let volumesIndent = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const cleaned = stripYamlComment(lines[i]);
    if (!cleaned.trim()) {
      continue;
    }
    const indent = cleaned.search(/\S/);
    const trimmed = cleaned.trim();

    if (inVolumes && indent <= volumesIndent && !trimmed.startsWith('-')) {
      inVolumes = false;
    }

    if (/^build\s*:/.test(trimmed)) {
      addFinding('build 本地构建目录');
    }
    if (/^env_file\s*:/.test(trimmed)) {
      addFinding('env_file 外部环境文件');
    }
    if (/^volumes\s*:\s*$/.test(trimmed)) {
      inVolumes = true;
      volumesIndent = indent;
      continue;
    }
    if (inVolumes) {
      if (/^-\s*['"]?(\.\.?\/)[^:\s]+:/.test(trimmed) || /^source\s*:\s*['"]?(\.\.?\/)/.test(trimmed)) {
        addFinding('相对路径挂载 (./ 或 ../)');
      }
    }
  }
  return findings;
}

function validateComposeYamlContent(yamlContent) {
  const trimmed = String(yamlContent || '').trim();
  if (!trimmed) {
    return '请填写 Docker Compose YAML 内容';
  }
  const hasServicesKey = trimmed
    .split(/\r?\n/)
    .some((line) => /^\s*services\s*:\s*(#.*)?$/.test(line));
  if (!hasServicesKey) {
    return 'YAML 中未检测到 services 配置段，请确认格式正确';
  }
  return '';
}

module.exports = {
  buildSingleFileZipBytes,
  buildInlineComposeZipBlob,
  detectLocalComposeReferences,
  validateComposeYamlContent,
};
