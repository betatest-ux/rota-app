const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Android 12 has a different permission from later versions for alarms that ring on time. Android 13
 * and later use USE_EXACT_ALARM, which is in app.json.
 */
module.exports = (config) =>
  withAndroidManifest(config, (file) => {
    const { manifest } = file.modResults;
    const name = 'android.permission.SCHEDULE_EXACT_ALARM';
    manifest['uses-permission'] = [
      ...(manifest['uses-permission'] ?? []).filter((each) => each.$['android:name'] !== name),
      { $: { 'android:name': name, 'android:maxSdkVersion': '32' } },
    ];
    return file;
  });
