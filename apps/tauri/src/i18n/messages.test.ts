import { describe, expect, it } from 'vitest';
import { ko, messageTemplates } from './dictionaries';
import { translate, type Translate } from './language';
import { translateMessage } from './messages';

const korean: Translate = (text, values) => translate('ko', text, values);

describe('translateMessage', () => {
  it('has a translation for every template', () => {
    expect(messageTemplates.filter((template) => !(template in ko))).toEqual([]);
  });

  it('translates composed sentences and keeps the names in them', () => {
    expect(
      translateMessage(
        korean,
        'The script recursively and forcibly deletes files. Lifecycle hook: postinstall.',
      ),
    ).toBe('파일을 하위 폴더까지 강제로 삭제합니다. 수명 주기 훅: postinstall.');
    expect(
      translateMessage(
        korean,
        'Dependency uses a non-registry source (HTTP URL); review and pin the source before installation.',
      ),
    ).toContain('(HTTP 주소)');
    expect(
      translateMessage(
        korean,
        'Lockfile is not tracked by Git; dependency resolution can change without review. (bun.lock)',
      ),
    ).toBe('Git이 잠금 파일을 추적하지 않아 의존성이 검토 없이 바뀔 수 있습니다. (bun.lock)');
    // A name that is also a label stays a name.
    expect(translateMessage(korean, 'no PATH candidate found for Cache')).toBe(
      'PATH에서 Cache을(를) 찾지 못했습니다',
    );
  });

  it('shows an unknown sentence as it is', () => {
    for (const message of ['disk on fire (os error 5)', 'constructor', '']) {
      expect(translateMessage(korean, message)).toBe(message);
    }
  });
});
