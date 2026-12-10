const assert = require('assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, 'teamMenu.js'), 'utf8');

assert.ok(
  /const AI_ENGINE_PLUGIN_NAME = 'rainbond-ai-engine';/.test(source) &&
    /const aiEnginePlugin = \(pluginArr \|\| \[\]\)\.find\(item =>[\s\S]*getPluginBaseId\(item && \(item\.name \|\| item\.plugin_id\)\) === AI_ENGINE_PLUGIN_NAME[\s\S]*\);/.test(source),
  'team menu should resolve the AI model plugin from the installed team plugin list'
);

assert.ok(
  /extensionItems\.push\(\{[\s\S]*name: aiEnginePlugin\.display_name \|\| aiEnginePlugin\.alias \|\| aiEnginePlugin\.name,[\s\S]*icon: getMenuSvg\.getSvg\('aiEngine'\),[\s\S]*path: `team\/\$\{teamName\}\/region\/\$\{regionName\}\/plugins\/\$\{aiEnginePlugin\.name\}`,[\s\S]*\}\);/.test(source),
  'team menu should place the AI model entry in the extensions group'
);

assert.ok(
  /const teamPluginArr = \(pluginArr \|\| \[\]\)\.filter\(item =>[\s\S]*getPluginBaseId\(item && \(item\.name \|\| item\.plugin_id\)\) !== AI_ENGINE_PLUGIN_NAME[\s\S]*\);/.test(source) &&
    /const pluginItems = teamPluginArr\.map\(item =>/.test(source),
  'team menu plugin group should exclude the AI model plugin'
);

assert.ok(
  /infrastructureItems\.push\(\{[\s\S]*id: 'menu\.enterprise\.team_and_user'[\s\S]*path: `enterprise\/\$\{enterpriseId\}\/teams`/.test(source),
  'team menu infrastructure group should expose the merged teams and users entry'
);

const subTabsSection = source.slice(
  source.indexOf('export const getPlatformSettingsSubTabs'),
  source.indexOf('function settingsMenuData')
);
assert.ok(
  !/path: `enterprise\/\$\{enterpriseId\}\/users`/.test(subTabsSection),
  'platform settings sub tabs should not list a standalone user management entry after merging into teams'
);

assert.ok(
  /settingTab: 'general'/.test(subTabsSection) &&
    /settingTab: 'management'/.test(subTabsSection) &&
    /id: 'menu\.enterprise\.share'/.test(subTabsSection) &&
    /id: 'menu\.enterprise\.platform_resources'/.test(subTabsSection) &&
    /settingTab: 'updateversion'/.test(subTabsSection) &&
    !/settingTab: 'individuation'/.test(subTabsSection) &&
    !/settingTab: 'upload'/.test(subTabsSection) &&
    !/settingTab: 'OverMark'/.test(subTabsSection),
  'platform settings right slider should only list general, management, app market, storage, version update, and dynamic plugins'
);

const zhMenuSource = fs.readFileSync(path.join(__dirname, '../locales/zh-CN/menu.js'), 'utf8');
const enMenuSource = fs.readFileSync(path.join(__dirname, '../locales/en-US/menu.js'), 'utf8');
assert.ok(
  /'menu\.sidebar\.settings': '平台设置'/.test(zhMenuSource) &&
    /'menu\.sidebar\.settings': 'Platform Settings'/.test(enMenuSource),
  'bottom-left settings entry should be labeled 平台设置 / Platform Settings'
);

const enterpriseLayoutSource = fs.readFileSync(path.join(__dirname, '../layouts/EnterpriseLayout.js'), 'utf8');
assert.ok(
  enterpriseLayoutSource.indexOf('styles.platformSettingsMain') < enterpriseLayoutSource.indexOf('<SettingsSubTabs'),
  'EnterpriseLayout should place SettingsSubTabs on the right side of the settings canvas'
);

const settingsSubTabsSource = fs.readFileSync(path.join(__dirname, '../layouts/components/SettingsSubTabs.js'), 'utf8');
assert.ok(
  /styles\.sliderRail/.test(settingsSubTabsSource) &&
    /styles\.sliderIndicator/.test(settingsSubTabsSource),
  'SettingsSubTabs should match the unified CreateStudio / AppAdvancedPanel vertical slider style'
);

const enterpriseSettingSource = fs.readFileSync(path.join(__dirname, '../pages/EnterpriseSetting/index.js'), 'utf8');
assert.ok(
  !/settingsSliderRail/.test(enterpriseSettingSource) &&
    /resolveEnterpriseSettingTab/.test(enterpriseSettingSource) &&
    /resolveGeneralSettingSubTab/.test(enterpriseSettingSource),
  'EnterpriseSetting should integrate basics + individuation under general settings and delegate outer navigation to the unified right rail'
);

const infrastructureSource = fs.readFileSync(path.join(__dirname, '../pages/EnterpriseSetting/infrastructure.js'), 'utf8');
assert.ok(
  /type="PackageUpload"/.test(infrastructureSource) &&
    /type="OverMark"/.test(infrastructureSource),
  'Infrastructure basic settings should integrate PackageUpload and OverMark configurations'
);

console.log('team menu AI model placement tests passed');
