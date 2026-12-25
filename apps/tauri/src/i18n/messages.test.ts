import { describe, expect, it } from 'vitest';
import { ko, messageTemplates } from './dictionaries';
import { translatorFor } from './language';
import { translateMessage } from './messages';

const korean = translatorFor('ko');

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
    ).toBe('파일을 하위 폴더까지 강제로 삭제합니다. 라이프사이클 훅: postinstall.');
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
    ).toBe('Git이 락파일을 추적하지 않아 의존성이 검토 없이 바뀔 수 있습니다. (bun.lock)');
    // A name that is also a label stays a name.
    expect(translateMessage(korean, 'no PATH candidate found for Cache')).toBe(
      'PATH에서 Cache을(를) 찾지 못했습니다',
    );
  });

  it('translates the parts that are sentences or nouns', () => {
    for (const [message, expected] of [
      [
        'The next build takes longer. This is deleted at once and does not go to the Trash.',
        '다음 빌드가 더 오래 걸립니다. 휴지통을 거치지 않고 바로 삭제됩니다.',
      ],
      [
        'it is in use: node (pid 12) is running in the project',
        '사용 중입니다: node(pid 12)이(가) 프로젝트에서 실행 중입니다',
      ],
      ['dataset, 2 revisions', '데이터셋, 리비전 2개'],
      ['Review again: this review is no longer available', '다시 검토하세요: 이 검토 결과는 더는 쓸 수 없습니다'],
      ['At least 1000 commits are on no known remote branch.', '커밋 1000개 이상이 알려진 원격 브랜치에 없습니다.'],
    ]) {
      expect(translateMessage(korean, message)).toBe(expected);
    }
  });

  it('shows an unknown sentence as it is', () => {
    for (const message of ['disk on fire (os error 5)', 'constructor', '']) {
      expect(translateMessage(korean, message)).toBe(message);
    }
  });
});
