<uploaded_files github_repo=akyaz67/SmartScan-APK>
<file=eslint.config.mjs>
import { flatRecommended } from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'public/vendor/**/*']
  },
  flatRecommended
];

</file>

</uploaded_files>
