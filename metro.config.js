const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Only for the browser preview used while building screens, where expo-sqlite needs it.
config.resolver.assetExts.push('wasm');

module.exports = config;
