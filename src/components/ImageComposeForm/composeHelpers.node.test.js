const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const {
  buildSingleFileZipBytes,
  detectLocalComposeReferences,
  validateComposeYamlContent,
} = require('./composeHelpers');

test('buildSingleFileZipBytes produces a valid UTF-8 ZIP readable by standard unzip tools', () => {
  const yaml = [
    "version: '3.8'",
    'services:',
    '  qa-backend:',
    '    # 中文注释验证 UTF-8 完整性',
    '    image: registry.cn-hangzhou.aliyuncs.com/goodrain/nginx:alpine',
    '    ports:',
    '      - "80"',
    '',
  ].join('\n');

  const zipBytes = buildSingleFileZipBytes('docker-compose.yml', yaml);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rbd-compose-zip-'));
  const zipPath = path.join(tmpDir, 'docker-compose.zip');
  fs.writeFileSync(zipPath, Buffer.from(zipBytes));

  try {
    const extracted = execFileSync(
      'python3',
      [
        '-c',
        'import sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; assert z.namelist()==["docker-compose.yml"]; sys.stdout.write(z.read("docker-compose.yml").decode("utf-8"))',
        zipPath,
      ],
      { encoding: 'utf8' }
    );
    assert.equal(extracted, yaml);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('detectLocalComposeReferences flags local bind mounts, env_file, and build contexts', () => {
  assert.deepEqual(
    detectLocalComposeReferences(`
version: '3'
services:
  web:
    image: nginx:alpine
    volumes:
      - web_data:/usr/share/nginx/html
`),
    []
  );

  const refs = detectLocalComposeReferences(`
version: '3'
services:
  app:
    build: .
    env_file:
      - .env
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
`);
  assert.deepEqual(refs, [
    'build 本地构建目录',
    'env_file 外部环境文件',
    '相对路径挂载 (./ 或 ../)',
  ]);
});

test('detectLocalComposeReferences ignores commented directives', () => {
  assert.deepEqual(
    detectLocalComposeReferences(`
version: '3'
services:
  web:
    image: nginx:alpine
    # build: .
    # env_file: .env
    volumes:
      # - ./nginx.conf:/etc/nginx/nginx.conf
      - data:/data
`),
    []
  );
});

test('validateComposeYamlContent validates empty and missing services block', () => {
  assert.match(validateComposeYamlContent(''), /请填写/);
  assert.match(validateComposeYamlContent('   \n  '), /请填写/);
  assert.match(validateComposeYamlContent("version: '3'\nnetworks:\n  default:\n"), /services/);
  assert.equal(
    validateComposeYamlContent("version: '3'\nservices:\n  web:\n    image: nginx:alpine\n"),
    ''
  );
});


test('ImageComposeForm uses CodeMirrorForm yaml editor and global.less does not crush textareas', () => {
  const formSource = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  const globalLess = fs.readFileSync(path.resolve(__dirname, '../../global.less'), 'utf8');

  assert.match(formSource, /import CodeMirrorForm from '\.\.\/CodeMirrorForm'/);
  assert.match(formSource, /<CodeMirrorForm[\s\S]*mode="yaml"[\s\S]*editorHeight=\{280\}/);
  assert.match(globalLess, /textarea\.ant-input\s*\{[\s\S]*height:\s*auto;/);
});
