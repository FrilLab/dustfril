import type { Translate } from '../i18n/language';
import { openFile } from '../lib/tauri';
import { leafName } from '../model/presentation';
import { showToast } from '../model/toast';

/** Opens a file with its application, and says so when it was only shown in its folder. */
export async function openInApplication(path: string, t: Translate) {
  if ((await openFile(path)) === 'revealed') {
    showToast(
      t('{name} could run a program when opened. It is shown in its folder instead.', {
        name: leafName(path),
      }),
    );
  }
}
