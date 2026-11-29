import path from 'path';
import { Config } from '@remotion/cli/config';

Config.setEntryPoint('src/index.js');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setCodec('h264');
Config.setCrf(16);
// The AI Checker / Syllabus Generator scenes import the app's own CSS, i18n and icon package from ../src and ../node_modules.
// Those resolve React from the app's node_modules unless pinned here, and two copies of React cannot render together.
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {
      ...(config.resolve && config.resolve.alias),
      react: path.resolve(process.cwd(), 'node_modules/react'),
      'react-dom': path.resolve(process.cwd(), 'node_modules/react-dom'),
    },
  },
}));
