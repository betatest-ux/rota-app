const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * A library that comes with React Native asks Google Play services for an emoji font the first time
 * the app opens. That is a download of about 3 MB that nobody chose, counted against the app. The
 * phone's own emoji are used instead.
 */
module.exports = (config) =>
  withAndroidManifest(config, (file) => {
    const { manifest } = file.modResults;
    AndroidConfig.Manifest.ensureToolsAvailable(file.modResults);
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(file.modResults);
    const name = 'androidx.startup.InitializationProvider';
    manifest.$['xmlns:tools'] ??= 'http://schemas.android.com/tools';
    app.provider = [
      ...(app.provider ?? []).filter((each) => each.$['android:name'] !== name),
      {
        $: {
          'android:name': name,
          'android:authorities': '${applicationId}.androidx-startup',
          'android:exported': 'false',
          'tools:node': 'merge',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'androidx.emoji2.text.EmojiCompatInitializer',
              'tools:node': 'remove',
            },
          },
        ],
      },
    ];
    return file;
  });
