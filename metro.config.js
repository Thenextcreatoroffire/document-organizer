const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// В браузере эти модули заменяются своими версиями из папки web
const WEB = {
  'react-native-webview': 'web/webview.tsx',
  'expo-secure-store': 'web/secure-store.ts',
};
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && WEB[name]) return { type: 'sourceFile', filePath: path.join(__dirname, WEB[name]) };
  return (resolve ?? context.resolveRequest)(context, name, platform);
};
config.resolver.assetExts = [...new Set([...config.resolver.assetExts, 'html'])];

module.exports = config;
