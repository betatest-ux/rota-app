const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Asking for the camera makes Google Play hide the app from devices without one. It is only for
 * adding pictures to shifts, so say that it is not needed.
 */
module.exports = (config) =>
  withAndroidManifest(config, (file) => {
    const { manifest } = file.modResults;
    const name = 'android.hardware.camera';
    const others = (manifest['uses-feature'] ?? []).filter(
      (feature) => feature.$['android:name'] !== name,
    );
    manifest['uses-feature'] = [
      ...others,
      { $: { 'android:name': name, 'android:required': 'false' } },
    ];
    return file;
  });
