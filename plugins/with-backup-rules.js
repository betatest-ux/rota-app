const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

/*
 * Android backs up at most 25 MB for each app. Over that it backs up NOTHING, so pictures and the
 * app's own spare copies stay out (docs/decisions/0005). Both folders are in the files folder.
 * Moving straight to a new phone has no such limit, so there everything goes across.
 */
const FOLDERS = ['pictures', 'copies'];
const excludes = FOLDERS.map((folder) => `<exclude domain="file" path="${folder}/" />`).join('');
const files = {
  // Android 12 and later.
  'data_extraction_rules.xml': `<data-extraction-rules><cloud-backup>${excludes}</cloud-backup></data-extraction-rules>`,
  // Android 11 and earlier.
  'full_backup_content.xml': `<full-backup-content>${excludes}</full-backup-content>`,
};

module.exports = function withBackupRules(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:dataExtractionRules'] = '@xml/data_extraction_rules';
    app.$['android:fullBackupContent'] = '@xml/full_backup_content';
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(folder, { recursive: true });
      for (const [name, xml] of Object.entries(files)) {
        fs.writeFileSync(
          path.join(folder, name),
          `<?xml version="1.0" encoding="utf-8"?>\n${xml}\n`,
        );
      }
      return mod;
    },
  ]);
};
