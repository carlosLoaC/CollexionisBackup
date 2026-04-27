const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..');
const config = getDefaultConfig(projectRoot);
config.projectRoot = projectRoot;
const libSrcPath = path.resolve(__dirname, '..', 'lib', 'src');

config.resolver.alias = {
  ...config.resolver.alias,
  '@collexionis/lib': libSrcPath,
  '@': require('path').resolve(__dirname),
  components: require('path').resolve(__dirname, 'components'),
  constants: require('path').resolve(__dirname, 'constants'),
  contexts: require('path').resolve(__dirname, 'contexts'),
  hooks: require('path').resolve(__dirname, 'hooks'),
  shared: require('path').resolve(__dirname, '../shared'),
};

config.watchFolders = [workspaceRoot, path.resolve(workspaceRoot, 'lib')];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
config.resolver.disableHierarchicalLookup = true;
config.resolver.blockList = [
  /.*\/\.git\/.*/,
  /.*\/\.turbo\/.*/,
  /.*\/\.artifacts\/.*/,
  /.*\/android\/build\/.*/,
  /.*\/ios\/build\/.*/,
  /.*\/mobile\/app\/__tests__\/.*/,
  /.*\.test\.[jt]sx?$/,
  /.*\.spec\.[jt]sx?$/,
];

module.exports = config;
