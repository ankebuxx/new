// whisper.rn tanımladığı "exports" alanında ana giriş ("." ) yoktur.
// Bu yüzden Metro'ya paketin kaynak giriş dosyasını açıkça gösteriyoruz.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const upstream = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'whisper.rn') {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'node_modules/whisper.rn/src/index.ts') };
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
