/**
 * Labels, and the messages Core reports. The English text is the key, so a
 * missing entry shows English.
 */
export const ko: Record<string, string> = {
  Overview: '개요',
  Workspace: '작업 폴더',
  Dependencies: '의존성',
  Cleanup: '정리',
  Security: '보안',
  History: '기록',
  Light: '밝게',
  Dark: '어둡게',
  Auto: '자동',
  Language: '언어',
  'System language': '시스템 언어',

  Inventory: '목록',
  'Installed Size': '설치 용량',
  'Possibly Unused': '미사용 가능성',
  Caches: '캐시',
  'Related Files': '관련 파일',
  'Delete Apps': '앱 삭제',
  'Models & Browsers': '모델 및 브라우저',
  'Old Files': '오래된 파일',
  'Supply Chain': '공급망',
  'Executable Integrity': '실행 파일 무결성',
  Activity: '활동',
  'Artifact History': '산출물 기록',

  'Add Workspace': '작업 폴더 추가',
  'Analyze Workspace': '작업 폴더 분석',
  'Analyze All': '모두 분석',
  'Analyzing…': '분석 중…',
  'All saved workspaces': '저장된 모든 작업 폴더',
  'Enter a folder path': '폴더 경로 입력',
  'Home folder': '홈 폴더',
  Folders: '폴더',
  'Show folders': '폴더 목록 보기',
  'Open Folder…': '폴더 열기…',
  'Save this folder as a workspace': '이 폴더를 작업 폴더로 저장',
  'The home folder is large. A project folder is faster to analyze.': '홈 폴더는 범위가 넓습니다. 프로젝트 폴더를 고르면 더 빨리 분석합니다.',
  'Path does not exist': '경로가 없습니다',
  'Path is not a directory': '폴더가 아닙니다',
  'Path must not be a symbolic link': '심볼릭 링크는 열 수 없습니다',
  'Enter a full path or one that starts with ~': '전체 경로나 ~로 시작하는 경로를 입력하세요',
  'The home folder could not be found.': '홈 폴더를 찾을 수 없습니다.',
  'Scan again': '다시 스캔',
  'Scan Caches': '캐시 스캔',
  Stop: '중지',
  'Stopping…': '중지 중…',
  Cancel: '취소',
  Close: '닫기',
  Remove: '제거',
  'Add folder': '폴더 추가',
  Refresh: '새로 고침',
  Reveal: 'Finder에서 보기',
  'Copy path': '경로 복사',
  Copied: '복사됨',
  Failed: '실패',
  'Export JSON…': 'JSON 내보내기…',
  'Include full paths': '전체 경로 포함',
  Save: '저장',
  Saved: '저장됨',

  'Recommended cleanup': '권장 정리',
  'Needs review': '검토 필요',
  'Available storage': '사용 가능한 용량',
  Unavailable: '확인 불가',
  'Volume storage': '볼륨 용량',
  'macOS itself': 'macOS 시스템',
  'The macOS system. It is sealed and the Mac needs it to run, so nothing here can be removed.': 'macOS 시스템 자체입니다. 잠겨 있고 Mac을 켜는 데 필요해서 지울 수 있는 것이 없습니다.',
  'My files and apps': '내 파일과 앱',
  'Everything you add: apps, documents, photos, downloads, and development files. Cleaning up frees space here.': '직접 추가한 모든 것입니다. 앱, 문서, 사진, 다운로드, 개발 파일이 여기 있습니다. 정리하면 이곳의 공간이 비워집니다.',
  'Memory on the disk': '디스크로 옮긴 메모리',
  'Memory that macOS moves to the disk when it runs short or the Mac sleeps. macOS manages it, and a restart usually makes it smaller.': '메모리가 부족하거나 Mac이 잠잘 때 macOS가 디스크로 옮겨 둔 내용입니다. macOS가 알아서 관리하며, 재시동하면 보통 줄어듭니다.',
  'Startup files': '시동 파일',
  'What the Mac needs before macOS starts, and parts of the system that are updated on their own. Without it the Mac does not start.': 'macOS가 켜지기 전에 필요한 파일과, 따로 업데이트되는 시스템 일부입니다. 없으면 Mac이 켜지지 않습니다.',
  'Repair tools': '복구 도구',
  'A small system that repairs or reinstalls macOS when the Mac does not start. Keep it.': 'Mac이 켜지지 않을 때 macOS를 고치거나 다시 설치하는 작은 시스템입니다. 그대로 두세요.',
  'macOS updates': 'macOS 업데이트',
  'Used by macOS while it installs an update.': 'macOS가 업데이트를 설치할 때 쓰는 공간입니다.',
  'Time Machine backups': 'Time Machine 백업',
  'Backups made by Time Machine. Remove old ones in Time Machine, not by hand.': 'Time Machine이 만든 백업입니다. 오래된 백업은 직접 지우지 말고 Time Machine에서 지우세요.',
  'Another volume on the same disk. All volumes share the free space.': '같은 디스크에 있는 다른 볼륨입니다. 남은 공간은 모든 볼륨이 함께 씁니다.',
  'Very small volumes, and what the disk needs to manage its files.': '아주 작은 볼륨들과, 디스크가 파일을 관리하는 데 쓰는 공간입니다.',
  'Everything else': '기타',
  '{percent}% of {volume}': '{volume}의 {percent}%',
  'Size unavailable': '크기 확인 불가',
  'See what takes the space': '무엇이 공간을 차지하는지 보기',
  'Click to see what takes the space': '누르면 무엇이 공간을 차지하는지 볼 수 있습니다',
  'Not measured yet': '아직 측정하지 않음',
  '{count} saved folder': '저장한 폴더 {count}개',
  '{count} saved folders': '저장한 폴더 {count}개',
  'Largest artifacts': '가장 큰 산출물',
  'Recent cleanup': '최근 정리',
  'View history': '기록 보기',
  'No cleanup operations yet.': '아직 정리한 항목이 없습니다.',
  'Developer caches': '개발 도구 캐시',

  'Saved workspaces': '저장된 작업 폴더',
  'Never scanned': '스캔한 적 없음',
  'Kept folders': '보호하는 폴더',
  'Scanned, but never cleaned.': '스캔하지만 정리하지 않습니다.',
  'Nothing is marked as Keep.': '보호로 표시한 폴더가 없습니다.',
  'Excluded folders': '제외한 폴더',
  'Never scanned.': '스캔하지 않습니다.',
  'No folder is excluded.': '제외한 폴더가 없습니다.',
  Volumes: '볼륨',
  'Startup disk': '시동 디스크',
  'Warn below': '경고 기준',
  Off: '끔',
  '{volume} has only {size} available, which is below your limit.':
    '{volume}의 사용 가능한 용량이 {size}로, 설정한 기준보다 적습니다.',

  Mode: '방식',
  'Move to Trash': '휴지통으로 이동',
  'Delete permanently': '영구 삭제',
  'Review cleanup': '정리 검토',
  'Select recommended': '권장 항목 선택',
  'Clear selection': '선택 해제',
  '{count} selected': '{count}개 선택',
  'Free up': '확보할 용량',
  Select: '선택',
  'Selected: {count}. Frees about {size}.':
    '{count}개 항목을 선택했습니다. 약 {size}를 확보할 수 있습니다.',
  'Recommended items free only about {size}. Newer, shared, or uncertain items are not selected for you.':
    '권장 항목으로는 약 {size}만 확보할 수 있습니다. 최근에 사용했거나, 공유되거나, 불확실한 항목은 자동으로 선택하지 않습니다.',

  Irreversible: '되돌릴 수 없음',
  Recoverable: '복구 가능',
  'Cleanup finished': '정리 완료',
  'Cleanup cancelled': '정리 취소됨',
  'Move to Trash?': '휴지통으로 이동할까요?',
  'Delete permanently?': '영구 삭제할까요?',
  'This permanently deletes the selected items. This action cannot be undone.':
    '선택한 항목을 영구 삭제합니다. 이 작업은 되돌릴 수 없습니다.',
  'The selected items will be moved to the system Trash, where they can still be recovered. Disk space is released only after you empty the Trash.':
    '선택한 항목을 휴지통으로 이동합니다. 휴지통에서 복구할 수 있습니다. 휴지통을 비워야 디스크 공간이 확보됩니다.',
  'Expected to free': '예상 확보 용량',
  'Expected to free after emptying the Trash': '휴지통을 비운 뒤 예상 확보 용량',
  'About {size}': '약 {size}',
  Unknown: '알 수 없음',
  'Will be processed': '처리할 항목',
  'Included in a selected parent': '선택한 상위 폴더에 포함됨',
  'Will be skipped': '건너뛸 항목',
  'Skipped: {reason}': '건너뜀: {reason}',
  'Use could not be checked': '사용 여부를 확인하지 못함',
  'I reviewed the items that DustFril cannot recreate ({items}).':
    'DustFril이 다시 만들 수 없는 항목({items})을 확인했습니다.',
  'Checking the selected items…': '선택한 항목을 확인하는 중…',
  'Stopping after the current item…': '현재 항목을 마친 뒤 중지합니다…',
  'Processed {completed} of {total}': '{total}개 중 {completed}개 처리함',
  'Cleaning…': '정리 중…',
  'Moved {size} to the Trash. To release the space, open the Trash in Finder, check its contents, and empty it.':
    '{size}를 휴지통으로 이동했습니다. 공간을 확보하려면 Finder에서 휴지통을 열어 내용을 확인한 뒤 비우세요.',
  'Deleted files with {size} of content.': '내용 크기가 {size}인 파일을 삭제했습니다.',

  'Moved to Trash': '휴지통으로 이동함',
  Deleted: '삭제함',
  'Partly deleted': '일부만 삭제함',
  'Included in its parent': '상위 폴더에 포함됨',
  'No longer there': '더 이상 없음',
  'Changed since the review': '검토 후 변경됨',
  'Not allowed': '허용되지 않음',
  Cancelled: '취소됨',

  'Selected item': '선택한 항목',
  'Generated files': '생성된 파일',
  Cache: '캐시',
  General: '일반',
  'Low-space warnings': '용량 부족 경고',
  'Language, theme, protected and excluded folders, and low-space warnings': '언어, 테마, 보호·제외 폴더, 용량 부족 경고',
  Settings: '설정',
  'Application support': '앱 지원 데이터',
  'Developer state': '개발 도구 상태',
  'DustFril state': 'DustFril 상태',
  'User data': '사용자 데이터',
  'High confidence': '확실함',
  'Medium confidence': '보통',
  'Low confidence': '불확실함',
  'Shared by every project': '모든 프로젝트가 공유',
  'Review only': '검토 전용',
  Details: '자세히',
  'Protected: {reason}': '보호됨: {reason}',

  '{size} on disk': '디스크 사용량 {size}',
  '{count} artifact': '산출물 {count}개',
  '{count} artifacts': '산출물 {count}개',
  '{used} used of {total}': '{total} 중 {used} 사용',
  '{available} available of {total}': '{total} 중 {available} 사용 가능',
  'No supported development artifacts were found.': '지원하는 개발 산출물을 찾지 못했습니다.',
  'Top {count}': '상위 {count}개',
  'Largest so far': '지금까지 가장 큰 항목',
  Project: '프로젝트',
  Artifact: '산출물',
  Size: '크기',
  Status: '상태',
  Recommended: '권장',
  Keep: '유지',
  'Detected share unavailable': '감지된 비율을 알 수 없음',
  '{percent}% of used storage': '사용 중인 용량의 {percent}%',
  'Workspace artifacts': '작업 폴더 산출물',
  'Not scanned or not classified': '스캔 또는 분류하지 않음',
  Available: '사용 가능',
  'Artifacts: {count}, {size} · scanned {date}': '산출물 {count}개, {size} · {date} 스캔',
  'Artifacts: {count}, {size} or more · scanned {date}': '산출물 {count}개, {size} 이상 · {date} 스캔',
  'Add the folders that hold your projects to scan them together.': '프로젝트가 들어 있는 폴더를 추가하면 함께 스캔합니다.',
  'Choose Project…': '프로젝트 선택…',
  Protected: '보호됨',
  'Models and browsers': '모델 및 브라우저',
  'Old files': '오래된 파일',
  'Measure Docker': 'Docker 측정',
  'Measure Models and Browsers': '모델 및 브라우저 측정',
  'Scan Workspaces': '작업 폴더 스캔',
  'Choose Folder…': '폴더 선택…',
  Incomplete: '일부만 측정',

  'Sends only package names and versions to OSV.dev (no code or paths).':
    '패키지 이름·버전만 OSV.dev로 전송합니다(코드·경로 미전송).',
  'The supply-chain scan inspects lifecycle scripts, dependency sources, and lockfiles offline. It never runs scripts or contacts a service.':
    '공급망 스캔은 라이프사이클 스크립트, 의존성 출처, 락파일을 오프라인으로 검사합니다. 스크립트를 실행하거나 외부 서비스에 접속하지 않습니다.',
  'Reading lockfiles…': '락파일을 읽는 중…',
  'Asking OSV.dev about packages: {completed} of {total}':
    'OSV.dev에 패키지 조회 중: {total}개 중 {completed}개',
  'Loading advisories: {completed} of {total}': '보안 권고를 불러오는 중: {total}개 중 {completed}개',
  'The vulnerability lookup failed. This is not a clean result.': '취약점 조회에 실패했습니다. 안전하다는 뜻이 아닙니다.',
  'Showing the previous result.': '이전 결과를 표시합니다.',
  'OSV.dev knows no vulnerability for the checked packages.': '검사한 패키지에서 OSV.dev에 등록된 취약점이 없습니다.',
  'No vulnerability was found in the checked part. The rest is unknown.':
    '검사한 범위에서는 취약점이 없습니다. 나머지는 알 수 없습니다.',
  'Not checked: no package from a supported lockfile was found.':
    '미검사: 지원되는 락파일에서 조회할 패키지를 찾지 못했습니다.',
  'Not checked (partial result)': '미검사(부분 결과)',
  'Packages without an answer: {count}': '응답을 받지 못한 패키지: {count}개',
  'Could not be read': '읽을 수 없음',
  'Unsupported lockfile': '지원되지 않는 락파일',
  'No lockfile': '락파일 없음',
  'Not inspected': '미검사',
  'General vulnerability': '일반 취약점',
  'The package is affected, but the details could not be loaded.':
    '영향을 받는 패키지이지만 상세 정보를 불러오지 못했습니다.',
  'Recommended patched version': '권장 패치 버전',
  'Known Vulnerabilities': '알려진 취약점',
  'Vulnerabilities': '취약점',
  'Check for Vulnerabilities': '취약점 검사',
  'Compares the exact package versions in the lockfiles of the open folder with OSV.dev, a public list of known security problems (CVE, GHSA).':
    '연 폴더의 락파일에 적힌 패키지 버전을, 공개된 보안 문제 목록인 OSV.dev(CVE, GHSA)와 비교합니다.',
  'You see the whole list first and can leave packages out.':
    '보내기 전에 전체 목록을 보고 뺄 수 있습니다.',
  'Shows how severe each problem is, the version that fixes it, and the file to edit.':
    '문제마다 얼마나 심각한지, 어느 버전에서 해결됐는지, 어떤 파일을 고치면 되는지 보여 줍니다.',
  'Packages checked': '검사한 패키지',
  'Fixed in {version}': '해결된 버전 {version}',
  'Disk Usage': '용량 확인',
  'No patched version is known': '알려진 패치 버전 없음',
  'Affected projects': '영향받는 프로젝트',
  'Official advisory': '공식 권고',
  Critical: '심각',
  High: '높음',
  Medium: '보통',
  Low: '낮음',
  'Malicious code': '악성 코드',
  'Remote code execution (RCE)': '원격 코드 실행(RCE)',
  'Code execution': '코드 실행',
  'Command injection': '명령어 삽입',
  'Privilege escalation': '권한 상승',
  'Authentication bypass': '인증 우회',
  'Prototype pollution': '프로토타입 오염',
  'Path traversal': '경로 탐색',
  'SQL injection': 'SQL 삽입',
  'Cross-site scripting (XSS)': '크로스 사이트 스크립팅(XSS)',
  'Request forgery (CSRF/SSRF)': '요청 위조(CSRF/SSRF)',
  'Unsafe deserialization': '안전하지 않은 역직렬화',
  'Memory corruption': '메모리 손상',
  'Information exposure': '정보 노출',
  'Denial of service (DoS)': '서비스 거부(DoS)',
  'Cryptographic weakness': '암호화 취약점',
  'Open redirect': '오픈 리다이렉트',
  'Unmaintained package': '유지보수 중단',

  // Folder view of a workspace
  Artifacts: '산출물',
  'Folder view': '폴더 보기',
  'Workspace views': '작업 폴더 보기 방식',
  'Parent folder': '상위 폴더',
  'Show hidden items': '숨김 항목 표시',
  'Filter by name': '이름으로 필터',
  'This folder': '이 폴더',
  'Names in subfolders': '하위 폴더의 이름',
  'Text in files': '파일 내용',
  'Find in this folder': '이름이나 내용 찾기',
  'Where to look': '찾을 곳',
  'Generated folders such as node_modules, and .git, are not searched.': 'node_modules 같은 산출물 폴더와 .git 안은 찾지 않습니다.',
  'Searching…': '찾는 중…',
  '{count} found': '{count}개 찾음',
  'Nothing was found.': '찾은 것이 없습니다.',
  'Nothing was found before the search was stopped.': '중지하기 전까지 찾은 것이 없습니다.',
  'Only the first {count} matches are listed. A longer text finds fewer.': '{count}개까지만 표시했습니다. 더 길게 입력하면 줄어듭니다.',
  'The search was stopped. There can be more matches.': '찾기를 중지했습니다. 더 있을 수 있습니다.',
  'Not searched: {items}': '찾지 않은 것: {items}',
  '{count} files over 10 MB': '10 MB가 넘는 파일 {count}개',
  '{count} items only in the cloud': '클라우드에만 있는 항목 {count}개',
  '{count} excluded folders or other volumes': '제외한 폴더나 다른 볼륨 {count}개',
  '{count} unreadable items': '읽을 수 없는 항목 {count}개',
  '{count} more lines': '{count}줄 더',
  Line: '줄',
  'Sort by': '정렬 기준',
  'View as icons': '아이콘으로 보기',
  'View as list': '목록으로 보기',
  '{count} items': '{count}개 항목',
  '{count} item': '{count}개 항목',
  'Reading the folder…': '폴더를 읽는 중…',
  '{count} items could not be read.': '{count}개 항목을 읽지 못했습니다.',
  'No items match the filter.': '필터와 일치하는 항목이 없습니다.',
  'This folder is empty.': '빈 폴더입니다.',
  'Resize {column}': '{column} 너비 조정',
  'Drag to change the width. Double-click to reset it.':
    '끌어서 너비를 조정합니다. 두 번 클릭하면 원래대로 돌아갑니다.',
  'Folder contents': '폴더 내용',
  Name: '이름',
  // Names a date column and the state of a lockfile.
  Modified: '수정됨',
  'Show {count} more': '{count}개 더 보기',
  'Measuring…': '측정 중…',
  'Not measured': '측정하지 않음',
  Excluded: '제외됨',
  'In the cloud': '클라우드에 있음',
  'Other volume': '다른 볼륨',
  '{size} or more': '{size} 이상',
  'Total size not measured': '전체 크기를 측정하지 않음',
  '{size} or more in total': '전체 {size} 이상',
  '{size} in total': '전체 {size}',
  'Open {name}': '{name} 열기',
  '{name} could run a program when opened. It is shown in its folder instead.':
    '{name}은(는) 열면 프로그램이 실행될 수 있어 열지 않고 폴더에서 위치만 표시했습니다.',
  'Opening it could run a program': '열면 프로그램이 실행될 수 있음',
  'Open with {application}': '{application}에서 열기',
  'Open with the default application': '기본 앱으로 열기',
  'No application on this computer opens this file.': '이 파일을 열 수 있는 앱이 이 컴퓨터에 없습니다.',
  'Only files can be opened.': '파일만 열 수 있습니다.',
  Hidden: '숨김',
  Link: '링크',

  // Workspace artifacts
  All: '전체',
  Age: '경과 기간',
  AGE: '경과 기간',
  MODE: '방식',
  '{count} days': '{count}일',
  '{days} day(s)': '{days}일',
  '{size} total': '총 {size}',
  'Ecosystem filters': '생태계 필터',
  'Filter artifacts': '산출물 필터',
  'Filter workspace artifacts': '작업 폴더 산출물 필터',
  'Clear filter': '필터 지우기',
  'Select {artifact} in {project} for cleanup': '{project}의 {artifact} 정리 대상으로 선택',
  'Artifact inspector': '산출물 상세 정보',
  Inspector: '상세 정보',
  'Close inspector': '상세 정보 닫기',
  'Keep this project': '이 프로젝트 보호',
  'Analyzing workspace': '작업 폴더 분석 중',
  'DustFril is scanning the selected workspace for supported development artifacts.':
    '선택한 작업 폴더에서 지원하는 개발 산출물을 찾고 있습니다.',
  'Workspace analysis failed': '작업 폴더 분석 실패',
  'The workspace could not be analyzed. Choose another workspace or try again.':
    '작업 폴더를 분석하지 못했습니다. 다른 작업 폴더를 고르거나 다시 시도하세요.',
  'Choose a workspace folder and click Analyze Workspace to find supported development artifacts.':
    '작업 폴더를 고르고 작업 폴더 분석을 누르면 지원하는 개발 산출물을 찾습니다.',
  'No supported development artifacts match the current filter.': '현재 필터와 일치하는 개발 산출물이 없습니다.',
  Type: '유형',
  'Sort by {column}': '{column} 기준으로 정렬',
  'This artifact is relatively recent. DustFril did not recommend cleaning it automatically.':
    '비교적 최근에 만든 산출물이라 자동으로 정리를 권장하지 않았습니다.',
  'This artifact was recently modified. DustFril recommends keeping it.':
    '최근에 수정한 산출물입니다. 유지하는 것이 좋습니다.',
  'Needs Review': '검토 필요',
  'Project root': '프로젝트 위치',
  Languages: '언어',
  Runtime: '런타임',
  'Build system': '빌드 시스템',
  Evidence: '근거',
  Path: '경로',
  Kind: '종류',
  '{technology} artifact': '{technology} 산출물',
  'Size on disk': '디스크 사용량',
  'Unknown: files are shared with another location': '알 수 없음: 다른 위치와 공유하는 파일이 있음',
  'Unknown: some content could not be measured': '알 수 없음: 일부 내용을 측정하지 못함',
  'No workspace selected': '선택한 작업 폴더 없음',
  '{path} was not scanned: {reason}': '{path}을(를) 스캔하지 않았습니다: {reason}',
  'The scan was stopped. Only the items measured until then are shown.':
    '스캔을 중지했습니다. 그때까지 측정한 항목만 표시합니다.',
  'Some folders could not be read, so sizes are minimums.': '일부 폴더를 읽지 못해 크기는 최솟값입니다.',

  // Operation states and progress
  Loading: '불러오는 중',
  Complete: '완료',
  Partial: '일부 완료',
  Planned: '예정',
  Error: '오류',
  'Scan progress': '스캔 진행 상황',
  'Scanning…': '스캔 중…',
  'Looking for projects in {folder}…': '{folder}에서 프로젝트를 찾는 중…',
  'Looking for projects…': '프로젝트를 찾는 중…',
  'Measuring artifacts…': '산출물을 측정하는 중…',
  '{folders} folders · {measured} of {found} artifacts · {size} · {seconds} s':
    '폴더 {folders}개 · 산출물 {found}개 중 {measured}개 · {size} · {seconds}초',
  'Inspecting executable integrity…': '실행 파일 무결성을 검사하는 중…',
  'Analyzing workspace…': '작업 폴더를 분석하는 중…',
  'Cleaning selected items…': '선택한 항목을 정리하는 중…',
  'Running supply-chain scan…': '공급망을 스캔하는 중…',
  'Scanning GitHub Actions workflows…': 'GitHub Actions 워크플로를 스캔하는 중…',
  'Loading dependency inventory…': '의존성 목록을 불러오는 중…',
  'Comparing dependency baseline…': '의존성을 기준과 비교하는 중…',
  'Accepting dependency baseline…': '의존성 기준을 저장하는 중…',
  'Clearing history…': '기록을 지우는 중…',
  'Dependency views': '의존성 화면',
  'Cleanup views': '정리 화면',
  'Security tools': '보안 도구',
  'History views': '기록 화면',

  // Risk levels and findings
  None: '없음',
  'No finding': '발견 없음',
  'No findings': '발견 없음',
  Findings: '발견 항목',
  '{count} finding': '발견 {count}건',
  '{count} findings': '발견 {count}건',
  'Highest risk': '최고 위험도',
  '{risk} risk': '위험도 {risk}',
  Source: '출처',
  'Package manager': '패키지 관리자',
  'The latest scan failed: {error}. Showing the previous result until another scan completes.':
    '최근 스캔이 실패했습니다: {error}. 다시 스캔할 때까지 이전 결과를 표시합니다.',

  // Supply chain
  'Scan Supply Chain': '공급망 스캔',
  'The supply-chain scan failed.': '공급망 스캔에 실패했습니다.',
  'No supported lockfile format was inspected for this package manager; the result is partial.':
    '이 패키지 관리자에서 지원하는 락파일을 검사하지 못해 결과가 일부만 나왔습니다.',
  'Supply-chain scan summary': '공급망 스캔 요약',
  'Scan result': '스캔 결과',
  'No input': '검사 대상 없음',
  'Ecosystem / manager': '생태계 / 관리자',
  'Nothing was inspected.': '검사한 항목이 없습니다.',
  'Lockfile status': '락파일 상태',
  Lockfile: '락파일',
  Format: '형식',
  '{count} checked': '{count}개 확인함',
  Clean: '변경 없음',
  Untracked: 'Git에서 추적하지 않음',
  'No supported lockfile was checked. Unsupported or not-applicable package managers are not reported as a missing npm lockfile.':
    '지원하는 락파일을 확인하지 않았습니다. 지원하지 않거나 해당하지 않는 패키지 관리자는 npm 락파일 누락으로 표시하지 않습니다.',
  'Lifecycle scripts': '라이프사이클 스크립트',
  '{shown} of {count} hooks': '훅 {count}개 중 {shown}개',
  'Install and lifecycle hooks found in the workspace. A listed script is not itself a malicious finding.':
    '작업 폴더에서 찾은 설치 및 라이프사이클 훅입니다. 목록에 있다고 해서 악성은 아닙니다.',
  'Findings only': '발견 항목만',
  'Filter lifecycle scripts': '라이프사이클 스크립트 검색',
  'No lifecycle scripts match the filter.': '필터와 일치하는 라이프사이클 스크립트가 없습니다.',
  'No supported lifecycle hooks were found.': '지원하는 라이프사이클 훅을 찾지 못했습니다.',
  'Core risk classification': '위험도 분류',
  'When it runs': '실행 조건',
  'No security finding was reported for this lifecycle hook.': '이 라이프사이클 훅에서는 보안 문제가 발견되지 않았습니다.',
  'Threat type': '위협 유형',
  'When it applies': '적용 조건',
  'Affected versions': '영향받는 버전',
  'All versions': '모든 버전',
  'Known incident': '알려진 사고',
  'What to do': '권장 조치',
  'Suspicious script': '의심스러운 스크립트',
  'Untrusted dependency': '신뢰할 수 없는 의존성',
  'Known malicious package': '알려진 악성 패키지',
  'Missing lockfile': '락파일 없음',
  'Modified lockfile': '변경된 락파일',
  'Untracked lockfile': '추적하지 않는 락파일',
  'Checks the packages, scripts, and lockfiles of the open folder.':
    '연 폴더의 패키지, 스크립트, 락파일을 검사합니다.',
  'Inspecting supply chain inputs': '공급망 검사 중',
  'DustFril is reading supported manifests and lockfiles and applying offline rules.':
    '지원하는 매니페스트와 락파일을 읽어 오프라인 규칙으로 검사하고 있습니다.',
  'Supply-chain inspection failed': '공급망 검사 실패',
  'The required project input could not be inspected. Malformed or unreadable input is not treated as clean.':
    '필요한 프로젝트 파일을 검사하지 못했습니다. 형식이 잘못되었거나 읽을 수 없는 파일은 안전한 것으로 처리하지 않습니다.',
  'Scan completed with a warning': '스캔을 마쳤지만 경고가 있음',
  'The security result is available, but part of the requested scope needs review.':
    '보안 결과는 나왔지만 일부 범위는 직접 확인해야 합니다.',
  'No supported project input found': '지원하는 프로젝트 파일 없음',
  'No supported package manifest, lifecycle script, or lockfile was returned. This is not a clean security verdict.':
    '지원하는 패키지 매니페스트, 라이프사이클 스크립트, 락파일이 없습니다. 안전하다는 뜻은 아닙니다.',
  'No findings in the analyzed inputs': '검사한 파일에서 발견된 문제 없음',
  'Scan completed with zero findings': '스캔 완료, 발견된 문제 없음',
  'The analyzed inputs produced no findings, but the warning above still needs review.':
    '검사한 파일에서는 문제가 없었지만 위의 경고를 확인해야 합니다.',
  'The inspected inputs produced no findings from the supported offline rules.':
    '지원하는 오프라인 규칙으로 검사한 결과 문제가 없었습니다.',

  // Threat explanations
  'File deletion': '파일 삭제',
  'Permission change': '권한 변경',
  'Past supply-chain compromise': '과거 공급망 침해',
  'Unverified source': '검증되지 않은 출처',
  'Unreviewed dependency change': '검토하지 않은 의존성 변경',
  'Runs automatically when this package is installed': '이 패키지를 설치하면 자동으로 실행됨',
  'Runs automatically when this project is installed or packed': '이 프로젝트를 설치하거나 패키징하면 자동으로 실행됨',
  'Runs only when this package is installed from Git': '이 패키지를 Git에서 설치할 때만 실행됨',
  'Runs only when the package is published, not when it is installed':
    '패키지를 배포할 때만 실행되고, 설치할 때는 실행되지 않음',
  'Applies when an affected version is installed or loaded': '영향받는 버전을 설치하거나 불러올 때 해당함',
  'Applies when dependencies are installed or updated': '의존성을 설치하거나 업데이트할 때 해당함',
  'Install with --ignore-scripts until you have checked the script.':
    '스크립트를 확인할 때까지 --ignore-scripts로 설치하세요.',
  'Read the command and every file it runs.': '명령과 명령이 실행하는 모든 파일을 확인하세요.',
  'Review the lockfile diff for unexpected packages, versions, and sources.':
    '락파일의 변경 내용에 예상하지 못한 패키지, 버전, 출처가 있는지 확인하세요.',
  'Confirm that the installed version is a safe one, and replace it if not.':
    '설치된 버전이 안전한지 확인하고, 아니라면 교체하세요.',
  'If an affected version was installed, replace the tokens and passwords used on this computer.':
    '영향받는 버전을 설치한 적이 있다면 이 컴퓨터에서 쓴 토큰과 비밀번호를 교체하세요.',
  'Pin the source to an exact revision, or use a registry release.':
    '출처를 정확한 리비전으로 고정하거나 레지스트리 릴리스를 사용하세요.',
  'Create the lockfile and commit it to Git.': '락파일을 만들어 Git에 커밋하세요.',
  'A download command is chained to local executable code.': '다운로드한 파일을 바로 로컬에서 실행합니다.',
  'Remote content is piped directly to a shell without verification.':
    '원격 콘텐츠를 검증하지 않고 바로 셸로 실행합니다.',
  'PowerShell or a dynamic PowerShell expression can execute untrusted code.':
    'PowerShell 또는 동적 PowerShell 표현식이 신뢰할 수 없는 코드를 실행할 수 있습니다.',
  'The script changes file ownership or executable permissions.': '파일 소유자나 실행 권한을 변경합니다.',
  'The script recursively and forcibly deletes files.': '파일을 하위 폴더까지 강제로 삭제합니다.',
  "Package name matches DustFril's built-in list of historically compromised packages; verify the exact version and replace it if affected.":
    'DustFril에 내장된 침해 이력 목록에 있는 패키지입니다. 정확한 버전을 확인하고, 영향받는 버전이면 교체하세요.',
  'A malicious package with a name similar to babel-cli that sent environment variables to an attacker (2017).':
    'babel-cli와 비슷한 이름으로 환경 변수를 공격자에게 보낸 악성 패키지입니다(2017년).',
  'A malicious package with a name similar to cross-env that sent environment variables to an attacker (2017).':
    'cross-env와 비슷한 이름으로 환경 변수를 공격자에게 보낸 악성 패키지입니다(2017년).',
  'A hijacked maintainer account published versions that installed password-stealing malware (November 2021).':
    '탈취된 관리자 계정으로 비밀번호를 훔치는 악성 코드가 든 버전이 배포되었습니다(2021년 11월).',
  'A hijacked maintainer account published a version that stole npm access tokens (July 2018).':
    '탈취된 관리자 계정으로 npm 접근 토큰을 훔치는 버전이 배포되었습니다(2018년 7월).',
  'A new maintainer added the malicious dependency flatmap-stream to steal cryptocurrency wallets (2018).':
    '새 관리자가 암호화폐 지갑을 훔치려고 악성 의존성 flatmap-stream을 추가했습니다(2018년).',
  'Carried the hidden code that stole cryptocurrency wallets through event-stream (2018).':
    'event-stream을 통해 암호화폐 지갑을 훔치는 코드를 숨기고 있었습니다(2018년).',
  'The maintainer added code that overwrote files by location or wrote protest messages (2022). A hijacked account later published versions that stole credentials (May 2026).':
    '관리자가 접속 지역에 따라 파일을 덮어쓰거나 항의 메시지를 남기는 코드를 추가했습니다(2022년). 이후 탈취된 계정으로 인증 정보를 훔치는 버전이 배포되었습니다(2026년 5월).',
  'A hijacked maintainer account published versions that installed a cryptocurrency miner and stole passwords (October 2021).':
    '탈취된 관리자 계정으로 암호화폐를 채굴하고 비밀번호를 훔치는 버전이 배포되었습니다(2021년 10월).',
  'Expected lockfile is missing; dependency resolution is not reproducible.':
    '필요한 락파일이 없어 의존성을 똑같이 다시 설치할 수 없습니다.',
  'Lockfile differs from the committed Git state; review the dependency changes before installation.':
    '락파일이 Git에 커밋된 내용과 다릅니다. 설치하기 전에 의존성 변경을 검토하세요.',
  'Lockfile is not tracked by Git; dependency resolution can change without review.':
    'Git이 락파일을 추적하지 않아 의존성이 검토 없이 바뀔 수 있습니다.',
  'Dependency lock entry resolves outside the supported public npm registries; review the artifact source.':
    '락파일의 의존성이 지원하는 공개 npm 레지스트리가 아닌 곳을 가리킵니다. 출처를 확인하세요.',
  'Bun lock entry resolves outside the supported public npm registries; review the artifact source.':
    'Bun 락파일의 의존성이 지원하는 공개 npm 레지스트리가 아닌 곳을 가리킵니다. 출처를 확인하세요.',
  'Cargo lock entry resolves outside crates.io; review the source and pinned revision.':
    'Cargo 락파일의 의존성이 crates.io가 아닌 곳을 가리킵니다. 출처와 고정된 리비전을 확인하세요.',
  'Git or GitHub source': 'Git 또는 GitHub',
  'HTTP URL': 'HTTP 주소',
  'HTTPS URL': 'HTTPS 주소',
  'local or workspace source': '로컬 또는 작업 폴더',
  'repository shorthand': '저장소 축약 표기',
  'Git source': 'Git',
  'local path': '로컬 경로',
  'URL source': 'URL',
  'alternate registry': '다른 레지스트리',
  'Symbolic links are not followed; this project was not inspected.':
    '심볼릭 링크는 따라가지 않으므로 이 프로젝트는 검사하지 않았습니다.',
  'Yarn lockfiles are not supported.':
    'Yarn 락파일은 지원하지 않습니다.',
  'The binary bun.lockb format is not supported.':
    '바이너리 형식인 bun.lockb는 지원하지 않습니다.',

  // GitHub Actions
  'GitHub Actions': 'GitHub Actions',
  'Static offline inspection of local workflow files. Nothing is executed, uploaded, or resolved from GitHub.':
    '로컬 워크플로 파일을 오프라인으로 정적 검사합니다. 실행하거나 업로드하거나 GitHub에서 가져오지 않습니다.',
  'Scan Workflows': '워크플로 스캔',
  'The workflow scan failed.': '워크플로 스캔에 실패했습니다.',
  'Workflow scan summary': '워크플로 스캔 요약',
  'Workflows inspected': '검사한 워크플로',
  'Jobs parsed': '분석한 작업',
  'Supported findings': '발견 항목',
  'Workflow overview': '워크플로 개요',
  '{count} parsed': '{count}개 분석함',
  '{count} job': '작업 {count}개',
  '{count} jobs': '작업 {count}개',
  '{count} step': '단계 {count}개',
  '{count} steps': '단계 {count}개',
  '{count} notice': '알림 {count}건',
  '{count} notices': '알림 {count}건',
  Analyzed: '분석함',
  Workflow: '워크플로',
  Job: '작업',
  Step: '단계',
  'job: {job}': '작업: {job}',
  'Workflow scope': '워크플로 전체',
  'Secret reference': '비밀 값 참조',
  'Reference name unavailable': '참조 이름을 알 수 없음',
  'Known sink': '노출 경로',
  'Supported sink': '지원하는 출력 경로',
  'Checks the workflow files of the open folder and of every Git repository in it.':
    '연 폴더와 그 안의 Git 저장소에 있는 워크플로 파일을 검사합니다.',
  'Inspecting workflows': '워크플로 검사 중',
  'DustFril is parsing local workflow structure and applying supported static rules.':
    '로컬 워크플로 구조를 분석하고 지원하는 정적 규칙으로 검사하고 있습니다.',
  'Workflow inspection failed': '워크플로 검사 실패',
  'The workflow files could not be inspected. Malformed or unreadable input is not treated as clean.':
    '워크플로 파일을 검사하지 못했습니다. 형식이 잘못되었거나 읽을 수 없는 파일은 안전한 것으로 처리하지 않습니다.',
  'Command findings': '명령에서 발견된 문제',
  'Suspicious run commands that match a supported rule.': '지원하는 규칙과 일치하는 의심스러운 실행 명령입니다.',
  'Permission findings': '권한에서 발견된 문제',
  'Effective workflow/job token permissions, including exact write scopes.':
    '워크플로와 작업에 적용되는 토큰 권한과 정확한 쓰기 범위입니다.',
  'Secret-exposure findings': '비밀 값 노출',
  'Only direct references reaching supported stdout or network sinks are reported as findings.':
    '표준 출력이나 네트워크로 직접 전달되는 참조만 문제로 표시합니다.',
  'No workflow files found': '워크플로 파일 없음',
  'The open folder and the Git repositories in it have no .github/workflows/*.yml or *.yaml files. That is an empty inspection result, not a clean security verdict.':
    '연 폴더와 그 안의 Git 저장소에 .github/workflows/*.yml, *.yaml 파일이 없습니다. 검사할 것이 없다는 뜻이며, 안전하다는 판정은 아닙니다.',
  'Analysis is partial': '일부만 분석함',
  'Some workflow semantics are outside the supported offline rules. The notices below do not claim those paths are safe or leaked.':
    '일부 워크플로 동작은 오프라인 규칙으로 판단할 수 없습니다. 아래 알림은 안전하거나 유출되었다는 뜻이 아닙니다.',
  'No supported findings in the analyzed paths': '분석한 범위에서 발견된 문제 없음',
  'No supported findings': '발견된 문제 없음',
  'The analyzed portions produced no findings; review the partial-analysis notices before treating the result as complete.':
    '분석한 부분에서는 문제가 없었습니다. 전체 결과로 판단하기 전에 일부 분석 알림을 확인하세요.',
  'The inspected workflows produced no findings from the supported local rules.':
    '지원하는 로컬 규칙으로 검사한 결과 문제가 없었습니다.',
  'Suspicious command': '의심스러운 명령',
  'Token permissions': '토큰 권한',
  'Secret exposure': '비밀 값 노출',
  "Effective token permissions are not declared; repository and event defaults are outside this offline analyzer's scope.":
    '토큰 권한을 선언하지 않았습니다. 저장소와 이벤트의 기본값은 오프라인 검사로 확인할 수 없습니다.',
  'The workflow grants write access to every available GitHub token permission, so a compromised step can act broadly with the token.':
    '워크플로가 GitHub 토큰의 모든 권한에 쓰기를 허용합니다. 한 단계만 침해되어도 토큰을 폭넓게 악용할 수 있습니다.',

  // Dependencies
  'Read-only manifest and lockfile inventory with explicit baseline comparison.':
    '매니페스트와 락파일의 의존성을 읽기 전용으로 보여 주고, 요청할 때 기준과 비교합니다.',
  'Load Inventory': '목록 불러오기',
  'Compare Baseline': '기준과 비교',
  'Accept Baseline': '기준으로 저장',
  'Refreshing the inventory…': '목록을 새로 고치는 중…',
  'Current inventory': '현재 목록',
  '{count} report': '보고서 {count}개',
  '{count} reports': '보고서 {count}개',
  Manifest: '매니페스트',
  'Not reported': '정보 없음',
  'Unrecognized format': '알 수 없는 형식',
  '{ecosystem} resolved packages': '{ecosystem} 확정된 패키지',
  'Unique direct': '직접 의존성',
  'Resolved packages': '확정된 패키지',
  Transitive: '간접',
  Direct: '직접',
  'Duplicate resolved versions': '중복된 버전',
  '{count} package': '패키지 {count}개',
  '{count} packages': '패키지 {count}개',
  'No duplicate resolved versions reported.': '중복된 버전이 없습니다.',
  Package: '패키지',
  Version: '버전',
  Scope: '범위',
  'No resolved package entries are available.': '확정된 패키지 정보가 없습니다.',
  'Baseline comparison': '기준과 비교한 결과',
  'Identity:': '식별자:',
  'Comparison is unavailable because no complete inventory was returned. The stored baseline was not changed.':
    '전체 목록이 없어 비교할 수 없습니다. 저장된 기준은 바뀌지 않았습니다.',
  'No logical dependency changes detected.': '바뀐 의존성이 없습니다.',
  'Unknown package': '알 수 없는 패키지',
  'No package context reported': '패키지 정보 없음',
  'No version reported': '버전 정보 없음',
  'Loading dependency inventory': '의존성 목록 불러오는 중',
  'DustFril is reading supported manifests and lockfiles.': '지원하는 매니페스트와 락파일을 읽고 있습니다.',
  'Dependency inventory failed': '의존성 목록을 불러오지 못함',
  'The inventory could not be read. A parse failure is not treated as zero dependencies.':
    '목록을 읽지 못했습니다. 읽기에 실패한 것을 의존성이 없는 것으로 처리하지 않습니다.',
  'Load the current dependency inventory, or compare it with the stored accepted baseline.':
    '현재 의존성 목록을 불러오거나 저장된 기준과 비교하세요.',
  Added: '추가됨',
  Removed: '제거됨',
  'Version changed': '버전 변경',
  'Source changed': '출처 변경',
  Unsupported: '지원하지 않음',
  Parsed: '분석함',
  Missing: '없음',
  'Baseline created': '기준 생성됨',
  Compared: '비교함',
  'The first complete observation established the baseline. No dependencies are treated as newly added.':
    '처음으로 전체 목록을 읽어 기준으로 저장했습니다. 새로 추가된 것으로 처리한 의존성은 없습니다.',
  'Changes are shown below. Compare does not update the accepted baseline.':
    '변경 내용은 아래와 같습니다. 비교해도 저장된 기준은 바뀌지 않습니다.',
  'The current logical inventory matches the accepted baseline.': '현재 목록이 저장된 기준과 같습니다.',
  'A complete inventory is required before the current state can be compared.':
    '비교하려면 먼저 전체 목록이 필요합니다.',
  'Java dependency analysis is not supported; Maven and Gradle formats require a separate design.':
    'Java 의존성 분석은 지원하지 않습니다(Maven, Gradle).',
  'Dependency analysis is not supported for this ecosystem.': '이 생태계의 의존성 분석은 지원하지 않습니다.',
  'Node dependency reporting requires a package.json manifest.':
    'Node 의존성을 보려면 package.json이 필요합니다.',
  'Rust dependency reporting requires a Cargo.toml manifest.': 'Rust 의존성을 보려면 Cargo.toml이 필요합니다.',
  'Cargo workspace dependency reporting is not supported yet; member manifests require a separate workspace-aware design.':
    'Cargo 워크스페이스의 의존성 보고는 아직 지원하지 않습니다.',
  'This lockfile records resolved packages but does not preserve enough graph context for a trustworthy direct/transitive split.':
    '이 락파일의 정보만으로는 직접 의존성과 간접 의존성을 정확히 구분할 수 없습니다.',
  'Legacy binary bun.lockb is not supported by the dependency report.':
    '이전 바이너리 형식인 bun.lockb는 지원하지 않습니다.',
  'Yarn lockfiles are not supported by the dependency report.': 'Yarn 락파일은 지원하지 않습니다.',
  'The package.json packageManager declares an unsupported package manager.':
    'package.json의 packageManager에 지원하지 않는 패키지 관리자가 지정되어 있습니다.',
  'the inventory is not complete': '목록이 완전하지 않음',

  // Installed size
  'Installed size': '설치 용량',
  'Scanned {date}.': '{date}에 스캔했습니다.',
  'Measure Dependencies': '의존성 측정',
  'Measured {measured} of {total} packages…': '패키지 {total}개 중 {measured}개 측정함…',
  'Looking for installed packages…': '설치된 패키지를 찾는 중…',
  'This starts when the running work is finished.': '진행 중인 작업이 끝나면 시작합니다.',
  'Report views': '정보 화면',
  'Crates and global packages': '크레이트와 전역 패키지',
  'What Cargo, npm, and Bun downloaded for every project, one by one. This list only reports.':
    'Cargo, npm, Bun이 모든 프로젝트에서 함께 쓰려고 받아 둔 것을 하나씩 보여 줍니다. 이 목록은 정보만 보여 줍니다.',
  'No crates or global packages were found.': '크레이트나 전역 패키지를 찾지 못했습니다.',
  'Part of the Cargo caches above.': '위 Cargo 캐시에 이미 포함된 용량입니다.',
  'Open a folder first': '먼저 폴더를 여세요',
  'Project caches': '프로젝트 캐시',
  'Project Caches': '프로젝트 캐시',
  'Scan Project Caches': '프로젝트 캐시 스캔',
  'No project in the open folder has a cache that DustFril knows.':
    '열어 둔 폴더의 프로젝트에는 DustFril이 아는 캐시가 없습니다.',
  'They can be created again. Clean them under Artifacts.': '다시 만들 수 있습니다. ‘산출물’에서 정리하세요.',
  'They may still be needed elsewhere. See the caches under Cleanup.':
    '다른 곳에서 아직 필요할 수 있습니다. ‘정리’의 캐시를 확인하세요.',
  'The open folder: its files, artifacts, and dependencies': '열어 둔 폴더의 파일, 산출물, 의존성',
  'For the whole computer: caches, leftovers, and applications': '컴퓨터 전체의 캐시, 앱이 남긴 파일, 설치된 앱',
  'Dependencies & Caches': '의존성과 캐시',
  'Caches and stores that package managers and build tools such as Cargo, npm, Gradle, Xcode, Go, and CocoaPods share between all projects. Scanning only reads folder sizes.':
    'Cargo, npm, Gradle, Xcode, Go, CocoaPods 같은 패키지 관리자와 빌드 도구가 모든 프로젝트에서 함께 쓰는 캐시입니다. 스캔은 폴더 크기만 읽습니다.',
  'Caches that build tools keep inside the projects of the open folder, such as .next/cache and .gradle. Scanning only reads folder sizes.':
    '.next/cache나 .gradle처럼, 빌드 도구가 열어 둔 폴더의 프로젝트 안에 두는 캐시입니다. 스캔은 폴더 크기만 읽습니다.',
  'Node.js packages installed in the open folder. This page only reports. To free space, remove their folders under Artifacts. Shared downloads are under Cleanup.':
    '열어 둔 폴더에 설치된 Node.js 패키지입니다. 이 화면은 정보만 보여 줍니다. 공간을 확보하려면 ‘산출물’에서 해당 폴더를 지우세요. 함께 쓰는 다운로드는 ‘정리’에 있습니다.',
  'DustFril looks for files that no installed application claims and decides which of them can go. Only file names and records on this Mac are read.':
    '설치된 앱 중 어느 것도 쓰지 않는 파일을 찾아, 지워도 되는지 판단합니다. 이 Mac에 있는 파일 이름과 기록만 읽습니다.',
  'Package metadata and file sizes are read. No package manager is started.':
    '패키지 메타데이터와 파일 크기만 읽습니다. 패키지 관리자를 실행하지 않습니다.',
  'No installed Node.js packages were found.': '설치된 Node.js 패키지를 찾지 못했습니다.',
  'Global {manager} packages': '{manager} 전역 패키지',
  'DustFril cannot tell whether you still use these and never removes them. To remove one yourself:':
    '아직 쓰는지 알 수 없으므로 DustFril은 제거하지 않습니다. 직접 제거하려면 다음 명령을 사용하세요:',
  'Largest packages of {project}': '{project}에서 가장 큰 패키지',
  '{size} in {count} packages': '패키지 {count}개, {size}',
  '{size} or more in {count} packages': '패키지 {count}개, {size} 이상',
  'Compared with {lockfile}: {extra} installed but not recorded, {absent} recorded but not installed (normal for other platforms).':
    '{lockfile}과(와) 비교: 설치되었지만 기록에 없음 {extra}개, 기록에 있지만 설치되지 않음 {absent}개(다른 플랫폼용이면 정상).',
  'the lockfile': '락파일',
  'Not compared with a lockfile. {reason}': '락파일과 비교하지 않았습니다. {reason}',
  '{size} is shared with files outside this folder, such as a package store.':
    '{size}는 패키지 저장소처럼 이 폴더 밖에 있는 파일과 공유합니다.',
  '{count} links to other folders are not measured.': '다른 폴더로 연결된 링크 {count}개는 측정하지 않았습니다.',
  '{count} folders have no readable package metadata.': '폴더 {count}개에는 읽을 수 있는 패키지 메타데이터가 없습니다.',
  '{count} smaller packages take up {size}.': '더 작은 패키지 {count}개가 {size}를 차지합니다.',
  'Packages installed more than once': '두 번 이상 설치된 패키지',
  '{count} copies': '{count}개 사본',
  'installed as {name}': '{name}(으)로 설치됨',
  'not in the lockfile': '락파일에 없음',
  Notes: '비고',
  'Downloaded crates': '다운로드한 크레이트',
  '{size} in {count} crates': '크레이트 {count}개, {size}',
  'Use is unknown, because not every scanned project has a readable lockfile.':
    '스캔한 프로젝트 중 읽을 수 있는 락파일이 없는 것이 있어 사용 여부를 알 수 없습니다.',
  '{size} is not recorded in the {count} lockfiles of your workspaces. Projects elsewhere, installed tools, and offline builds may still need it.':
    '{size}는 작업 폴더의 락파일 {count}개에 기록되어 있지 않습니다. 다른 위치의 프로젝트, 설치된 도구, 오프라인 빌드에 필요할 수 있습니다.',
  'Largest downloaded crates': '가장 큰 다운로드 크레이트',
  '{count} smaller crates take up {size}.': '더 작은 크레이트 {count}개가 {size}를 차지합니다.',
  Crate: '크레이트',
  Lockfiles: '락파일',
  'In a lockfile': '락파일에 있음',
  'Not observed': '확인되지 않음',

  // Executable integrity
  'Restore defaults': '기본값 복원',
  'Run integrity scan': '무결성 스캔 실행',
  'Executable integrity scan controls': '실행 파일 무결성 스캔 설정',
  'Tools to inspect': '검사할 도구',
  '{count} tool selected': '도구 {count}개 선택',
  '{count} tools selected': '도구 {count}개 선택',
  'Additional tool name or path': '추가할 도구 이름 또는 경로',
  '/path/to/tool or tool-name': '/path/to/tool 또는 도구 이름',
  Add: '추가',
  'Executable integrity results': '실행 파일 무결성 결과',
  'Comparing a new scan with the previous result…': '새 스캔을 이전 결과와 비교하는 중…',
  'The latest scan failed: {error}. The result below is from the previous completed scan.':
    '최근 스캔이 실패했습니다: {error}. 아래는 이전에 완료한 스캔 결과입니다.',
  Checked: '확인함',
  'Path / content changes': '경로 / 내용 변경',
  'Signature review': '서명 확인 필요',
  'Not resolved': '찾지 못함',
  'Not available': '정보 없음',
  '{count} bytes': '{count}바이트',
  'Current SHA-256': '현재 SHA-256',
  'Previous SHA-256': '이전 SHA-256',
  'No signature result is available because the target could not be inspected.':
    '대상을 검사하지 못해 서명 결과가 없습니다.',
  'Signature evidence': '서명 정보',
  'Run an explicit scan to establish or compare the local executable-integrity baseline.':
    '스캔을 실행하면 로컬 무결성 기준을 만들거나 비교합니다.',
  'Inspecting developer tools': '개발 도구 검사 중',
  'DustFril is resolving paths, reading metadata, hashing bytes, and collecting supported signature evidence.':
    '경로를 찾고 메타데이터를 읽어 해시를 계산하고, 지원하는 서명 정보를 수집하고 있습니다.',
  'Integrity scan failed': '무결성 스캔 실패',
  'The executable-integrity scan could not be completed.': '실행 파일 무결성 스캔을 마치지 못했습니다.',
  'No tools inspected': '검사한 도구 없음',
  'Select at least one supported developer tool and run the scan again.':
    '지원하는 개발 도구를 하나 이상 선택하고 다시 스캔하세요.',
  'Resolved path': '찾은 경로',
  'Canonical target': '실제 대상',
  'Symlink target': '심볼릭 링크 대상',
  'Previous resolved path': '이전 경로',
  'Observed at': '확인 시각',
  'Signer / publisher': '서명자 / 게시자',
  'Team identifier': '팀 식별자',
  'Verification code': '검증 코드',
  'Verifier message': '검증 메시지',
  'New baseline': '새 기준',
  Unchanged: '변경 없음',
  'Content changed': '내용 변경됨',
  'Resolved path changed': '경로 변경됨',
  'Inspection failed': '검사 실패',
  Valid: '유효함',
  Unsigned: '서명 없음',
  Invalid: '유효하지 않음',
  macOS: 'macOS',
  Windows: 'Windows',
  Linux: 'Linux',
  Other: '기타',
  'codesign accepted the executable signature': 'codesign이 실행 파일 서명을 확인했습니다',
  'codesign accepted the executable signature; signer metadata is unavailable':
    'codesign이 실행 파일 서명을 확인했지만 서명자 정보는 없습니다',
  'codesign found no supported signature': 'codesign이 지원하는 서명을 찾지 못했습니다',
  'codesign rejected the executable signature': 'codesign이 실행 파일 서명을 거부했습니다',
  'codesign could not classify the verification result': 'codesign의 검증 결과를 분류하지 못했습니다',
  'codesign returned an unexpected verification result': 'codesign이 예상하지 못한 검증 결과를 반환했습니다',
  'macOS signature verifier could not be started': 'macOS 서명 검증 도구를 실행하지 못했습니다',
  'The executable could not be inspected': '실행 파일을 검사하지 못했습니다',
  'The executable changed while signature verification was in progress':
    '서명을 검증하는 동안 실행 파일이 바뀌었습니다',
  'Linux does not provide a universal executable code-signature verifier':
    'Linux에는 공통 실행 파일 서명 검증 도구가 없습니다',
  'Windows Authenticode verification is not implemented in this build':
    '이 빌드는 Windows Authenticode 검증을 지원하지 않습니다',
  'No executable code-signature verifier is implemented for this platform':
    '이 플랫폼의 실행 파일 서명 검증은 지원하지 않습니다',
  'no DustFril signature verifier is configured for this platform': '이 플랫폼에서 쓸 수 있는 서명 검증 도구가 없습니다',

  // Labels built from identifiers and file dialogs
  'Suspicious Script': '의심스러운 스크립트',
  'Untrusted Dependency': '신뢰할 수 없는 의존성',
  'Known Malicious Package': '알려진 악성 패키지',
  'Missing Lockfile': '락파일 없음',
  'Modified Lockfile': '변경된 락파일',
  'Untracked Lockfile': '추적하지 않는 락파일',
  'stdout / logging': '표준 출력 / 로그',
  'network request': '네트워크 요청',

  // Folder view: everything inside
  'Checking {name}…': '{name} 확인 중…',
  '{name} was not moved': '{name}: 옮기지 않았습니다',
  '{name} was not moved: {reason}': '{name}: 옮기지 않았습니다. {reason}',
  'Moving {name} to the Trash…': '{name} 휴지통으로 옮기는 중…',
  '{name} is in the Trash. Emptying the Trash frees {size}.':
    '{name}: 휴지통으로 옮겼습니다. 휴지통을 비우면 {size}가 비워집니다.',
  'Folders inside the open folder that a project can create again. Analyze Workspace shows which of them can be removed.':
    '열린 폴더 안에서 프로젝트가 다시 만들 수 있는 폴더입니다. 무엇을 지워도 되는지는 작업 폴더 분석에서 알려 줍니다.',
  'File count': '파일 수',
  'With subfolders': '하위 폴더까지',
  'Looks through everything inside the open folder and lists up to {count} of the largest items. Size and age are hints, not reasons to delete.':
    '열린 폴더 안을 모두 살펴 큰 항목부터 최대 {count}개를 표시합니다. 크기와 기간은 참고 정보이며 삭제해야 할 이유가 아닙니다.',
  'Choose Folder': '폴더 선택',
  '{count} files': '파일 {count}개',
  Show: '표시',
  'Largest files': '가장 큰 파일',
  'Installers and archives': '설치 파일과 압축 파일',
  'Search names': '이름 검색',
  'Minimum size': '최소 크기',
  Any: '제한 없음',
  'Unchanged for': '변경하지 않은 기간',
  'Any time': '제한 없음',
  '1 year': '1년',
  Folder: '폴더',
  'Nothing to show.': '표시할 항목이 없습니다.',
  'changed {date}': '{date} 변경',
  'Project artifact': '프로젝트 산출물',
  'Cargo profile': 'Cargo 프로필',
  'Incremental build data': '증분 빌드 데이터',
  'Git data': 'Git 데이터',
  Installer: '설치 파일',
  Archive: '압축 파일',
  '{count} other volumes were not entered.': '다른 볼륨 {count}개는 확인하지 않았습니다.',
  '{count} items are stored in the cloud.': '항목 {count}개는 클라우드에 있습니다.',
  '{count} folders are excluded.': '폴더 {count}개를 제외했습니다.',

  // Related files and reviews
  'Related files': '관련 파일',
  'Choose a project, file, tool cache, or application to see what provably belongs to it. The item you choose is never selected for you.':
    '프로젝트, 파일, 도구 캐시, 앱을 고르면 확실히 관련된 항목을 보여 줍니다. 고른 항목을 자동으로 선택하지는 않습니다.',
  'Choose a Project or Folder': '프로젝트 또는 폴더 선택',
  'Choose a File or Application': '파일 또는 앱 선택',
  'Choose File or App': '파일 또는 앱 선택',
  'Looking for related files…': '관련 파일을 찾는 중…',
  'DustFril looks only at documented locations. It never searches your disk for similar names.':
    '문서에 나온 위치만 확인합니다. 디스크에서 비슷한 이름을 검색하지 않습니다.',
  'version {version}': '버전 {version}',
  'Nothing else provably belongs to this item.': '확실히 관련된 다른 항목이 없습니다.',
  File: '파일',
  'Developer cache': '개발 도구 캐시',
  Application: '앱',
  'Not supported': '지원하지 않음',
  'Cleanup mode': '정리 방식',
  '{count} not fully measured': '{count}개는 일부만 측정함',
  'Last changed': '마지막 변경',
  'DustFril does not remove this. Use:': 'DustFril은 이 항목을 제거하지 않습니다. 다음을 사용하세요:',
  'Official documentation': '공식 문서',
  'The application creates its cache again. It may start more slowly once.':
    '앱이 캐시를 다시 만듭니다. 처음 한 번은 느리게 시작할 수 있습니다.',
  "Resets the application's settings.": '앱 설정이 초기화됩니다.',
  'The application no longer reopens its last windows.': '앱이 마지막에 열었던 창을 다시 열지 않습니다.',
  'May contain content you created in the application.': '앱에서 만든 콘텐츠가 있을 수 있습니다.',
  "Holds the application's documents, settings, and caches together.": '앱의 문서, 설정, 캐시가 함께 들어 있습니다.',
  'Applications can only be reviewed on macOS. This does not mean that nothing is left behind.':
    '앱 검토는 macOS에서만 가능합니다. 남은 파일이 없다는 뜻은 아닙니다.',
  'Applications from Apple are not reviewed.': 'Apple 앱은 검토하지 않습니다.',
  'Removes the application. Its settings and data stay unless you select them too.':
    '앱을 제거합니다. 설정과 데이터는 함께 선택하지 않으면 남습니다.',
  'Finder, which asks for an administrator when one is needed': 'Finder(필요하면 관리자 권한을 요청함)',
  'Finder, after you checked its contents': '내용을 확인한 뒤 Finder',
  'Only items named after the exact bundle identifier are listed. Shared group containers, login items, and Keychain entries are not looked at.':
    '번들 식별자와 이름이 정확히 일치하는 항목만 표시합니다. 공유 그룹 컨테이너, 로그인 항목, 키체인은 확인하지 않습니다.',
  'It has no application metadata (Contents/Info.plist).': '앱 메타데이터(Contents/Info.plist)가 없습니다.',
  'Its application metadata is not a regular file.': '앱 메타데이터가 일반 파일이 아닙니다.',
  'Its application metadata cannot be read.': '앱 메타데이터를 읽을 수 없습니다.',
  'Its metadata does not describe an application.': '앱을 나타내는 메타데이터가 아닙니다.',
  'Its metadata has no bundle identifier.': '메타데이터에 번들 식별자가 없습니다.',
  'Its bundle identifier is not valid.': '번들 식별자가 올바르지 않습니다.',
  'It is a symbolic link. Choose the item it points to.': '심볼릭 링크입니다. 링크가 가리키는 항목을 선택하세요.',
  'It is neither a file nor a folder.': '파일도 폴더도 아닙니다.',
  'It contains your home folder.': '홈 폴더가 들어 있습니다.',
  'Only this cache is listed. It is shared by every project.': '이 캐시만 표시합니다. 모든 프로젝트가 공유합니다.',
  'Some folders could not be read, so this list may be incomplete.':
    '일부 폴더를 읽지 못해 목록이 완전하지 않을 수 있습니다.',
  'Removes the whole project, including source files that may exist nowhere else.':
    '다른 곳에 없을 수도 있는 소스 파일을 포함해 프로젝트 전체를 제거합니다.',
  'Caches that other projects share are not listed. They are on the Caches tab.':
    '다른 프로젝트와 공유하는 캐시는 표시하지 않습니다. 캐시 탭에서 볼 수 있습니다.',
  'You picked this item': '직접 선택한 항목',
  'The file names this source map in its last line': '파일의 마지막 줄에 이 소스 맵 이름이 있음',
  'Debuggers show the generated code instead of the original source.':
    '디버거가 원본 소스 대신 생성된 코드를 표시합니다.',
  'The bundle holds debug symbols for a binary with this exact name':
    '이 이름과 정확히 일치하는 바이너리의 디버그 심볼이 들어 있음',
  'Crash reports and debuggers lose function names until the next build.':
    '다시 빌드할 때까지 충돌 보고서와 디버거에 함수 이름이 나오지 않습니다.',
  'Removes this file. DustFril does not know whether another copy exists.':
    '이 파일을 제거합니다. 다른 사본이 있는지는 알 수 없습니다.',
  'Only source maps and debug symbols that name this exact file are looked for.':
    '이 파일을 정확히 가리키는 소스 맵과 디버그 심볼만 찾습니다.',
  'The next dependency comparison starts from a new baseline. This is deleted at once and does not go to the Trash.':
    '다음 의존성 비교는 새 기준으로 시작합니다. 휴지통으로 가지 않고 바로 삭제됩니다.',
  'The artifact history of this project starts again. This is deleted at once and does not go to the Trash.':
    '이 프로젝트의 산출물 기록이 처음부터 다시 시작됩니다. 휴지통으로 가지 않고 바로 삭제됩니다.',
  'it contains files committed to Git': 'Git에 커밋된 파일이 들어 있음',
  'it is a symbolic link': '심볼릭 링크임',
  'it no longer exists': '더 이상 존재하지 않음',
  'some of its content is stored in the cloud': '일부 내용이 클라우드에 있음',
  'another volume is mounted inside it': '안에 다른 볼륨이 마운트되어 있음',
  'Git does not ignore this location, so it may hold work you created':
    'Git이 무시하지 않는 위치라 직접 만든 작업물이 있을 수 있음',
  'Ignored by the repository': '저장소에서 무시하는 항목',
  'You marked this folder as Keep.': '보호하도록 지정한 폴더입니다.',

  // Applications, folders, and what removing an item leads to
  LaunchAgent: 'LaunchAgent',
  'Application itself': '앱 본체',
  'Protected area': '보호 영역',
  'High confidence (bundle ID match)': '높은 신뢰도 (Bundle ID 일치)',
  'Medium confidence (app name match · check first)': '중간 신뢰도 (앱 이름 일치 · 확인 필요)',
  'Review related files': '관련 파일 검토',
  'Choose or drop an application, project, file, or folder to see what belongs to it. The item you choose is never selected for you.':
    '앱, 프로젝트, 파일, 폴더를 선택하거나 끌어다 놓으면 함께 정리할 수 있는 항목을 보여 줍니다. 선택한 항목 자체는 자동으로 체크하지 않습니다.',
  'All applications': '앱 목록',
  'Drop the item to review its related files.': '놓으면 관련 파일을 검토합니다.',
  'Drop to open this folder': '놓으면 이 폴더를 엽니다',
  'Another folder can be opened when the running work is finished.':
    '진행 중인 작업이 끝나면 다른 폴더를 열 수 있습니다.',
  'Drop one item at a time.': '한 번에 하나만 끌어다 놓으세요.',
  'Installed applications': '설치된 앱',
  'Search applications': '앱 검색',
  'Recently changed first': '최근 변경 순서',
  'Reading installed applications…': '설치된 앱을 읽는 중…',
  'Applications can only be listed on macOS.': '앱 목록은 macOS에서만 볼 수 있습니다.',
  '{path} could not be read.': '{path}을(를) 읽을 수 없습니다.',
  'No application matches.': '일치하는 앱이 없습니다.',
  'No applications were found.': '앱을 찾지 못했습니다.',
  'Applications from Apple are not listed.': 'Apple 앱은 표시하지 않습니다.',
  'Left out because their metadata could not be read: {count}.': '정보를 읽을 수 없어 제외한 앱: {count}개.',
  'Network cache': '네트워크 캐시',
  'Web content data': '웹 콘텐츠 데이터',
  Logs: '로그',
  'Settings for this Mac': '이 Mac 전용 설정',
  Cookies: '쿠키',
  'Saved windows': '저장된 창 상태',
  'Application scripts': '앱 스크립트',
  'Sandbox container': '샌드박스 컨테이너',
  'The application creates its network cache again.': '앱이 네트워크 캐시를 다시 만듭니다.',
  'Removes data that web content saved in the application. You may be signed out, and content saved only here is lost.':
    '앱 안의 웹 콘텐츠가 저장한 데이터를 제거합니다. 로그아웃될 수 있고, 여기에만 저장된 내용은 사라집니다.',
  'Removes past log files. They can help to explain earlier problems.':
    '지난 로그 파일을 제거합니다. 이전 문제의 원인을 찾을 때 필요할 수 있습니다.',
  'Resets the settings the application keeps only for this Mac.': '이 Mac에만 저장된 앱 설정이 초기화됩니다.',
  'Removes the sign-ins and site settings that the application saved. It creates new cookies the next time you use it.':
    '앱이 저장한 로그인 상태와 사이트 설정을 제거합니다. 다음에 앱을 쓰면 쿠키를 새로 만듭니다.',
  'May sign you out': '로그아웃될 수 있음',
  'You may have to sign in again to the application and to websites opened in it. Have your password and two-step verification ready. Your account and passwords saved in Keychain are not deleted.':
    '앱과 앱에서 연 웹사이트에 다시 로그인해야 할 수 있습니다. 비밀번호와 2단계 인증 수단을 먼저 준비하세요. 계정과 키체인에 저장된 비밀번호는 삭제되지 않습니다.',
  'May hold your own content': '직접 만든 내용이 있을 수 있음',
  'Content saved only here is gone. Back up what you need first.':
    '여기에만 저장된 내용은 사라집니다. 필요한 내용은 먼저 백업하세요.',
  'Resets settings': '설정 초기화',
  'The application starts with its default settings again.': '앱이 기본 설정으로 다시 시작합니다.',
  'Stops background work': '백그라운드 실행 중단',
  'What the application does at login and in the background no longer runs.':
    '로그인할 때와 백그라운드에서 앱이 하던 작업이 더 이상 실행되지 않습니다.',
  'What happens afterwards': '지우면 생기는 일',
  'I understand what happens afterwards ({items}).': '지우면 생기는 일을 확인했습니다({items}).',
  'it holds sign-in data. Review the application it belongs to instead':
    '로그인 정보가 들어 있습니다. 대신 이 파일을 쓰는 앱을 검토하세요',
  'A LaunchAgent, which runs automatically in the background. Removing it stops what the application does at login and in the background.':
    '백그라운드 자동 실행 항목(LaunchAgent)입니다. 제거하면 로그인 시 실행과 백그라운드 동작이 중단됩니다.',
  'Removes scripts the application may run, including any you added.':
    '앱이 실행할 수 있는 스크립트를 제거합니다. 직접 추가한 스크립트도 포함됩니다.',
  "Matches only the application's name. Check that it is not data of another application.":
    '앱 이름 기준 일치 — 다른 앱 데이터인지 확인이 필요합니다.',
  "Matches only the application's name. Check that it is not data of another application. May contain content you created.":
    '앱 이름 기준 일치 — 다른 앱 데이터인지 확인이 필요합니다. 직접 만든 내용이 들어 있을 수 있습니다.',
  "Some items match only the application's name. Check that they are not data of another application.":
    '일부 항목은 앱 이름만 일치합니다. 다른 앱의 데이터가 아닌지 확인하세요.',
  'Removes this folder and everything in it. DustFril does not know whether another copy exists.':
    '이 폴더와 안의 모든 내용을 제거합니다. 다른 사본이 있는지는 알 수 없습니다.',
  'Only items named after the exact bundle identifier or the exact application name are listed. Shared group containers, login items, and Keychain entries are not looked at.':
    'Bundle ID 또는 앱 이름과 정확히 일치하는 항목만 표시합니다. 공유 그룹 컨테이너, 로그인 항목, 키체인은 확인하지 않습니다.',
  'DustFril does not know what this folder is for. Nothing outside it is listed.':
    '이 폴더의 용도는 알 수 없습니다. 폴더 밖의 항목은 표시하지 않습니다.',
  'macOS and other applications share this folder. Choose the application instead.':
    'macOS와 다른 앱이 함께 쓰는 폴더입니다. 대신 앱을 선택하세요.',
  'DustFril does not remove this folder: {reason}.': 'DustFril은 이 폴더를 제거하지 않습니다: {reason}.',
  'it is a shared parent directory': '여러 앱이 함께 쓰는 상위 폴더입니다',
  'it is a system location': '시스템 위치입니다',
  'it is at the top level of the filesystem': '파일 시스템의 최상위 위치입니다',
  'it is a home directory or a volume': '홈 폴더 또는 볼륨입니다',
  'it contains your home directory': '홈 폴더가 들어 있습니다',
  'it may contain credentials or keys': '인증 정보나 키가 들어 있을 수 있습니다',
  'it holds credentials, backups, synchronised data, or installed tools':
    '인증 정보, 백업, 동기화 데이터 또는 설치된 도구가 있는 위치입니다',
  'Named exactly like the application, {name}': '앱 이름 {name}와(과) 정확히 일치합니다',
  'Its name {name} starts with {identifier}.': '이름 {name}이(가) {identifier}.(으)로 시작합니다',
  'Finder, because the folder belongs to another user': 'Finder (다른 사용자가 소유한 폴더입니다)',

  // History
  '{count} activity': '활동 {count}건',
  '{count} activities': '활동 {count}건',
  'Clear History': '기록 지우기',
  'Clearing…': '지우는 중…',
  'Clear Activity History?': '활동 기록을 지울까요?',
  "This removes DustFril's local scan, cleanup, and activity history. It does not delete project files or cleanup artifacts.":
    'DustFril의 로컬 스캔, 정리, 활동 기록을 지웁니다. 프로젝트 파일이나 산출물은 삭제하지 않습니다.',
  'No activity yet': '아직 활동이 없습니다',
  'Scans and cleanup operations will appear here.': '스캔하거나 정리하면 여기에 표시됩니다.',
  'Activity history': '활동 기록',
  Scan: '스캔',
  'Inspect {kind} activity for {target}': '{target}의 {kind} 활동 자세히 보기',
  '{kind} details': '{kind} 상세 정보',
  'History details': '기록 상세 정보',
  'Close history details': '기록 상세 정보 닫기',
  Time: '시간',
  Action: '작업',
  Target: '대상',
  Result: '결과',
  'Target / workspace': '대상 / 작업 폴더',
  'Total size': '전체 크기',
  Items: '항목',
  'Deleted size': '삭제한 크기',
  'Observed free space change': '사용 가능한 용량 변화',
  'Affected targets': '처리한 항목',
  '{count} succeeded': '{count}개 성공',
  '{count} failed': '{count}개 실패',
  '{count} failure': '실패 {count}건',
  '{count} failures': '실패 {count}건',
  '{size} moved to Trash': '{size}를 휴지통으로 이동',
  '{size} deleted': '{size} 삭제',
  'Deleted permanently': '영구 삭제함',
  'Failed: {reason}': '실패: {reason}',
  Success: '성공',
  'Partial failure': '일부 실패',
  Ecosystems: '생태계',
  'Scan access': '스캔 접근 정보',
  Directories: '폴더',
  'Files inspected': '검사한 파일',
  'Metadata files': '메타데이터 파일',
  'Artifact candidates': '산출물 후보',
  'Symlinks skipped': '건너뛴 심볼릭 링크',
  Failures: '실패',
  'Representative failures': '대표 실패 항목',

  // Artifact history
  'Scan access summary': '스캔 접근 요약',
  'What the latest scan of this workspace read. Only counts and a few failed paths are kept.':
    '이 작업 폴더의 마지막 스캔이 무엇을 읽었는지 보여 줍니다. 개수와 실패한 경로 몇 개만 저장합니다.',
  'Scan summary unavailable.': '스캔 요약이 없습니다.',
  'This scan record does not contain bounded access metrics.': '이 스캔 기록에는 접근 정보가 없습니다.',
  'Representative failure samples': '대표 실패 사례',
  'Total failures remain authoritative; displayed paths are bounded representative samples.':
    '전체 실패 수가 정확한 값이며, 표시한 경로는 일부 예시입니다.',
  'Generated artifact snapshots': '산출물 스냅샷',
  '{count} of {limit} retained': '최대 {limit}개 중 {count}개 보관',
  'DustFril retains at most {limit} snapshots per workspace. Opening this view is read-only and does not create a snapshot.':
    '작업 폴더마다 스냅샷을 최대 {limit}개 보관합니다. 이 화면을 여는 것만으로는 스냅샷을 만들지 않습니다.',
  'First retained baseline for this workspace identity. There is no earlier snapshot for a size comparison. If this directory was moved, Core treats it as a new identity and does not match the previous location.':
    '이 작업 폴더의 첫 기준입니다. 크기를 비교할 이전 스냅샷이 없습니다. 폴더를 옮겼다면 새 작업 폴더로 처리하며 이전 위치와 연결하지 않습니다.',
  'The earlier snapshot for this retained entry is no longer available because the history retention limit was reached. No comparison is inferred.':
    '보관 한도를 넘어 이전 스냅샷이 남아 있지 않습니다. 비교 결과를 추정하지 않습니다.',
  'No generated-artifact changes were reported for this snapshot.': '이 스냅샷에서는 산출물이 바뀌지 않았습니다.',
  'Artifact snapshot changes': '산출물 스냅샷 변경 내용',
  State: '상태',
  Previous: '이전',
  Current: '현재',
  Delta: '변화',
  'Loading artifact history': '산출물 기록 불러오는 중',
  'Reading retained scan summaries and generated-artifact snapshots.':
    '보관된 스캔 요약과 산출물 스냅샷을 읽고 있습니다.',
  'Artifact history unavailable': '산출물 기록을 볼 수 없음',
  'DustFril could not read the retained artifact snapshot state.': '보관된 산출물 스냅샷을 읽지 못했습니다.',
  'Choose a workspace to view its scan summary and artifact snapshots.':
    '작업 폴더를 고르면 스캔 요약과 산출물 스냅샷을 볼 수 있습니다.',
  'Scan time': '스캔 시각',
  Operation: '작업 번호',
  'Directories visited': '확인한 폴더',
  'No retained scan activity is available for this workspace. The artifact snapshots below remain available from Core.':
    '이 작업 폴더의 스캔 활동 기록이 없습니다. 아래 산출물 스냅샷은 계속 볼 수 있습니다.',
  'No scan has been run for this workspace identity yet. If this directory was moved, Core treats it as a new identity rather than matching history from its previous location.':
    '이 작업 폴더는 아직 스캔하지 않았습니다. 폴더를 옮겼다면 새 작업 폴더로 처리하며 이전 위치의 기록과 연결하지 않습니다.',
  'No artifact snapshot is available for the latest scan. A snapshot persistence warning may explain why.':
    '최근 스캔의 산출물 스냅샷이 없습니다. 스냅샷 저장 경고에서 이유를 확인할 수 있습니다.',
  'No generated-artifact baseline exists for this workspace identity yet.':
    '이 작업 폴더의 산출물 기준이 아직 없습니다.',
  Completed: '완료',
  'Completed with warnings': '경고와 함께 완료',
  New: '신규',
  'Size increased': '크기 증가',
  'Size decreased': '크기 감소',
  'Comparison unavailable': '비교할 수 없음',

  // Panels that other pages show with the shared components
  'Scanning reads folder sizes. Nothing is changed or sent anywhere.':
    '스캔은 폴더 크기만 읽습니다. 아무것도 바꾸거나 전송하지 않습니다.',
  'No caches were found': '캐시를 찾지 못했습니다',
  'The list below shows what was checked.': '아래 목록에서 확인한 항목을 볼 수 있습니다.',

  // Leftovers of applications
  Leftovers: '남은 파일',
  Leftover: '남은 파일',
  'Leftovers of removed applications': '삭제한 앱이 남긴 파일',
  'Look for leftovers': '남은 파일 찾기',
  'Looking for leftovers…': '남은 파일을 찾는 중…',
  'No leftovers were found': '남은 파일이 없습니다',
  'Every item in the checked folders belongs to something that is installed.':
    '확인한 폴더의 항목은 모두 설치된 앱의 것입니다.',
  'Leftovers can only be looked for on macOS.': '남은 파일은 macOS에서만 찾을 수 있습니다.',
  'Not checked': '확인하지 못함',
  'macOS did not let DustFril read these folders, so they may hold more.':
    'macOS가 이 폴더를 읽지 못하게 해서, 여기에 남은 파일이 더 있을 수 있습니다.',
  'Safe to remove': '지워도 됨',
  'Nothing uses these, and nothing of value is lost.': '아무것도 쓰지 않고, 지워도 잃을 것이 없습니다.',
  'Check first': '확인 후 삭제',
  'These belong to something that is gone, but may hold something you want to keep.':
    '삭제한 앱의 것이지만, 남겨 둘 내용이 있을 수 있습니다.',
  'There is not enough evidence. Leave these alone unless you know what they are.':
    '판단할 근거가 부족합니다. 무엇인지 모르면 그대로 두세요.',
  'Something uses these now.': '지금 쓰이고 있습니다.',
  'Empty folder': '빈 폴더',
  'Broken link': '끊어진 링크',
  'Background item without its program': '프로그램이 없는 백그라운드 항목',
  'A part of it could not be read, so what it holds is not known.': '일부를 읽지 못해 무엇이 들어 있는지 알 수 없습니다.',
  'Not every installed application could be looked for, so its owner may still be there.':
    '설치된 앱을 모두 찾아보지 못해, 이 파일을 쓰는 앱이 아직 있을 수 있습니다.',
  'It changed within the last 30 days, so something may still use it.':
    '최근 30일 안에 바뀌어서, 아직 쓰는 프로그램이 있을 수 있습니다.',
  'Another application of the same maker is installed and may use it.':
    '같은 제작사의 다른 앱이 설치되어 있어, 그 앱이 쓸 수 있습니다.',
  'It holds no files, and no installed application has its name.':
    '파일이 하나도 없고, 이 이름을 쓰는 앱도 설치되어 있지 않습니다.',
  'What it starts is gone, so it can no longer do anything.': '실행할 프로그램이 이미 없어서 아무 일도 하지 못합니다.',
  'Only its name is known, and that does not tell what it belongs to.':
    '이름만 알 수 있고, 그것만으로는 어떤 앱의 것인지 알 수 없습니다.',
  'Its application is gone, but it holds sign-in data.': '앱은 없지만 로그인 정보가 들어 있습니다.',
  'Its application is gone, and it holds only files that a program creates by itself.':
    '앱이 이미 없고, 프로그램이 알아서 만드는 파일만 들어 있습니다.',
  'No application has its identifier, but a command-line tool may still use it.':
    '이 식별자를 쓰는 앱은 없지만, 명령줄 도구가 아직 쓸 수 있습니다.',
  'No application has its identifier, but it holds a program that may still be used.':
    '이 식별자를 쓰는 앱은 없지만, 아직 쓰일 수 있는 프로그램이 들어 있습니다.',
  'Its application is gone, but it may hold something you want to keep.':
    '앱은 이미 없지만, 남겨 둘 내용이 있을 수 있습니다.',
  'Whether something uses it now could not be checked.': '지금 쓰이고 있는지 확인하지 못했습니다.',
  'Removes an empty folder. Nothing is lost.': '빈 폴더를 지웁니다. 잃는 것은 없습니다.',
  'Removes a background item that no longer works. Nothing else changes.':
    '더 이상 작동하지 않는 백그라운드 항목을 지웁니다. 다른 것은 바뀌지 않습니다.',
  'Removes temporary files. A program that needs them creates them again.':
    '임시 파일을 지웁니다. 필요한 프로그램이 있으면 다시 만듭니다.',
  'Show it in Finder and move it to the Trash there. macOS asks for an administrator. If its maker offers an uninstaller, use that instead.':
    'DustFril은 이 항목을 지우지 않습니다. Finder에서 열어 휴지통으로 옮기세요. macOS가 관리자 암호를 묻습니다. 제작사가 제거 프로그램을 제공하면 그것을 쓰세요.',
  'Show its folder in Finder and move it to the Trash there.':
    'DustFril은 링크를 지우지 않습니다. Finder에서 폴더를 열어 휴지통으로 옮기세요.',
  'No installed application has this identifier': '이 식별자를 쓰는 앱이 설치되어 있지 않음',
  'Another application of the same maker is installed': '같은 제작사의 다른 앱이 설치되어 있음',
  'Its owner is not known': '어떤 앱의 것인지 알 수 없음',
  'Applications outside the Applications folders could not be looked for, so DustFril does not know whether an owner is still installed.':
    '응용 프로그램 폴더 밖의 앱을 찾아보지 못해, 남은 파일을 쓰는 앱이 아직 설치되어 있는지 알 수 없습니다.',
  'The records of the macOS installer could not be read, so install dates are missing.':
    'macOS 설치 기록을 읽지 못해 설치 날짜를 표시할 수 없습니다.',
  'it is no longer empty': '더 이상 비어 있지 않음',
  'what it starts is there again': '실행할 프로그램이 다시 생김',
  'an application that may use it is installed now': '이 파일을 쓸 수 있는 앱이 설치됨',
  'It is in use now: {detail}.': '지금 사용 중입니다: {detail}.',
  'A background item uses it: {path}.': '백그라운드 항목이 쓰고 있습니다: {path}.',
  'Signed by {maker}': '{maker}의 서명이 있음',
  'Contains the program {path}': '프로그램이 들어 있음: {path}',
  'Points to {path}, which is gone': '가리키는 대상이 없음: {path}',
  'Installed by {package} on {date}, {present} of {files} files left':
    '{date}에 {package}(으)로 설치됨, 파일 {files}개 중 {present}개 남음',
  'Installed by {package}, {present} of {files} files left':
    '{package}(으)로 설치됨, 파일 {files}개 중 {present}개 남음',

  // Offline explanations of items, see `dictionary/entries.json` in Core
  'What it is': '무엇인가요',
  'Used for': '어디에 쓰이나요',
  'After removing it': '지우면 어떻게 되나요',
  'How to remove it': '어떻게 지우나요',
  'About {name}': '{name} 설명',
  'Only the name matches': '이름만 일치함',
  'Source, checked on {date}': '출처({date} 확인)',
  'DustFril has no explanation for this item.': '이 항목에 대한 설명이 아직 없습니다.',
  'Browser profile': '브라우저 프로필',
  'The browser keeps its profile here': '브라우저가 프로필을 저장하는 위치임',
  'Holds your sign-ins, cookies, history, bookmarks, and extensions together.':
    '로그인 정보, 쿠키, 방문 기록, 북마크, 확장 프로그램이 함께 들어 있습니다.',
  'Lets Korean security programs work together with different web browsers.':
    '한국의 보안 프로그램이 여러 웹 브라우저에서 작동하도록 연결해 줍니다.',
  'Websites of Korean banks and public offices.': '한국의 은행과 공공기관 웹사이트에서 씁니다.',
  'Security programs that need it no longer work in the browser. A website that needs it asks you to install it again.':
    '이 프로그램이 필요한 보안 프로그램이 브라우저에서 작동하지 않습니다. 필요한 웹사이트에 들어가면 다시 설치하라고 안내합니다.',
  'Run UnInstallCrossEX in Applications > CrossEX > touchenex, if it is still there.':
    '응용 프로그램 > CrossEX > touchenex에 UnInstallCrossEX이(가) 남아 있으면 실행하세요.',
  'Protects what you type, such as passwords, from programs that record the keyboard.':
    '비밀번호처럼 키보드로 입력하는 내용을 가로채지 못하게 보호합니다.',
  'Signing in and transfers on websites of Korean banks.': '한국의 은행 웹사이트에서 로그인하거나 이체할 때 씁니다.',
  'A website that needs it asks you to install it again.': '필요한 웹사이트에 들어가면 다시 설치하라고 안내합니다.',
  'Run TKUninstall in Applications > TouchEn nxKey, if it is still there.':
    '응용 프로그램 > TouchEn nxKey에 TKUninstall이(가) 남아 있으면 실행하세요.',
  'Installs and manages the security programs that a bank asks for.':
    '은행이 요구하는 보안 프로그램을 한꺼번에 설치하고 관리합니다.',
  'Run Uninstaller in Applications > Veraport, if it is still there.':
    '응용 프로그램 > Veraport에 Uninstaller이(가) 남아 있으면 실행하세요.',
  'Signs in and signs documents with a Korean joint certificate.': '공동인증서로 로그인하고 전자서명을 합니다.',
  'Run DelfinoUninstaller in Applications > Delfino, if it is still there.':
    '응용 프로그램 > Delfino에 DelfinoUninstaller이(가) 남아 있으면 실행하세요.',
  'Copies certificates between this computer and a phone.': 'PC와 휴대폰 사이에서 인증서를 복사합니다.',
  'Websites of Korean banks, when you move a certificate.': '한국의 은행 웹사이트에서 인증서를 옮길 때 씁니다.',
  'Run UnInstallKSCertRelay in Applications > KSCertRelay, if it is still there.':
    '응용 프로그램 > KSCertRelay에 UnInstallKSCertRelay이(가) 남아 있으면 실행하세요.',
  'Collects information about this computer for a bank to prevent fraud.':
    '금융사기를 막기 위해 이 컴퓨터의 정보를 모아 은행에 제공합니다.',
  'Websites of Korean banks.': '한국의 은행 웹사이트에서 씁니다.',
  'Look for an uninstaller from its maker in Applications.': '응용 프로그램 폴더에 제작사의 제거 프로그램이 있는지 찾아보세요.',
  'Protects certificates that you print from a website against forgery.':
    '웹사이트에서 인쇄하는 증명서의 위조와 변조를 막습니다.',
  'Printing certificates from websites of Korean banks and public offices.':
    '한국의 은행과 공공기관 웹사이트에서 증명서를 인쇄할 때 씁니다.',
  'A firewall that protects this computer during online banking.':
    '인터넷 뱅킹을 하는 동안 이 컴퓨터를 보호하는 방화벽입니다.',
  'Run Uninstaller in Applications > AhnLab > ASTx, if it is still there.':
    '응용 프로그램 > AhnLab > ASTx에 Uninstaller이(가) 남아 있으면 실행하세요.',
  'Protects what you type during online banking.': '인터넷 뱅킹을 하는 동안 키보드로 입력하는 내용을 보호합니다.',
  'Submits and checks the certificate that you sign in with.': '로그인에 쓰는 인증서를 제출하고 검증합니다.',
  'Confirms who you are when you sign in with a Korean joint certificate. Attackers used a security hole in earlier versions.':
    '공동인증서로 로그인할 때 본인인지 확인합니다. 이전 버전의 보안 취약점이 공격에 쓰인 적이 있습니다.',
  'Websites of Korean public offices and banks.': '한국의 공공기관과 은행 웹사이트에서 씁니다.',
  'Transfers files between this computer and a website. Attackers used a security hole in earlier versions.':
    '이 컴퓨터와 웹사이트 사이에서 파일을 전송합니다. 이전 버전의 보안 취약점이 공격에 쓰인 적이 있습니다.',
  'Korean websites for financial and administrative tasks.': '한국의 금융 및 행정 업무 웹사이트에서 씁니다.',
  'You are signed out of websites and lose the settings they saved. Your accounts are not deleted. Removing the whole folder also removes your history, bookmarks, and extensions.':
    '모든 웹사이트에서 로그아웃되고 웹사이트가 저장한 설정이 사라집니다. 계정 자체가 삭제되지는 않습니다. 폴더를 통째로 지우면 방문 기록, 북마크, 확장 프로그램도 함께 사라집니다.',
  'To sign out of one website only, open Chrome > Settings > Privacy and security > Third-party cookies > See all site data and permissions, and delete that website.':
    '웹사이트 한 곳에서만 로그아웃하려면 Chrome > 설정 > 개인 정보 보호 및 보안 > 서드 파티 쿠키 > 모든 사이트 데이터 및 권한 보기에서 그 사이트를 삭제하세요.',
  'To sign out of one website only, open Edge > Settings > Privacy, search, and services > Cookies > See all cookies and site data, and delete that website.':
    '웹사이트 한 곳에서만 로그아웃하려면 Edge > 설정 > 개인 정보, 검색 및 서비스 > 쿠키 > 모든 쿠키 및 사이트 데이터 보기에서 그 사이트를 삭제하세요.',
  'To sign out of one website only, open Firefox > Settings > Privacy & Security, manage the cookies and site data, and remove that website.':
    '웹사이트 한 곳에서만 로그아웃하려면 Firefox > 설정 > 개인 정보 및 보안의 쿠키와 사이트 데이터 관리에서 그 사이트를 삭제하세요.',
  'Everything that Google Chrome saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Google Chrome가 저장한 모든 정보입니다. 웹사이트가 로그인 상태와 설정을 기억해 두는 쿠키도 들어 있습니다.',
  'Every website that you open in Google Chrome.': 'Google Chrome로 여는 모든 웹사이트에 쓰입니다.',
  'Everything that Microsoft Edge saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Microsoft Edge가 저장한 모든 정보입니다. 웹사이트가 로그인 상태와 설정을 기억해 두는 쿠키도 들어 있습니다.',
  'Every website that you open in Microsoft Edge.': 'Microsoft Edge로 여는 모든 웹사이트에 쓰입니다.',
  'Everything that Firefox saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Firefox가 저장한 모든 정보입니다. 웹사이트가 로그인 상태와 설정을 기억해 두는 쿠키도 들어 있습니다.',
  'Every website that you open in Firefox.': 'Firefox로 여는 모든 웹사이트에 쓰입니다.',

  // Web search for an unknown item
  'Look it up on the web…': '웹에서 찾아보기…',
  'Search words': '검색어',
  'Search in the browser': '브라우저에서 검색',
  'The browser could not be opened.': '브라우저를 열지 못했습니다.',

  // Sentences Core composes, see `messageTemplates`
  '{reason} Lifecycle hook: {hook}.': '{reason} 라이프사이클 훅: {hook}.',
  'Dependency uses a non-registry source ({source}); review and pin the source before installation.':
    '레지스트리가 아닌 출처({source})를 쓰는 의존성입니다. 설치하기 전에 출처를 확인하고 고정하세요.',
  'Cargo dependency uses a non-crates.io source ({source}); review the source and pin the revision.':
    'crates.io가 아닌 출처({source})를 쓰는 Cargo 의존성입니다. 출처를 확인하고 리비전을 고정하세요.',
  'Bun lock entry uses a non-registry source ({source}); review the resolved package.':
    'Bun 락파일의 의존성이 레지스트리가 아닌 출처({source})를 씁니다. 설치되는 패키지를 확인하세요.',
  'Permission mapping contains an unsupported level or scope; effective write scope is unresolved ({detail})':
    '권한 설정에 지원하지 않는 수준이나 범위가 있어 쓰기 범위를 확인할 수 없습니다({detail})',
  'The workflow grants write access to multiple token scopes ({scopes}), broadening what a compromised step can modify.':
    '워크플로가 여러 토큰 범위({scopes})에 쓰기를 허용합니다. 한 단계가 침해되면 바꿀 수 있는 대상이 넓어집니다.',
  'The workflow grants write access to the narrow token scope {scope}; review whether that write capability is required.':
    '워크플로가 토큰 범위 {scope}에 쓰기를 허용합니다. 쓰기 권한이 꼭 필요한지 확인하세요.',
  'Permission declaration {value} is unsupported; effective token scope is unresolved.':
    '권한 선언 {value}은(는) 지원하지 않아 토큰 범위를 확인할 수 없습니다.',
  'Secret reference {reference} is used in step {step} outside the supported direct stdout/network sink forms; its flow is unresolved.':
    '비밀 값 참조 {reference}이(가) {step}단계에서 쓰이지만, 표준 출력이나 네트워크로 직접 전달되는 형태가 아니어서 어디로 가는지 확인할 수 없습니다.',
  'Secret reference {reference} is available as environment variable {name} in step {step}, but no supported direct sink was proven; indirect script flow is unresolved.':
    '비밀 값 참조 {reference}을(를) {step}단계에서 환경 변수 {name}(으)로 쓸 수 있습니다. 직접 노출되는 경로는 없었지만 스크립트를 통한 간접 노출은 확인할 수 없습니다.',
  'GitHub secret reference {reference} is passed directly to a supported {sink} sink.':
    'GitHub 비밀 값 참조 {reference}이(가) {sink}(으)로 직접 전달됩니다.',
  'Expected {lockfile} is missing; resolved and transitive dependency counts are unknown.':
    '{lockfile} 파일이 없어 확정된 패키지와 간접 의존성 수를 알 수 없습니다.',
  '{ecosystem} dependency baseline comparison skipped: {reason}':
    '{ecosystem} 의존성을 기준과 비교하지 않았습니다: {reason}',
  'codesign returned an unclassified verification failure (exit code {code})':
    'codesign이 분류할 수 없는 검증 오류를 반환했습니다(종료 코드 {code})',
  'no PATH candidate found for {tool}': 'PATH에서 {tool}을(를) 찾지 못했습니다',
  'resolved target for {tool} is not a regular file: {path}': '{tool}의 실제 대상이 일반 파일이 아닙니다: {path}',
  'resolved target for {tool} is not executable: {path}': '{tool}의 실제 대상을 실행할 수 없습니다: {path}',
  'Its metadata names it {identifier}': '메타데이터의 식별자가 {identifier}임',
  'Named exactly {identifier}': '이름이 {identifier}과(와) 정확히 일치함',
  'Saved for exactly {path}': '정확히 {path}에 대해 저장됨',
  'Dependency baselines were not read: {error}': '의존성 기준을 읽지 못했습니다: {error}',
  'Artifact snapshots were not read: {error}': '산출물 스냅샷을 읽지 못했습니다: {error}',
  '{path} is excluded from scans': '{path}은(는) 스캔에서 제외되어 있음',
  'already included in {path}': '이미 {path}에 포함되어 있음',
  '{reason} ({kind})': '{reason} ({kind})',

  // Executable integrity: accepting a change
  'A changed path or hash is integrity evidence for review, not proof of malware or compromise. Unsigned, invalid, and unsupported signature states are reported as evidence only. A change is reported again on every scan until you accept it.':
    '경로나 해시가 바뀐 것은 확인해 볼 근거일 뿐, 악성코드나 침해의 증거가 아닙니다. 서명 없음, 잘못된 서명, 지원 안 함도 참고 정보로만 표시합니다. 바뀐 내용은 받아들일 때까지 스캔할 때마다 다시 알립니다.',
  'Compare developer tools with the local baseline. DustFril looks in PATH and the usual install folders. Reads metadata and bytes only; never launches a tool.':
    '개발 도구를 저장된 기준과 비교합니다. PATH와 일반적인 설치 폴더에서 찾습니다. 메타데이터와 내용만 읽고 도구를 실행하지 않습니다.',
  'The change was not accepted: {error}': '변경을 받아들이지 못했습니다: {error}',
  'Accept it only if you know why it changed, for example after an update. This path and hash become the new baseline.':
    '업데이트처럼 바뀐 이유를 알 때만 받아들이세요. 지금의 경로와 해시가 새 기준이 됩니다.',
  'Accept this change': '이 변경 받아들이기',
  'Accept the change of {tool}': '{tool} 변경 받아들이기',
  'Review again: {tool} changed since it was checked': '{tool}이(가) 검사한 뒤에 또 바뀌었습니다. 다시 스캔하세요.',

  // Damaged activity history
  'The activity history {path} cannot be read: {error}': '활동 기록 파일 {path}을(를) 읽을 수 없습니다: {error}',
  'Until this is solved, no new activity is recorded. DustFril can keep the damaged file under another name and start a new history.':
    '해결할 때까지 새 활동이 기록되지 않습니다. 깨진 파일은 다른 이름으로 남겨 두고 새 기록을 시작할 수 있습니다.',
  'The earlier activity will no longer be shown here. Continue?': '이전 활동은 더 이상 여기에 표시되지 않습니다. 계속할까요?',
  'Keep the file and start over': '파일을 남기고 새로 시작',
  'Start a new history…': '새 기록 시작…',
  'A new history was started. The damaged file was kept as {path}.':
    '새 기록을 시작했습니다. 깨진 파일은 {path}에 남겨 두었습니다.',

  // More applications, see `dictionary/entries.json` in Core
  'Quit the app first. If you still use it, reset it from its own settings instead.':
    '먼저 앱을 종료하세요. 계속 사용한다면 앱의 설정에서 초기화하는 편이 좋습니다.',
  'Move the app to the Trash first, if it is still installed.': '앱이 아직 설치되어 있으면 먼저 앱을 휴지통으로 옮기세요.',
  'Runs Linux containers on this computer. This is where it keeps them.':
    '이 컴퓨터에서 리눅스 컨테이너를 실행합니다. 컨테이너가 저장되는 곳입니다.',
  'Developing and running servers and databases in containers.': '컨테이너로 서버와 데이터베이스를 개발하고 실행할 때 사용합니다.',
  'Containers, images, and volumes are lost, including databases stored in them. They cannot be restored.':
    '컨테이너, 이미지, 볼륨이 사라지며 그 안에 저장한 데이터베이스도 함께 사라집니다. 되살릴 수 없습니다.',
  'Save important data from your containers first. Then use Uninstall in the Troubleshoot menu of Docker Desktop.':
    '컨테이너의 중요한 데이터를 먼저 저장하세요. 그런 다음 Docker Desktop의 Troubleshoot 메뉴에서 Uninstall을 사용하세요.',
  'Settings and saved state of the Visual Studio Code editor.': '편집기 Visual Studio Code의 설정과 저장된 상태입니다.',
  'Writing code in Visual Studio Code.': 'Visual Studio Code로 코드를 작성할 때 사용합니다.',
  'The editor starts as if it was new. Settings and unsaved files that it kept are lost. Your projects are not affected.':
    '편집기가 새로 설치한 상태로 시작합니다. 설정과 편집기가 보관하던 저장하지 않은 파일이 사라집니다. 프로젝트는 그대로입니다.',
  'Settings, plugins, caches, and logs of JetBrains editors such as IntelliJ IDEA and PyCharm. Each version has its own folder.':
    'IntelliJ IDEA, PyCharm 같은 JetBrains 편집기의 설정, 플러그인, 캐시, 로그입니다. 버전마다 폴더가 따로 있습니다.',
  'Writing code in a JetBrains editor.': 'JetBrains 편집기로 코드를 작성할 때 사용합니다.',
  'The editors lose their settings and plugins and build their caches again. Your projects are not affected.':
    '편집기의 설정과 플러그인이 사라지고 캐시를 다시 만듭니다. 프로젝트는 그대로입니다.',
  'Remove only folders of versions that you no longer use.': '더 이상 쓰지 않는 버전의 폴더만 지우세요.',
  'You are signed out of the app and its settings on this computer are lost. What is stored in your account stays.':
    '앱에서 로그아웃되고 이 컴퓨터의 앱 설정이 사라집니다. 계정에 저장된 내용은 그대로입니다.',
  'Data that the Slack app keeps on this computer.': 'Slack 앱이 이 컴퓨터에 저장하는 데이터입니다.',
  'Team chat in the Slack app.': 'Slack 앱으로 팀과 대화할 때 사용합니다.',
  'Data that the Notion app keeps on this computer.': 'Notion 앱이 이 컴퓨터에 저장하는 데이터입니다.',
  'Notes and documents in the Notion app.': 'Notion 앱의 메모와 문서에 사용합니다.',
  'Settings, cache, and downloaded music of the Spotify app.': 'Spotify 앱의 설정, 캐시, 내려받은 음악입니다.',
  'Listening to music in the Spotify app.': 'Spotify 앱으로 음악을 들을 때 사용합니다.',
  'You sign in again and download music and podcasts for offline listening again.':
    '다시 로그인하고, 오프라인으로 들을 음악과 팟캐스트를 다시 내려받아야 합니다.',
  'Data that the Microsoft Teams app keeps on this computer.': 'Microsoft Teams 앱이 이 컴퓨터에 저장하는 데이터입니다.',
  'Meetings and chat in Microsoft Teams.': 'Microsoft Teams의 회의와 채팅에 사용합니다.',
  'Data that Word, Excel, PowerPoint, and Outlook share. It can include the mail that Outlook keeps on this computer.':
    'Word, Excel, PowerPoint, Outlook이 함께 쓰는 데이터입니다. Outlook이 이 컴퓨터에 보관하는 메일이 들어 있을 수 있습니다.',
  'Working in Microsoft Office apps.': 'Microsoft Office 앱을 사용할 때 필요합니다.',
  'Office apps lose their settings. Outlook data that is only on this computer is lost.':
    'Office 앱의 설정이 사라집니다. 이 컴퓨터에만 있는 Outlook 데이터도 사라집니다.',
  'Remove the Office apps first, and back up Outlook data that you need.':
    'Office 앱을 먼저 지우고, 필요한 Outlook 데이터는 백업하세요.',
  'Looks for updates of Microsoft apps and installs them.': 'Microsoft 앱의 업데이트를 찾아 설치합니다.',
  'Keeping apps such as Word and Excel up to date.': 'Word, Excel 같은 앱을 최신 상태로 유지할 때 사용합니다.',
  'Microsoft apps no longer update by themselves, which also means no security fixes.':
    'Microsoft 앱이 저절로 업데이트되지 않아 보안 수정도 받지 못합니다.',
  'Keep it while you use Microsoft apps.': 'Microsoft 앱을 사용하는 동안에는 그대로 두세요.',
  'Looks for updates of Google apps and installs them. It is also called Keystone.':
    'Google 앱의 업데이트를 찾아 설치합니다. Keystone이라고도 합니다.',
  'Keeping apps such as Google Chrome up to date.': 'Google Chrome 같은 앱을 최신 상태로 유지할 때 사용합니다.',
  'Google apps may no longer update by themselves, which also means no security fixes.':
    'Google 앱이 저절로 업데이트되지 않을 수 있으며, 그러면 보안 수정도 받지 못합니다.',
  'Keep it while you use Google apps such as Chrome.': 'Chrome 같은 Google 앱을 사용하는 동안에는 그대로 두세요.',
  'Data of the Ollama app, which runs AI models on this computer.': '이 컴퓨터에서 AI 모델을 실행하는 Ollama 앱의 데이터입니다.',
  'Running AI models without a network connection.': '네트워크 없이 AI 모델을 실행할 때 사용합니다.',
  'The app loses its settings. Models are in the .ollama folder of your home folder and stay there.':
    '앱 설정이 사라집니다. 모델은 홈 폴더의 .ollama 폴더에 있으며 그대로 남습니다.',
  'Settings and logs of Unity Hub, which manages Unity versions and projects.':
    'Unity 버전과 프로젝트를 관리하는 Unity Hub의 설정과 로그입니다.',
  'Making games with Unity.': 'Unity로 게임을 만들 때 사용합니다.',
  'Unity Hub loses its settings on this computer. Your project folders are not in it.':
    '이 컴퓨터의 Unity Hub 설정이 사라집니다. 프로젝트 폴더는 여기에 없습니다.',
  'The game folder of Minecraft: Java Edition. It holds your worlds, settings, and resource packs.':
    'Minecraft: Java Edition의 게임 폴더입니다. 직접 만든 월드, 설정, 리소스 팩이 들어 있습니다.',
  'Playing Minecraft: Java Edition.': 'Minecraft: Java Edition을 플레이할 때 사용합니다.',
  'Your single-player worlds are lost and cannot be downloaded again.': '혼자 플레이하던 월드가 사라지며 다시 내려받을 수 없습니다.',
  'Copy the saves folder inside it to another place first.': '안에 있는 saves 폴더를 먼저 다른 곳에 복사하세요.',

  // More developer caches
  'Go build cache': 'Go 빌드 캐시',
  'Go module cache': 'Go 모듈 캐시',
  'Downloaded pods': '다운로드한 Pod',
  'Swift package cache': 'Swift 패키지 캐시',
  'Downloaded Dart packages': '다운로드한 Dart 패키지',
  'NuGet packages': 'NuGet 패키지',
  'NuGet download cache': 'NuGet 다운로드 캐시',
  'Composer cache': 'Composer 캐시',
  'Downloaded Deno modules': '다운로드한 Deno 모듈',
  'npm packages for Deno': 'Deno용 npm 패키지',
  'Nuxt generated files': 'Nuxt 생성 파일',
  'SvelteKit generated files': 'SvelteKit 생성 파일',
  'Astro build cache': 'Astro 빌드 캐시',
  'Swift packages': 'Swift 패키지',
  'Dart and Flutter': 'Dart 및 Flutter',
  'The next Go builds and tests start from scratch and take longer.':
    '다음 Go 빌드와 테스트가 처음부터 다시 실행되어 더 오래 걸립니다.',
  'Go downloads modules again. Offline builds fail until then.': 'Go가 모듈을 다시 내려받습니다. 그전까지 오프라인 빌드는 실패합니다.',
  'CocoaPods downloads pods again at the next install. Installed projects keep their files.':
    'CocoaPods가 다음 설치 때 Pod를 다시 내려받습니다. 이미 설치된 프로젝트의 파일은 그대로입니다.',
  'Swift and Xcode download packages again. Offline builds can fail until then.':
    'Swift와 Xcode가 패키지를 다시 내려받습니다. 그전까지 오프라인 빌드가 실패할 수 있습니다.',
  'Dart and Flutter projects do not build until you run pub get again, which downloads the packages.':
    'pub get을 다시 실행해 패키지를 내려받기 전까지 Dart와 Flutter 프로젝트가 빌드되지 않습니다.',
  '.NET projects do not build until you restore them again, which downloads the packages.':
    '복원을 다시 실행해 패키지를 내려받기 전까지 .NET 프로젝트가 빌드되지 않습니다.',
  'NuGet downloads package lists again.': 'NuGet이 패키지 목록을 다시 내려받습니다.',
  'Composer downloads packages again. Installed projects keep their files.':
    'Composer가 패키지를 다시 내려받습니다. 이미 설치된 프로젝트의 파일은 그대로입니다.',
  'Deno downloads modules again. Offline runs fail until then.': 'Deno가 모듈을 다시 내려받습니다. 그전까지 오프라인 실행은 실패합니다.',
  'Nuxt creates the folder again at the next start or build.': 'Nuxt가 다음 시작이나 빌드 때 폴더를 다시 만듭니다.',
  'SvelteKit creates the folder again at the next start or build.': 'SvelteKit이 다음 시작이나 빌드 때 폴더를 다시 만듭니다.',

  // Putting items back from the Trash
  'Put back {path}': '{path} 되돌리기',
  'Putting back…': '되돌리는 중…',
  'Only the first {count} items are listed. The others can be put back from the Trash in Finder.':
    '처음 {count}개만 표시합니다. 나머지는 Finder의 휴지통에서 되돌릴 수 있습니다.',
  'The Trash holds another item under this name now': '휴지통에 같은 이름의 다른 항목이 있습니다',
  'It is no longer in the Trash. The Trash was probably emptied': '휴지통에 더 이상 없습니다. 휴지통을 비운 것 같습니다',
  'Its old place is not known': '원래 위치를 알 수 없습니다',
  'Its old folder {path} does not exist anymore': '원래 있던 폴더 {path}이(가) 더 이상 없습니다',
  'Something else is at its old place now. Nothing was replaced': '원래 위치에 다른 항목이 있습니다. 아무것도 덮어쓰지 않았습니다',
  'The item in the Trash changed. Nothing was put back': '휴지통의 항목이 바뀌었습니다. 되돌리지 않았습니다',
  'Finder can put it back from the Trash. DustFril could not: {reason}':
    'Finder의 휴지통에서 되돌릴 수 있습니다. DustFril은 되돌리지 못했습니다: {reason}',
  'This cleanup is no longer in the history': '이 정리 기록이 더 이상 없습니다',
  'DustFril does not know where this item was': '이 항목이 원래 어디 있었는지 알 수 없습니다',

  // Putting items back from the Trash, actions
  'Put back': '되돌리기',
  'Back at its old place': '원래 위치로 되돌림',

  // Overview of what can be removed
  'What can be removed': '지울 수 있는 것',
  'Check everything': '전체 확인',
  'Check everything again': '전체 다시 확인',
  'Compares package versions with the public list OSV.dev. Only names and versions are sent, after you agree.':
    '패키지 버전을 공개 취약점 목록 OSV.dev와 비교합니다. 동의한 뒤에 이름과 버전만 보냅니다.',
  'Pause': '일시 중지',
  'Continue checking': '이어서 확인',
  '{current} of {total}': '{total}개 중 {current}번째',
  'Holds all images and volumes. Never delete it yourself.':
    '모든 이미지와 볼륨이 들어 있습니다. 직접 지우지 마세요.',
  'Executable integrity summary': '실행 파일 무결성 요약',
  Advisory: '보안 권고',
  'Pick the app to delete. Its settings, caches, and data are listed with it.':
    '삭제할 앱을 고르세요. 설정, 캐시, 데이터도 함께 보여 줍니다.',
  'Drop an item here, or choose one.': '항목을 여기로 끌어다 놓거나 선택하세요.',
  'Nothing is changed or sent anywhere.': '확인만 합니다. 아무것도 바꾸거나 전송하지 않습니다.',
  'The check is paused, so there may be more than what is shown.': '확인을 일시 중지했으므로 표시된 것보다 더 있을 수 있습니다.',
  'Not every check is complete, so there may be more than what is shown.':
    '일부 확인이 끝나지 않았습니다. 표시된 것보다 더 있을 수 있습니다.',
  'Checks': '확인 항목',
  'Not checked yet': '아직 확인하지 않음',
  'Checking…': '확인 중…',
  'Nothing found': '없음',
  'Item': '항목',
  'Found in': '찾은 곳',
  'Still checking': '확인하는 중',
  'Not fully checked': '다 확인하지 못함',
  'Everything, by where it was found:': '전체를 찾은 곳별로:',
  'Found in:': '찾은 곳:',
  'Nothing found so far': '아직 발견되지 않음',
  '{name}: {size} in {count}': '{name}: {count}개, {size}',
  'These can go, but something may still need them. Read what happens afterwards first.':
    '지울 수 있지만 아직 필요할 수 있습니다. 지운 뒤 어떻게 되는지 먼저 읽어 보세요.',

  // Overview of what can be removed, states
  'Not complete': '일부만 확인함',

  // conda, Android, and containers
  'No installed application of its maker was found. DustFril does not look inside, and it can hold documents.':
    '이 제작사의 설치된 앱을 찾지 못했습니다. DustFril은 안을 들여다보지 않으며, 문서가 들어 있을 수 있습니다.',
  'Show it in Finder and look inside first. Then move it to the Trash there.':
    'Finder에서 표시해 먼저 안을 확인하세요. 그다음 Finder에서 휴지통으로 옮기세요.',

  // Stopping, progress, and errors
  'Other projects may rely on some of these items.': '다른 프로젝트가 이 항목 중 일부를 쓰고 있을 수 있습니다.',
  "DustFril's saved state is deleted immediately. It does not go to the Trash.":
    'DustFril이 저장한 상태는 바로 삭제됩니다. 휴지통으로 가지 않습니다.',
  'Partial result': '일부만 표시',
  'Earlier result': '이전 결과',
  'Changed since': '이후 변경됨',
  'The scan was stopped. Only what was measured until then is shown, and sizes are minimums.':
    '스캔을 중지했습니다. 그때까지 측정한 것만 표시하며, 크기는 최솟값입니다.',
  'The scan was stopped. Only the caches measured until then are shown.':
    '스캔을 중지했습니다. 그때까지 측정한 캐시만 표시합니다.',
  'Stopped': '중지됨',
  'Stopped before it finished. No new result was produced.': '끝나기 전에 중지했습니다. 새 결과는 없습니다.',
  'The latest check was stopped. The result below is from the check before it.':
    '최근 검사는 중지했습니다. 아래 결과는 그 이전 검사의 결과입니다.',
  'The check was stopped': '검사를 중지했습니다',
  'It did not finish, so there is no result. This does not mean that nothing was found.':
    '끝나지 않아 결과가 없습니다. 문제가 없다는 뜻이 아닙니다.',
  'Checked {checked} of {total} items…': '{total}개 항목 중 {checked}개 확인함…',

  // Pages that were still in English
  'Primary navigation': '주요 메뉴',
  'Color theme': '화면 색상',
  'Storage summary, largest artifacts, and recent activity': '용량 요약, 가장 큰 산출물, 최근 활동',
  'Offline supply-chain, GitHub Actions, and executable integrity inspection':
    '오프라인 공급망, GitHub Actions, 실행 파일 무결성 검사',
  'Workspace activity log and generated-artifact snapshot history': '작업 폴더 활동 기록과 산출물 스냅샷 기록',
  'Cleanup outcome': '정리 결과',
  'Free space fell by {size} during the cleanup. Other activity on the disk also affects this.':
    '정리하는 동안 여유 공간이 {size} 줄었습니다. 디스크의 다른 작업도 이 값에 영향을 줍니다.',
  'Free space rose by {size} during the cleanup. Other activity on the disk also affects this.':
    '정리하는 동안 여유 공간이 {size} 늘었습니다. 디스크의 다른 작업도 이 값에 영향을 줍니다.',
  'Remove {path} from saved workspaces': '저장한 작업 폴더에서 {path} 제거',
  'Remove {path} from {list}': '{list}에서 {path} 제거',
  'Low space warning for {path}': '{path}의 공간 부족 경고',
  'Choose Workspace': '작업 폴더 선택',
  'Choose a Folder to Keep': '보호할 폴더 선택',
  'Choose a Folder to Exclude': '제외할 폴더 선택',
  'Choose a Project': '프로젝트 선택',
  'Measured {measured} of {total} caches…': '캐시 {total}개 중 {measured}개 측정함…',
  'Looking for caches…': '캐시를 찾는 중…',
  'Tools without a measured cache': '캐시를 측정하지 않은 도구',
  'Found': '찾음',
  'Not found': '찾지 못함',
  'Copy command': '명령 복사',
  'Type in a terminal':
    '터미널에 입력',
  'Nothing runs until you press Enter there.':
    '터미널에서 Enter를 누르기 전에는 실행되지 않습니다.',
  'The terminal is open. The command is copied, so paste it there.':
    '터미널을 열었습니다. 명령을 복사해 두었으니 붙여 넣으세요.',
  'The terminal is open. Copy the command and paste it there.':
    '터미널을 열었습니다. 명령을 복사해서 붙여 넣으세요.',
  'Unknown size': '크기 알 수 없음',
  'Context': '컨텍스트',
  '{name} (not on this computer)': '{name} (이 컴퓨터가 아님)',
  'What a running Docker on this computer says it uses. DustFril never starts Docker and removes nothing from it.':
    '이 컴퓨터에서 실행 중인 Docker가 알려 주는 사용량입니다. DustFril은 Docker를 시작하지 않고, Docker에서 아무것도 삭제하지 않습니다.',
  'Docker is asked two read-only questions. Containers are not started.':
    'Docker에 읽기 전용 질문 두 가지만 합니다. 컨테이너는 시작하지 않습니다.',
  'Images': '이미지',
  'Containers': '컨테이너',
  'Build cache': '빌드 캐시',
  'On this Mac': '이 Mac에서',
  'Docker keeps its data in a virtual disk. Space you free inside Docker is not always given back to macOS. Never delete the disk itself: it holds all images and volumes.':
    'Docker는 데이터를 가상 디스크에 보관합니다. Docker 안에서 비운 공간이 항상 macOS로 돌아오지는 않습니다. 가상 디스크 자체는 절대 삭제하지 마세요. 모든 이미지와 볼륨이 들어 있습니다.',
  'Inside Docker': 'Docker 안',
  'Rounded by Docker. “Reclaimable” is Docker’s word for data that no container uses now. For volumes that can be a database you need.':
    'Docker가 반올림한 값입니다. “회수 가능”은 지금 어떤 컨테이너도 쓰지 않는 데이터를 뜻하는 Docker의 표현입니다. 볼륨이라면 필요한 데이터베이스일 수도 있습니다.',
  '{count} in total, {active} in use, {size} reclaimable': '전체 {count}개, 사용 중 {active}개, 회수 가능 {size}',
  'Largest items in Docker': 'Docker에서 가장 큰 항목',
  'Largest items': '가장 큰 항목',
  'In use': '사용 중',
  '{size} shared with other images': '{size}는 다른 이미지와 공유',
  '{count} smaller items are not listed.': '더 작은 항목 {count}개는 표시하지 않았습니다.',
  'Commands to run yourself': '직접 실행할 명령',
  'Downloads of Hugging Face, Ollama, and Playwright. They are large and slow to get back, so remove them with their own tool.':
    'Hugging Face, Ollama, Playwright가 내려받은 파일입니다. 크고 다시 받는 데 오래 걸리므로 해당 도구로 삭제하세요.',
  'Only the folders of these tools are read. No tool is started.': '이 도구들의 폴더만 읽습니다. 도구는 실행하지 않습니다.',
  '{size} shared with other models': '{size}는 다른 모델과 공유',
  'Repositories, Git worktrees, large archives, and installers. DustFril cannot know whether you still need them, so it only lists them.':
    '저장소, Git 워크트리, 큰 압축 파일, 설치 파일입니다. 아직 필요한지 DustFril이 알 수 없어 목록만 보여 줍니다.',
  'Scan your workspaces, or choose another folder such as Downloads.': '작업 폴더를 스캔하거나 다운로드 같은 다른 폴더를 선택하세요.',
  'Repositories and worktrees': '저장소와 워크트리',
  'Sizes include everything in the folder. To free space without losing work, clean the generated folders on the Workspace page first.':
    '크기에는 폴더 안의 모든 것이 포함됩니다. 작업을 잃지 않고 공간을 비우려면 작업 폴더 페이지에서 생성된 폴더를 먼저 정리하세요.',
  'Folder is gone': '폴더가 없음',
  'Worktree': '워크트리',
  'Repository': '저장소',
  'Last Git activity {date}': '마지막 Git 활동 {date}',
  'belongs to {path}': '{path}에 속함',
  'Large archives and installers': '큰 압축 파일과 설치 파일',
  'Files over 20 MB. An archive can be the only copy of its contents. Reveal it in Finder to check it.':
    '20MB가 넘는 파일입니다. 압축 파일에 든 내용이 유일한 사본일 수 있습니다. Finder에서 열어 확인하세요.',
  'Inspect {project} {artifact}': '{project} {artifact} 자세히 보기',
  'Storage unavailable:': '용량을 알 수 없음:',
  'No storage summary was returned for this analysis.': '이 분석에서는 용량 요약을 받지 못했습니다.',
  'Used storage': '사용한 용량',
  'Partial analysis: some filesystem entries could not be measured.': '일부만 분석함: 측정하지 못한 파일이나 폴더가 있습니다.',
  'Possibly unused': '미사용 가능성',
  'Dependencies this project declares but may not use, as reported by an analyzer you installed. DustFril never changes your manifest or lockfile.':
    '이 프로젝트가 선언했지만 쓰지 않을 수 있는 의존성입니다. 직접 설치한 분석 도구가 알려 준 결과이며, DustFril은 매니페스트와 락파일을 바꾸지 않습니다.',
  'Running {name}…': '{name} 실행 중…',
  'Choose a workspace first.': '작업 폴더를 먼저 선택하세요.',
  'No analyzer supports this folder. Choose a project that has a package.json or a Cargo.toml.':
    '이 폴더를 지원하는 분석 도구가 없습니다. package.json이나 Cargo.toml이 있는 프로젝트를 선택하세요.',
  'Unused can mean three things': '‘쓰지 않음’에는 세 가지 뜻이 있습니다',
  'Generated folders of old projects': '오래된 프로젝트의 생성된 폴더',
  'Shared downloads that no known lockfile records': '알려진 락파일에 기록되지 않은 공유 다운로드',
  'Declared dependencies your code may not use': '코드가 쓰지 않을 수 있는 선언된 의존성',
  'They are listed here as advice for a code review, not as a way to free space.':
    '공간을 비우기 위한 것이 아니라 코드 검토를 위한 참고 자료로 여기에 표시합니다.',
  'Installed': '설치됨',
  'Not installed': '설치되지 않음',
  'Exact command': '실행할 명령',
  'macOS stops this command from using the network and from changing files.':
    'macOS가 이 명령의 네트워크 사용과 파일 변경을 막습니다.',
  'It ends after {seconds} seconds at the latest.': '늦어도 {seconds}초 뒤에는 종료됩니다.',
  'I trust this project.': '이 프로젝트를 신뢰합니다.',
  'Its configuration files can run code.': '설정 파일이 코드를 실행할 수 있습니다.',
  'Run {name}': '{name} 실행',
  'DustFril does not install it. If you have it elsewhere, run this yourself:':
    'DustFril이 설치하지는 않습니다. 다른 곳에 이미 있다면 다음 명령을 직접 실행하세요:',
  'Check before you remove': '제거하기 전에 확인하세요',
  'Nothing was reported': '보고된 항목이 없습니다',
  'Analyzers miss dynamic imports, plugins named in configuration, programs called from scripts, macros, features, and other platforms. Remove a dependency with your package manager, then build and test.':
    '분석 도구는 동적 import, 설정에 이름으로 적힌 플러그인, 스크립트에서 호출하는 프로그램, 매크로, feature, 다른 플랫폼의 사용을 놓칠 수 있습니다. 패키지 관리자로 의존성을 제거한 뒤 빌드하고 테스트하세요.',

  // Sentences Core composes about caches, tools, and cleanup
  'Rust toolchains': 'Rust 툴체인',
  'Not supported on this operating system': '이 운영체제에서는 지원하지 않습니다',
  'Documented default location': '공식 문서의 기본 위치',
  'Cargo downloads crates again when a build needs them. Offline builds fail until then.':
    '빌드에 필요할 때 Cargo가 크레이트를 다시 내려받습니다. 그때까지 오프라인 빌드는 실패합니다.',
  'Unpacked crate sources': '압축을 푼 크레이트 소스',
  'Cargo unpacks sources again from the downloaded crates.': 'Cargo가 내려받은 크레이트에서 소스를 다시 풉니다.',
  'Registry index': '레지스트리 인덱스',
  'Cargo fetches index entries again. Resolving dependencies offline can fail until then.':
    'Cargo가 인덱스를 다시 받습니다. 그때까지 오프라인에서 의존성 해석이 실패할 수 있습니다.',
  'Git dependency repositories': 'Git 의존성 저장소',
  'Cargo clones Git dependencies again. Offline builds that use them fail until then.':
    'Cargo가 Git 의존성을 다시 복제합니다. 그때까지 이를 쓰는 오프라인 빌드는 실패합니다.',
  'Git dependency checkouts': 'Git 의존성 체크아웃',
  'Cargo checks out Git dependencies again from its local repositories.':
    'Cargo가 로컬 저장소에서 Git 의존성을 다시 체크아웃합니다.',
  '{impact} Cargo 1.88 and later also removes files it has not used for a while.':
    '{impact} Cargo 1.88 이상은 한동안 쓰지 않은 파일을 스스로 지우기도 합니다.',
  'Cargo build output was skipped: {reason}': 'Cargo 빌드 결과물을 건너뛰었습니다: {reason}',
  'Build output: {profile}': '빌드 결과물: {profile}',
  'The next build with this profile starts from scratch and takes longer.':
    '이 프로필의 다음 빌드는 처음부터 시작해 더 오래 걸립니다.',
  'Projects that use this toolchain stop building until it is installed again.':
    '이 툴체인을 쓰는 프로젝트는 다시 설치할 때까지 빌드되지 않습니다.',
  'Package cache': '패키지 캐시',
  'npm downloads packages again. Offline installs fail until then. Installed projects keep working.':
    'npm이 패키지를 다시 내려받습니다. 그때까지 오프라인 설치는 실패합니다. 이미 설치한 프로젝트는 계속 동작합니다.',
  'npx packages': 'npx 패키지',
  'npx downloads a tool again the next time you run it.': '다음에 실행할 때 npx가 도구를 다시 내려받습니다.',
  'Package store': '패키지 저장소',
  'Installed projects share files with the store, so its size is not what removing it would free.':
    '설치된 프로젝트가 이 저장소와 파일을 공유하므로, 표시된 크기만큼 공간이 비지는 않습니다.',
  'Metadata and dlx cache': '메타데이터와 dlx 캐시',
  'pnpm downloads package metadata and dlx tools again.': 'pnpm이 패키지 메타데이터와 dlx 도구를 다시 내려받습니다.',
  'Classic package cache ({version})': 'Classic 패키지 캐시 ({version})',
  'Yarn downloads packages again. Offline installs fail until then.':
    'Yarn이 패키지를 다시 내려받습니다. 그때까지 오프라인 설치는 실패합니다.',
  'Global package cache': '전역 패키지 캐시',
  'Yarn downloads packages again. Projects that load packages from this cache do not start until you run an install.':
    'Yarn이 패키지를 다시 내려받습니다. 이 캐시에서 패키지를 불러오는 프로젝트는 설치를 실행할 때까지 시작되지 않습니다.',
  'Bun downloads packages again. Installed projects keep their files.':
    'Bun이 패키지를 다시 내려받습니다. 이미 설치한 프로젝트의 파일은 그대로입니다.',
  'Dependency and build caches': '의존성과 빌드 캐시',
  'Gradle downloads dependencies and rebuilds its caches. Offline builds fail until then.':
    'Gradle이 의존성을 내려받고 캐시를 다시 만듭니다. 그때까지 오프라인 빌드는 실패합니다.',
  'Wrapper distributions': '래퍼 배포판',
  'Projects download their Gradle version again before the next build.':
    '프로젝트가 다음 빌드 전에 자신의 Gradle 버전을 다시 내려받습니다.',
  '{path} moves the repository, and DustFril does not read that setting':
    '{path}에서 저장소 위치를 바꾸지만 DustFril은 그 설정을 읽지 않습니다',
  '{path} moves the packages, and DustFril does not read that setting':
    '{path}에서 패키지 위치를 바꾸지만 DustFril은 그 설정을 읽지 않습니다',
  'Local repository': '로컬 저장소',
  'It can hold artifacts you installed locally, which cannot be downloaded again.':
    '직접 설치한 산출물이 들어 있을 수 있으며, 이런 것은 다시 내려받을 수 없습니다.',
  'pip downloads packages and builds wheels again. Installed environments keep working.':
    'pip이 패키지를 내려받고 wheel을 다시 빌드합니다. 이미 설치한 환경은 계속 동작합니다.',
  'uv asks not to change its cache directly. Its own commands remove entries safely.':
    'uv는 캐시를 직접 바꾸지 말라고 안내합니다. uv의 명령을 쓰면 안전하게 지울 수 있습니다.',
  'Xcode is available only on macOS': 'Xcode는 macOS에서만 쓸 수 있습니다',
  'CocoaPods is available only on macOS': 'CocoaPods는 macOS에서만 쓸 수 있습니다',
  'Archives hold builds and symbols of released versions. They cannot be recreated exactly.':
    '아카이브에는 배포한 버전의 빌드와 심벌이 들어 있습니다. 똑같이 다시 만들 수 없습니다.',
  'Device support files': '기기 지원 파일',
  'Xcode copies these files again when you connect the device': '기기를 연결하면 Xcode가 이 파일을 다시 복사합니다',
  'Debugging on a device needs the files for its system version.': '기기에서 디버깅하려면 그 기기의 시스템 버전에 맞는 파일이 필요합니다.',
  'Simulators hold the apps and data you installed in them.': '시뮬레이터에는 직접 설치한 앱과 데이터가 들어 있습니다.',
  'Shared build cache: {name}': '공유 빌드 캐시: {name}',
  'The next builds compile system modules again and take longer.': '다음 빌드에서 시스템 모듈을 다시 컴파일해 더 오래 걸립니다.',
  'Build and index data: {name}': '빌드와 색인 데이터: {name}',
  'Xcode created it for {path}': 'Xcode가 {path}에 사용하려고 만들었습니다',
  'Xcode builds and indexes the project again.': 'Xcode가 프로젝트를 다시 빌드하고 색인합니다.',
  'Homebrew downloads files again when you reinstall a package.': '패키지를 다시 설치할 때 Homebrew가 파일을 다시 내려받습니다.',
  'conda uses the location {value}, which DustFril cannot resolve':
    'conda가 {value} 위치를 쓰지만 DustFril이 그 위치를 알아낼 수 없습니다',
  'Beside an installed conda': '설치된 conda 옆에 있음',
  'conda packages': 'conda 패키지',
  'conda downloads packages again when you create an environment. Environments can link to these files.':
    '환경을 만들 때 conda가 패키지를 다시 내려받습니다. 기존 환경이 이 파일을 연결해 쓰고 있을 수 있습니다.',
  'Virtual devices': '가상 기기',
  'Virtual devices hold the apps and data you installed in them.': '가상 기기에는 직접 설치한 앱과 데이터가 들어 있습니다.',
  'System images of virtual devices': '가상 기기의 시스템 이미지',
  'A virtual device does not start without its system image.': '시스템 이미지가 없으면 가상 기기가 시작되지 않습니다.',
  'Android Studio indexes projects again. The folder also holds Local History, which can bring back changes that are not in Git.':
    'Android Studio가 프로젝트를 다시 색인합니다. 이 폴더에는 Git에 없는 변경을 되살릴 수 있는 Local History도 들어 있습니다.',
  'Next.js build cache': 'Next.js 빌드 캐시',
  'The next build takes longer. The last build output is kept.': '다음 빌드가 더 오래 걸립니다. 마지막 빌드 결과물은 남습니다.',
  'Turborepo cache': 'Turborepo 캐시',
  'Turborepo runs every task again once.': 'Turborepo가 모든 작업을 한 번 다시 실행합니다.',
  'Vite dependency cache': 'Vite 의존성 캐시',
  'Vite prepares dependencies again at the next start.': '다음에 시작할 때 Vite가 의존성을 다시 준비합니다.',
  'Build tool caches': '빌드 도구 캐시',
  'Tools such as Babel, ESLint, and webpack process files again once.':
    'Babel, ESLint, webpack 같은 도구가 파일을 한 번 다시 처리합니다.',
  'Parcel cache': 'Parcel 캐시',
  'The next build takes longer.': '다음 빌드가 더 오래 걸립니다.',
  'Angular build cache': 'Angular 빌드 캐시',
  'package.json declares {package}': 'package.json에 {package}이(가) 있음',
  'Shared cache location for Node.js tools': 'Node.js 도구의 공유 캐시 위치',
  'Yarn project cache': 'Yarn 프로젝트 캐시',
  'Yarn project directory': 'Yarn 프로젝트 폴더',
  'Projects can commit this folder so that installs work without a network.':
    '네트워크 없이 설치하려고 이 폴더를 커밋하는 프로젝트도 있습니다.',
  'Gradle project cache': 'Gradle 프로젝트 캐시',
  'Gradle settings are next to it': '옆에 Gradle 설정이 있음',
  'Gradle checks every task again once.': 'Gradle이 모든 작업을 한 번 다시 확인합니다.',
  '{path} sets a location DustFril cannot resolve': '{path}에 지정된 위치를 DustFril이 알아낼 수 없습니다',
  '{ecosystem} project metadata is next to it': '옆에 {ecosystem} 프로젝트 정보가 있음',
  'the project no longer identifies it as generated output': '프로젝트에서 더는 생성된 결과물로 확인되지 않습니다',
  'Packages must be installed again before the project runs. That can need a network connection.':
    '프로젝트를 실행하기 전에 패키지를 다시 설치해야 합니다. 네트워크 연결이 필요할 수 있습니다.',
  'Environments and caches must be recreated. Packages installed by hand are not restored.':
    '환경과 캐시를 다시 만들어야 합니다. 직접 설치한 패키지는 복원되지 않습니다.',
  'The next build starts from scratch and takes longer.': '다음 빌드는 처음부터 시작해 더 오래 걸립니다.',
  'The docker command was not found.': 'docker 명령을 찾지 못했습니다.',
  'Docker has no such context.': 'Docker에 그런 컨텍스트가 없습니다.',
  'The context {name} is not a socket on this computer, so its storage is not counted here.':
    '{name} 컨텍스트는 이 컴퓨터의 소켓이 아니어서 용량을 계산하지 않습니다.',
  'Docker answered in a form that DustFril does not understand.': 'Docker의 응답 형식을 DustFril이 이해하지 못했습니다.',
  'Docker is not running in this context. DustFril does not start it.':
    '이 컨텍스트에서 Docker가 실행 중이 아닙니다. DustFril이 시작하지는 않습니다.',
  'Docker reported an error: {reason}': 'Docker가 오류를 알렸습니다: {reason}',
  'Untagged {id}': '태그 없음 {id}',
  'Last used {since}': '마지막 사용 {since}',
  'Removes build cache that no build uses. The next builds take longer.':
    '어떤 빌드도 쓰지 않는 빌드 캐시를 삭제합니다. 다음 빌드가 더 오래 걸립니다.',
  'Removes untagged images that no container uses.': '컨테이너가 쓰지 않는 태그 없는 이미지를 삭제합니다.',
  'Lists containers with the size of their own changes. Removing a container loses them.':
    '컨테이너와 각 컨테이너에서 바뀐 내용의 크기를 보여 줍니다. 컨테이너를 삭제하면 바뀐 내용이 사라집니다.',
  'Lists volumes. They can hold databases, also when no container uses them.':
    '볼륨을 보여 줍니다. 쓰는 컨테이너가 없어도 데이터베이스가 들어 있을 수 있습니다.',
  '{tool}: nothing at {path}': '{tool}: {path}에 아무것도 없음',
  '{tool}: browsers are kept inside each project': '{tool}: 브라우저를 각 프로젝트 안에 보관함',
  '{tool}: {name} is not an absolute path': '{tool}: {name}이(가) 절대 경로가 아님',
  '{name} is not an absolute path': '{name}이(가) 절대 경로가 아닙니다',
  'Removed models and datasets are downloaded again when a program needs them. Without a network connection, or after the owner removes them, they are gone.':
    '삭제한 모델과 데이터셋은 프로그램이 필요할 때 다시 내려받습니다. 네트워크가 없거나 소유자가 삭제한 뒤에는 되찾을 수 없습니다.',
  'Shows what would be removed. Run it without --dry-run to remove it.':
    '삭제될 항목을 보여 줍니다. 실제로 삭제하려면 --dry-run 없이 실행하세요.',
  'Tests that need a removed browser fail until it is downloaded again.':
    '삭제한 브라우저가 필요한 테스트는 다시 내려받을 때까지 실패합니다.',
  'Used by {count} Playwright installation': 'Playwright 설치 {count}곳에서 사용',
  'Used by {count} Playwright installations': 'Playwright 설치 {count}곳에서 사용',
  'No known Playwright installation uses it': '사용하는 Playwright 설치를 찾지 못함',
  'Use is not known': '사용 여부를 알 수 없음',
  'Removes the browsers of every Playwright installation. Installing browsers with Playwright also removes the ones no installation uses.':
    '모든 Playwright 설치의 브라우저를 삭제합니다. Playwright로 브라우저를 설치하면 어떤 설치도 쓰지 않는 브라우저가 함께 삭제됩니다.',
  'Removed models are downloaded again when you run them. Models you created yourself are gone.':
    '삭제한 모델은 실행할 때 다시 내려받습니다. 직접 만든 모델은 되찾을 수 없습니다.',
  'Removes the model. Files that other models use are kept.': '모델을 삭제합니다. 다른 모델이 쓰는 파일은 남습니다.',
  '{size} MB belongs to no model, such as unfinished downloads. Ollama removes such files itself when it starts.':
    '{size}MB는 내려받다 만 파일처럼 어떤 모델에도 속하지 않습니다. 이런 파일은 Ollama가 시작할 때 스스로 지웁니다.',
  'Some models could not be read, so shared files are not known.': '일부 모델을 읽지 못해 공유하는 파일을 알 수 없습니다.',
  'model': '모델',
  '{path} was not read: {reason}': '{path}을(를) 읽지 못했습니다: {reason}',
  'Some folders in {path} could not be read.': '{path}의 일부 폴더를 읽지 못했습니다.',
  'The folder is gone, but Git still lists the worktree. It may be on a disk that is not connected.':
    '폴더는 없지만 Git 목록에는 워크트리가 남아 있습니다. 연결하지 않은 디스크에 있을 수 있습니다.',
  'Git keeps this worktree locked.': 'Git이 이 워크트리를 잠가 두었습니다.',
  'Git keeps this worktree locked: {note}': 'Git이 이 워크트리를 잠가 두었습니다: {note}',
  'Removes the folder and keeps the branch. Git refuses when files are changed or untracked.':
    '폴더를 삭제하고 브랜치는 남깁니다. 바뀌었거나 추적하지 않는 파일이 있으면 Git이 거부합니다.',
  'Shows which entries Git would forget. Run it without --dry-run to forget them.':
    'Git이 목록에서 지울 항목을 보여 줍니다. 실제로 지우려면 --dry-run 없이 실행하세요.',
  'Files that Git ignores, such as local settings, have no copy in the repository.':
    '로컬 설정처럼 Git이 무시하는 파일은 저장소에 사본이 없습니다.',
  'The project is not in a Git repository. DustFril does not know whether another copy exists.':
    '프로젝트가 Git 저장소에 있지 않습니다. 다른 사본이 있는지 DustFril은 알 수 없습니다.',
  'The Git status could not be read.': 'Git 상태를 읽지 못했습니다.',
  'The Git status could not be read completely.': 'Git 상태를 전부 읽지는 못했습니다.',
  '{count} commit is on no branch and would be hard to find again.': '커밋 {count}개가 어떤 브랜치에도 없어 다시 찾기 어렵습니다.',
  '{count} commits are on no branch and would be hard to find again.':
    '커밋 {count}개가 어떤 브랜치에도 없어 다시 찾기 어렵습니다.',
  '{count} changed file is not committed.': '바뀐 파일 {count}개를 커밋하지 않았습니다.',
  '{count} changed files are not committed.': '바뀐 파일 {count}개를 커밋하지 않았습니다.',
  '{count} file or folder is not in Git at all.': '파일이나 폴더 {count}개가 Git에 전혀 없습니다.',
  '{count} files or folders are not in Git at all.': '파일이나 폴더 {count}개가 Git에 전혀 없습니다.',
  'The folder is part of the Git repository {path}.': '이 폴더는 Git 저장소 {path}의 일부입니다.',
  'The repository has no remote, so its history may exist only here.': '저장소에 원격이 없어 기록이 여기에만 있을 수 있습니다.',
  'At least {count} commits are on no known remote branch.': '커밋 {count}개 이상이 알려진 원격 브랜치에 없습니다.',
  '{count} commit is on no known remote branch.': '커밋 {count}개가 알려진 원격 브랜치에 없습니다.',
  '{count} commits are on no known remote branch.': '커밋 {count}개가 알려진 원격 브랜치에 없습니다.',
  'The repository holds {count} stash.': '저장소에 스태시 {count}개가 있습니다.',
  'The repository holds {count} stashes.': '저장소에 스태시 {count}개가 있습니다.',
  '{count} linked worktree depends on this repository and would stop working.':
    '연결된 워크트리 {count}개가 이 저장소에 의존하며, 동작하지 않게 됩니다.',
  '{count} linked worktrees depend on this repository and would stop working.':
    '연결된 워크트리 {count}개가 이 저장소에 의존하며, 동작하지 않게 됩니다.',
  'It contains {count} Git {noun}, such as {path}. Their uncommitted work goes with the folder.':
    '{path} 등 Git {noun} {count}개가 들어 있습니다. 커밋하지 않은 작업도 폴더와 함께 없어집니다.',
  'it is not a file or directory': '파일이나 폴더가 아닙니다',
  'its content is stored in the cloud': '내용이 클라우드에 저장되어 있습니다',
  'it is a mounted volume': '마운트된 볼륨입니다',
  'a parent directory changed': '상위 폴더가 바뀌었습니다',
  'its type changed': '종류가 바뀌었습니다',
  'it was replaced after the review': '검토한 뒤 다른 항목으로 바뀌었습니다',
  'it was modified after the review': '검토한 뒤 수정되었습니다',
  'the location is not an absolute path': '위치가 절대 경로가 아닙니다',
  'it is Git repository data': 'Git 저장소 데이터입니다',
  'it belongs to a backup or a media library': '백업이나 미디어 보관함에 속합니다',
  'it belongs to another user': '다른 사용자의 것입니다',
  'DustFril is running from it': 'DustFril이 여기에서 실행 중입니다',
  "it is DustFril's own data": 'DustFril 자신의 데이터입니다',
  'you marked {path} as Keep': '{path}을(를) 보호로 표시했습니다',
  'you excluded {path}': '{path}을(를) 제외했습니다',
  'a different item was found and moved to {path}': '다른 항목이 발견되어 {path}(으)로 옮겨졌습니다',
  'the Trash operation finished but the item is still present': '휴지통으로 옮기는 작업은 끝났지만 항목이 그대로 있습니다',
  'the path is not valid Unicode': '경로에 읽을 수 없는 문자가 있습니다',
  'permanent removal cannot be verified on this platform; use the Trash':
    '이 운영체제에서는 영구 삭제를 검증할 수 없습니다. 휴지통을 쓰세요',
  'permanent removal cannot be verified on this platform': '이 운영체제에서는 영구 삭제를 검증할 수 없습니다',
  'a mounted volume was found inside it': '안에 마운트된 볼륨이 있습니다',
  'this review is no longer available': '이 검토 결과는 더는 쓸 수 없습니다',
  'unknown reviewed item': '검토한 항목을 찾을 수 없습니다',
  '{path} is shown for review only': '{path}은(는) 확인용으로만 표시한 항목입니다',
  'nothing is selected': '선택한 항목이 없습니다',
  'the selection includes items that must be acknowledged': '확인 표시가 필요한 항목이 선택에 들어 있습니다',
  'this cleanup plan expired or was already used': '이 정리 계획은 만료되었거나 이미 사용했습니다',
  'the operation was cancelled': '작업을 중지했습니다',
  'a selected parent directory was not removed': '선택한 상위 폴더를 삭제하지 못했습니다',
  'only part of it was removed: {reason}': '일부만 삭제했습니다: {reason}',
  'this kind of item can only be moved to the Trash': '이 종류의 항목은 휴지통으로만 옮길 수 있습니다',
  'the saved state changed after the review': '검토한 뒤 저장된 상태가 바뀌었습니다',
  'it contains a mounted volume or content stored in the cloud': '마운트된 볼륨이나 클라우드에 저장된 내용이 들어 있습니다',
  'its content changed after the review': '검토한 뒤 내용이 바뀌었습니다',
  'The cleanup finished but was not added to History: {reason}': '정리는 끝났지만 기록에 추가하지 못했습니다: {reason}',
  'the application changed after the review': '검토한 뒤 앱이 바뀌었습니다',
  'its name no longer matches the application': '이름이 더는 앱과 일치하지 않습니다',
  'the file no longer names it as its companion': '파일이 더는 이 항목을 딸린 파일로 가리키지 않습니다',
  'Dependency baseline': '의존성 기준선',
  'The next dependency comparison starts from a new baseline.': '다음 의존성 비교는 새 기준선에서 시작합니다.',
  'Artifact snapshots': '산출물 스냅샷',
  'The artifact history of this project starts again.': '이 프로젝트의 산출물 기록이 새로 시작됩니다.',
  '{impact} This is deleted at once and does not go to the Trash.': '{impact} 휴지통을 거치지 않고 바로 삭제됩니다.',
  'a build holds {path}': '빌드가 {path}을(를) 쓰고 있습니다',
  '{command} (pid {pid}) is running from it': '{command}(pid {pid})이(가) 여기에서 실행 중입니다',
  '{command} (pid {pid}) is working inside it': '{command}(pid {pid})이(가) 이 안에서 작업 중입니다',
  '{command} (pid {pid}) is running in the project': '{command}(pid {pid})이(가) 프로젝트에서 실행 중입니다',
  '{command} (pid {pid}) is running and may use this cache':
    '{command}(pid {pid})이(가) 실행 중이며 이 캐시를 쓸 수 있습니다',
  'running processes could not be listed': '실행 중인 프로세스를 확인하지 못했습니다',
  'running processes could not be listed: {reason}': '실행 중인 프로세스를 확인하지 못했습니다: {reason}',
  'active-use detection is not supported on this platform': '이 운영체제에서는 사용 중인지 확인할 수 없습니다',
  'the project was not confirmed as trusted': '신뢰하는 프로젝트라고 확인하지 않았습니다',
  'this command expired or was already used': '이 명령은 만료되었거나 이미 사용했습니다',
  'the analyzer changed after it was shown': '표시한 뒤 분석 도구가 바뀌었습니다',
  '{name} reported problems, so the result may be incomplete.': '{name}이(가) 문제를 알려 결과가 완전하지 않을 수 있습니다.',
  '{program} could not start: {reason}': '{program}을(를) 시작하지 못했습니다: {reason}',
  '{program} was stopped': '{program}을(를) 중지했습니다',
  '{program} printed more than expected': '{program}의 출력이 예상보다 많습니다',
  '{program} did not finish in time': '{program}이(가) 제한 시간 안에 끝나지 않았습니다',
  '{program} could not be observed: {reason}': '{program}의 상태를 확인하지 못했습니다: {reason}',
  'Global packages': '전역 패키지',
  'Installed packages': '설치된 패키지',
  'No lockfile was found.': '락파일을 찾지 못했습니다.',
  'The lockfile format is not known.': '알 수 없는 락파일 형식입니다.',
  'The lockfile could not be used.': '락파일을 사용할 수 없습니다.',
  'Workspace analysis was partial: {count} artifact measurement failure(s) were not measured.':
    '작업 폴더를 일부만 분석했습니다. 산출물 {count}개를 측정하지 못했습니다.',
  'Workspace analysis was partial: {count} filesystem access failure(s) were not measured.':
    '작업 폴더를 일부만 분석했습니다. 접근하지 못한 파일이나 폴더가 {count}개 있습니다.',
  'Permission denied': '권한이 없습니다',
  'Unsafe path': '안전하지 않은 경로',
  'Symbolic link': '심볼릭 링크',
  'Operation cancelled': '작업을 중지했습니다',
  'Review again: {reason}': '다시 검토하세요: {reason}',
  'Invalid cleanup selection: {reason}': '정리할 항목을 잘못 선택했습니다: {reason}',
  'Workspace preferences error: {reason}': '작업 폴더 설정 오류: {reason}',
  'Manifest error: {reason}': '매니페스트 오류: {reason}',
  'Executable integrity state error: {reason}': '실행 파일 무결성 기록 오류: {reason}',
  'Dependency baseline state error: {reason}': '의존성 기준선 오류: {reason}',
  'Artifact snapshot state error: {reason}': '산출물 스냅샷 오류: {reason}',
  'Workflow inspection error: {reason}': '워크플로 검사 오류: {reason}',
  'Analysis failed: {reason}': '분석 실패: {reason}',
  'Vulnerability lookup failed: {reason}': '취약점 조회 실패: {reason}',
  'Invalid path: {path}': '잘못된 경로: {path}',
  'OSV.dev did not answer in time': 'OSV.dev가 제한 시간 안에 응답하지 않았습니다',
  'OSV.dev answered with status {status}': 'OSV.dev가 상태 코드 {status}(으)로 응답했습니다',
  'OSV.dev could not be reached: {reason}': 'OSV.dev에 연결하지 못했습니다: {reason}',
  'OSV.dev did not answer every query': 'OSV.dev가 일부 질의에 응답하지 않았습니다',
  'the home directory could not be determined': '홈 폴더를 찾지 못했습니다',
  '{path} is not readable: {reason}': '{path}을(를) 읽을 수 없습니다: {reason}',
  '{path} was written by a different DustFril version': '{path}은(는) 다른 버전의 DustFril이 저장했습니다',
  'this result is no longer available. Scan again': '이 결과는 더는 쓸 수 없습니다. 다시 스캔하세요',
  'This result is no longer available. Analyze the workspace again.': '이 결과는 더는 쓸 수 없습니다. 작업 폴더를 다시 분석하세요.',
  'The last scan was not saved: {reason}': '마지막 스캔 정보를 저장하지 못했습니다: {reason}',
  'Dependency inventory changed since it was reviewed. Compare again before accepting the baseline.':
    '검토한 뒤 의존성 목록이 바뀌었습니다. 기준선을 저장하기 전에 다시 비교하세요.',
  'Failed to record artifact snapshot: {reason}': '산출물 스냅샷을 저장하지 못했습니다: {reason}',
  'Failed to record {operation} activity history: {reason}': '활동 기록({operation})을 저장하지 못했습니다: {reason}',
  'it is in use: {reason}': '사용 중입니다: {reason}',

  // More sentences Core composes
  '{noun}, {count} revision. Some files are in a shared store and not counted here':
    '{noun}, 리비전 {count}개. 일부 파일은 공유 저장소에 있어 여기에 포함하지 않았습니다',
  '{noun}, {count} revisions. Some files are in a shared store and not counted here':
    '{noun}, 리비전 {count}개. 일부 파일은 공유 저장소에 있어 여기에 포함하지 않았습니다',
  '{noun}, {count} revision': '{noun}, 리비전 {count}개',
  '{noun}, {count} revisions': '{noun}, 리비전 {count}개',
  'dataset': '데이터셋',
  'space': '스페이스',
  'I/O error: {reason}. Free a few megabytes, for example by emptying the Trash, and try again':
    '읽기/쓰기 오류: {reason}. 휴지통을 비우는 등 몇 MB를 확보한 뒤 다시 시도하세요',
  'I/O error: {reason}': '읽기/쓰기 오류: {reason}',
  'Spotlight knows no applications': 'Spotlight에서 앱을 찾지 못했습니다',
  'the installer records could not be read': '설치 기록을 읽지 못했습니다',
  'Without a lockfile the installed versions are unknown.': '락파일이 없으면 설치된 버전을 알 수 없습니다.',
  'It printed no explanation.': '설명을 출력하지 않았습니다.',

  'Open Trash': '휴지통 열기',
  'What was removed is gone from the list, but the other sizes could not be checked again: {reason}':
    '정리한 항목은 목록에서 빠졌지만 나머지 크기를 다시 확인하지 못했습니다: {reason}',
  'Check again': '다시 확인',
  'Something shown here was removed after this scan. Scan again for current sizes.':
    '이 검사 이후에 여기 표시된 항목 일부가 정리되었습니다. 현재 크기를 보려면 다시 검사하세요.',
  'Put back as {path}': '{path}(으)로 되돌렸습니다',
  'Something else is there now': '그 자리에 다른 항목이 있습니다',
  'The old folder is gone': '원래 폴더가 없어졌습니다',
  'Another item is at the old place. DustFril never replaces it. The item from the Trash can go beside it under another name.':
    '원래 위치에 다른 항목이 있습니다. DustFril은 이 항목을 덮어쓰지 않습니다. 휴지통의 항목은 다른 이름으로 그 옆에 둘 수 있습니다.',
  'The folder that held this item does not exist anymore. DustFril can create it again and put the item there.':
    '이 항목이 있던 폴더가 더 이상 없습니다. DustFril이 폴더를 다시 만들고 항목을 그 안에 넣을 수 있습니다.',
  'Leave in the Trash': '휴지통에 두기',
  'Keep both': '둘 다 보관',
  'Create the folder': '폴더 만들기',
  'DustFril does not know how far the cleanup came. The list is being checked again, and nothing is removed twice.':
    '정리가 어디까지 진행되었는지 알 수 없습니다. 목록을 다시 확인하고 있으며, 같은 항목을 두 번 지우지 않습니다.',
  'The current item takes long. DustFril is waiting for the system and has not finished.':
    '현재 항목이 오래 걸리고 있습니다. 시스템의 응답을 기다리는 중이며 아직 끝나지 않았습니다.',
  'Review the rest again': '남은 항목 다시 검토',
  'Cleanup partly finished': '일부만 정리했습니다',
  'Nothing was cleaned': '정리한 항목이 없습니다',
  'Checking changed items again…': '바뀐 항목 다시 확인 중…',
  'Largest first': '큰 순서',
  'By name': '이름 순서',
  'Oldest first': '오래된 순서',
  'Select all shown': '표시된 항목 모두 선택',
  'Select all': '모두 선택',
  'Filter by name or path': '이름이나 경로로 찾기',
  'Sort order': '정렬 순서',
  'Nothing in this list matches the filter.': '조건에 맞는 항목이 없습니다.',
  'Select all in {group}': '{group}에서 모두 선택',
  'Choose this one on its own': '직접 하나씩 선택하는 항목',
  'Selection': '선택',
  'Also selects items that the filter hides': '필터로 가려진 항목도 함께 선택합니다',
  'Select all {count} in the list': '목록 전체 {count}개 선택',
  'About {size} can be freed': '약 {size} 확보 가능',
  '{count} without an estimate': '{count}개는 예상 불가',
  '{count} more selected items are hidden by the filter and stay untouched':
    '선택한 항목 {count}개가 필터로 가려져 있으며 정리하지 않습니다',
  'Its old folder {path} cannot be created here': '원래 있던 폴더 {path}을(를) 이 위치에 만들 수 없습니다',
  'No free name was found beside its old place. Nothing was replaced':
    '원래 위치 옆에 쓸 수 있는 이름을 찾지 못했습니다. 아무것도 덮어쓰지 않았습니다',
  'Open the Trash from your desktop.': '바탕 화면에서 휴지통을 여세요.',
  'The home folder is unknown.': '홈 폴더를 알 수 없습니다.',
  'Nothing is left in this list': '이 목록에 남은 항목이 없습니다',
  'Packages that were not sent: {count}': '보내지 않은 패키지: {count}개',
  'Version in the lockfile': 'lockfile에 기록된 버전',
  'Check what is sent to OSV.dev': 'OSV.dev로 보낼 내용 확인',
  'OSV.dev is a public vulnerability database on the internet. It receives the ecosystem, name, and version of the packages you agree to below, but no code and no paths. Nothing has been sent yet.':
    'OSV.dev는 인터넷에 공개된 취약점 데이터베이스입니다. 아래에서 동의한 패키지의 생태계, 이름, 버전만 보내며 코드와 경로는 보내지 않습니다. 아직 아무것도 보내지 않았습니다.',
  'No package that is known to be public was found, so there is nothing to look up.':
    '공개 패키지로 확인된 항목이 없어 조회할 내용이 없습니다.',
  'Never sent: {count}': '보내지 않음: {count}개',
  'Not read: {count}': '읽지 못함: {count}개',
  'Agree and send ({count})': '동의하고 보내기({count}개)',
  'From Git, a URL, or another registry': 'Git, URL 또는 다른 레지스트리에서 받음',
  'Your settings name another registry': '설정에 다른 레지스트리가 지정되어 있음',
  'The registry in your settings could not be determined': '설정에서 레지스트리를 확인할 수 없음',
  'Same scope as your project, so possibly private': '프로젝트와 범위(scope)가 같아 비공개일 수 있음',
  'This project': '이 프로젝트',
  'Incident list as of': '사고 목록 기준일',
  'Confirmed affected version': '영향받는 버전으로 확인됨',
  'Not an affected version': '영향받는 버전이 아님',
  'Unknown, because the exact version is not recorded': '정확한 버전 기록이 없어 알 수 없음',
  'Package Incident': '과거 사고가 있는 패키지',
  'Package with a past incident': '과거 사고가 있는 패키지',
  'This version was part of a documented supply-chain attack. Replace it and check what it could have accessed.':
    '이 버전은 공개적으로 기록된 공급망 공격에 쓰였습니다. 다른 버전으로 바꾸고, 이 패키지가 접근할 수 있었던 정보를 점검하세요.',
  'Other versions of this package were part of a documented attack. The exact version is not known here, so it is not known whether this project is affected.':
    '이 패키지의 다른 버전이 공개적으로 기록된 공격에 쓰였습니다. 여기서는 정확한 버전을 알 수 없어 이 프로젝트가 영향을 받는지 알 수 없습니다.',
  'Other versions of this package were part of a documented attack. The recorded version is not one of them.':
    '이 패키지의 다른 버전이 공개적으로 기록된 공격에 쓰였습니다. 기록된 버전은 여기에 해당하지 않습니다.',
  'OSV.dev was not found. This computer is probably offline':
    'OSV.dev를 찾을 수 없습니다. 인터넷에 연결되어 있지 않은 것 같습니다',
  'OSV.dev accepts no more requests for now. Try again in a few minutes':
    'OSV.dev가 지금은 요청을 더 받지 않습니다. 몇 분 뒤 다시 시도하세요',
  'OSV.dev is not available at the moment (status {status})': 'OSV.dev를 지금 사용할 수 없습니다(상태 {status})',
  'The packages changed after the list was shown. Nothing was sent. Review the list again':
    '목록을 보여 준 뒤 패키지가 바뀌었습니다. 아무것도 보내지 않았습니다. 목록을 다시 확인하세요',
  'DustFril does not open this address, because it is not on its list of sites.':
    'DustFril의 사이트 목록에 없는 주소라 열지 않습니다.',
  'DustFril does not run it on this system, because nothing would keep it from the network and your files. If you trust the project, run this yourself:':
    '이 시스템에서는 네트워크와 파일 접근을 막을 방법이 없어 DustFril이 실행하지 않습니다. 프로젝트를 신뢰한다면 직접 실행하세요:',
  'this system offers no way to keep the analyzer from the network and your files. Run the command yourself if you trust the project':
    '이 시스템에서는 분석 도구의 네트워크와 파일 접근을 막을 방법이 없습니다. 프로젝트를 신뢰한다면 명령을 직접 실행하세요',
  'Show in Finder': 'Finder에서 보기',
  'Show in File Explorer': '파일 탐색기에서 보기',
  'Show in file manager': '파일 관리자에서 보기',
  'What is this?': '이게 무엇인가요?',
  'Is it safe to remove?': '삭제해도 안전한가요?',
  'How to clean this?': '어떻게 정리하나요?',
  'What happens after removing it?': '삭제하면 어떻게 되나요?',
  'How to fix the vulnerability?': '취약점을 어떻게 해결하나요?',
  'Official website': '공식 사이트',
  'App Store': 'App Store',
  'Where is its official website?': '공식 사이트가 어디인가요?',
  'How to remove it completely?': '완전히 지우려면?',
  'The application names no website of its own.': '이 앱은 자기 사이트를 밝히지 않았습니다.',
  'Look up {name}': '{name} 찾아보기',
  'What to search for': '검색할 내용',
  'DustFril cannot tell whether this name is public, so it filled in nothing. Type only what others may see.':
    '이 이름이 공개된 이름인지 알 수 없어 검색어를 채우지 않았습니다. 다른 사람이 봐도 되는 내용만 입력하세요.',
  'Search engine': '검색 엔진',
  'This looks like a path, an address, or a key. Remove it before you search.':
    '경로, 이메일 주소 또는 키처럼 보입니다. 검색하기 전에 지우세요.',
  'Your browser sends exactly these words to {engine}, and nothing else about the item. Results can be wrong, so check who wrote them.':
    '브라우저가 {engine}에 이 검색어만 그대로 보내고, 항목에 관한 다른 정보는 보내지 않습니다. 검색 결과는 틀릴 수 있으니 누가 쓴 글인지 확인하세요.',
  'Package information': '패키지 정보',
  'Go to or run': '이동 또는 실행',
  'Go to a page or run an action': '페이지로 이동하거나 작업을 실행하세요',
  'Nothing matches.': '일치하는 항목이 없습니다.',
  'Cleanup mode at first': '기본 정리 방식',
  'A page keeps this until you change it there. Every cleanup is still confirmed.':
    '페이지에서 바꾸기 전까지 이 방식을 씁니다. 정리할 때마다 확인하는 것은 그대로입니다.',
  'Used when you look something up. The words are always shown first.':
    '무언가를 찾아볼 때 사용합니다. 검색어는 항상 먼저 보여 줍니다.',
  'Pages': '페이지',
  'Actions': '작업',
  'Open the Trash': '휴지통 열기',
  'Keep activity for': '활동 기록 보관 기간',
  'No time limit': '기간 제한 없음',
  'The latest 500 activities are kept at most. DustFril can no longer put an item back after its activity is forgotten. The item itself stays in the Trash.':
    '최근 활동을 최대 500개까지 보관합니다. 기록이 지워지면 DustFril에서 그 항목을 되돌릴 수 없지만, 항목은 휴지통에 그대로 있습니다.',
  'Problem report': '문제 보고용 정보',
  'Saves the version, the system, and counts to a file. It holds no names or paths, and nothing is sent.':
    '버전, 시스템 종류, 개수 정보를 파일로 저장합니다. 이름이나 경로는 들어 있지 않고, 어디에도 보내지 않습니다.',
  'Run {name}…': '{name} 실행…',
  'Run {name}?': '{name}을(를) 실행할까요?',
  'Activity must be kept for at least one day': '활동 기록은 하루 이상 보관해야 합니다',
  'This page could not be shown. Nothing was changed by it, and the other pages still work.':
    '이 페이지를 표시하지 못했습니다. 이 오류로 바뀐 것은 없으며 다른 페이지는 계속 쓸 수 있습니다.',
  'Try again': '다시 시도',
  // Nouns inside sentences
  'repository': '저장소',
  'repositories': '저장소',

  // Developer environment and project facts
  'Technical details': '기술 정보',
  'Run all checks': '모두 점검',
  'Stop all': '모두 중지',
  'Runs the four local checks one after another. Nothing is sent.': '로컬 점검 네 가지를 차례로 실행합니다. 아무것도 보내지 않습니다.',
  '{count} folders could not be opened.': '폴더 {count}개를 열 수 없었습니다.',
  'Checked without findings: {checks}': '발견 없음: {checks}',
  'Developer Environment': '개발 환경',
  'Offline supply-chain, GitHub Actions, developer environment, and executable integrity inspection': '공급망, GitHub Actions, 개발 환경, 실행 파일 무결성 오프라인 점검',
  'Secrets in files': '파일 속 비밀 정보',
  'Git settings': 'Git 설정',
  'Git hooks': 'Git 훅',
  'Folders in PATH': 'PATH 폴더',
  'Programs with the same name': '이름이 같은 프로그램',
  'Files with sign-in data': '로그인 정보 파일',
  'Git settings and hooks, the programs in PATH, and files that hold secrets. Only the place and the kind of a secret are shown. Nothing is started, changed, or sent.': 'Git 설정과 훅, PATH의 프로그램, 비밀 정보가 든 파일을 살펴봅니다. 비밀 정보는 위치와 종류만 표시합니다. 아무것도 실행하거나 바꾸거나 보내지 않습니다.',
  Check: '점검',
  'Reads your workspaces, the Git settings of your account, and the folders in PATH on this computer.': '이 컴퓨터의 작업 폴더, 계정의 Git 설정, PATH 폴더를 읽습니다.',
  '{count} repository': '저장소 {count}개',
  '{count} repositories': '저장소 {count}개',
  '{count} file': '파일 {count}개',
  '{count} folder in PATH': 'PATH 폴더 {count}개',
  '{count} folders in PATH': 'PATH 폴더 {count}개',
  'Not everything was checked: {count}': '확인하지 못한 곳이 있습니다: {count}',
  '{count} findings of lower risk are not listed.': '위험이 더 낮은 {count}건은 목록에 없습니다.',
  'Nothing was found': '발견된 항목 없음',
  'None of the known patterns matched. That does not prove that there are no secrets.': '알려진 형식과 일치하는 것이 없습니다. 비밀 정보가 없다는 증명은 아닙니다.',
  Started: '실행됨',
  'Private key': '개인 키',
  'AWS access key': 'AWS 액세스 키',
  'GitHub token': 'GitHub 토큰',
  'GitLab token': 'GitLab 토큰',
  'Slack token': 'Slack 토큰',
  'Stripe key': 'Stripe 키',
  'Google API key': 'Google API 키',
  'Anthropic API key': 'Anthropic API 키',
  'OpenAI API key': 'OpenAI API 키',
  'npm token': 'npm 토큰',
  'Code from pull requests': '풀 리퀘스트의 코드',
  'Workflows that a pull request from anyone starts with the rights of the repository.': '누구든 풀 리퀘스트를 열면 저장소 권한으로 실행되는 워크플로입니다.',
  'Movable actions': '바뀔 수 있는 액션',
  'Movable action': '바뀔 수 있는 액션',
  'Actions of others that are named by a tag or branch instead of a commit.': '커밋 대신 태그나 브랜치로 지정한 외부 액션입니다.',
  'Project size': '프로젝트 크기',
  'Since the last analysis': '지난 분석 이후',
  'No package manager found': '패키지 관리자 없음',
  'Known vulnerabilities': '알려진 취약점',
  'Check with an analyzer': '분석 도구로 확인',
  'Something could not be read, so this is incomplete.': '읽지 못한 부분이 있어 완전하지 않습니다.',
  'Reads size, lockfiles, and supply-chain risks on this computer.': '이 컴퓨터에서 크기, 잠금 파일, 공급망 위험을 읽습니다.',
  'Check this project': '이 프로젝트 점검',
  'Nothing to compare yet': '비교할 기록 없음',
  'No change': '변화 없음',
  'Not looked up': '조회 안 함',
  'This repository setting makes Git start a program. A setting of a repository that you copied or unpacked can come from someone else.': '이 저장소 설정은 Git이 프로그램을 실행하게 합니다. 복사하거나 압축을 푼 저장소라면 다른 사람이 넣은 설정일 수 있습니다.',
  'Read the setting with git config --local --list, and remove it if you did not set it.': 'git config --local --list로 설정을 확인하고, 직접 넣은 것이 아니면 지우세요.',
  'This repository setting makes Git start a program on almost every command, even on git status.': '이 저장소 설정은 git status를 포함한 거의 모든 명령에서 프로그램을 실행하게 합니다.',
  'Git does not check the certificate of the server, so someone in the network can read and change what is transferred.': 'Git이 서버 인증서를 확인하지 않아, 네트워크의 누군가가 전송 내용을 읽거나 바꿀 수 있습니다.',
  'Remove the setting. For a server with its own certificate, set http.sslCAInfo instead.': '이 설정을 지우세요. 자체 인증서를 쓰는 서버라면 http.sslCAInfo를 설정하세요.',
  'The address of a remote contains sign-in data. It is stored as plain text and appears in the output of Git.': '원격 저장소 주소에 로그인 정보가 들어 있습니다. 평문으로 저장되고 Git 출력에도 나타납니다.',
  'Replace the token or password at the service, and set the address again without it.': '서비스에서 토큰이나 비밀번호를 새로 발급받고, 주소를 로그인 정보 없이 다시 설정하세요.',
  'Git stores passwords and tokens in a plain text file.': 'Git이 비밀번호와 토큰을 평문 파일에 저장합니다.',
  'Use the keychain of the system, such as the helper osxkeychain on macOS.': 'macOS의 osxkeychain 같은 시스템 키체인을 사용하세요.',
  'This repository setting replaces addresses, so Git can contact another server than the one that is shown.': '이 저장소 설정은 주소를 바꾸므로, Git이 표시된 것과 다른 서버에 접속할 수 있습니다.',
  'Git starts these programs by itself, for example on a commit. Git does not copy hooks with a repository, so a tool or a person put them there.': '커밋 같은 때 Git이 스스로 실행하는 프로그램입니다. 훅은 저장소와 함께 복제되지 않으므로 도구나 사람이 넣은 것입니다.',
  'Read the files if you do not know which tool installed them.': '어떤 도구가 설치했는지 모르면 파일 내용을 읽어 보세요.',
  'Git starts hooks from a folder outside of this repository.': 'Git이 이 저장소 밖의 폴더에서 훅을 실행합니다.',
  'Check that the folder belongs to you or to a tool that you know.': '본인이나 아는 도구의 폴더인지 확인하세요.',
  'Every account and program on this computer can put a program into this folder, and you would start it by its name.': '이 컴퓨터의 모든 계정과 프로그램이 이 폴더에 프로그램을 넣을 수 있고, 이름만 입력해도 그것이 실행됩니다.',
  'Take the permission away with chmod o-w, or remove the folder from PATH.': 'chmod o-w로 권한을 없애거나 PATH에서 이 폴더를 빼세요.',
  'PATH names a folder without its full path. Programs are then looked for in the folder that is open, which can belong to a downloaded project.': 'PATH에 전체 경로가 아닌 폴더가 있습니다. 그러면 현재 열린 폴더에서 프로그램을 찾게 되며, 그곳은 내려받은 프로젝트일 수 있습니다.',
  'Write the full path into PATH, and remove empty entries.': 'PATH에 전체 경로를 쓰고 빈 항목은 지우세요.',
  'Several programs have this name. The first one is started, and the others are hidden.': '이 이름의 프로그램이 여러 개 있습니다. 첫 번째가 실행되고 나머지는 가려집니다.',
  'That is common with a version manager. Check the order in PATH if you expect another version.': '버전 관리 도구를 쓰면 흔한 일입니다. 다른 버전을 기대했다면 PATH 순서를 확인하세요.',
  'This looks like a secret in a file that Git tracks, so everyone with a copy of the repository has it.': 'Git이 추적하는 파일에 비밀 정보로 보이는 것이 있어, 저장소 사본을 가진 모든 사람이 볼 수 있습니다.',
  'Replace it at the service first. Removing it from the file does not remove it from the history.': '먼저 서비스에서 새로 발급받으세요. 파일에서 지워도 Git 기록에는 남습니다.',
  'This looks like a secret in a file that Git does not ignore, so the next commit can include it.': 'Git이 무시하지 않는 파일에 비밀 정보로 보이는 것이 있어, 다음 커밋에 들어갈 수 있습니다.',
  'Add the file to .gitignore, or move the secret to the keychain or to a file outside of the project.': '파일을 .gitignore에 추가하거나, 비밀 정보를 키체인이나 프로젝트 밖의 파일로 옮기세요.',
  'This looks like a secret in a file that stays on this computer. Every program that you start can read it.': '이 컴퓨터에만 있는 파일에 비밀 정보로 보이는 것이 있습니다. 실행하는 모든 프로그램이 읽을 수 있습니다.',
  'Nothing needs to be done if you put it there. Do not copy the folder to others.': '직접 넣은 것이라면 할 일은 없습니다. 이 폴더를 다른 사람에게 복사해 주지 마세요.',
  'Git tracks this file, which usually holds passwords and tokens.': '보통 비밀번호와 토큰이 들어가는 이 파일을 Git이 추적합니다.',
  'Check what is in it. Keep only an example without real values in the repository.': '내용을 확인하고, 저장소에는 실제 값이 없는 예시 파일만 두세요.',
  'Other accounts on this computer may read this file with sign-in data.': '이 컴퓨터의 다른 계정이 로그인 정보가 든 이 파일을 읽을 수 있습니다.',
  'Take the permission away with chmod 600.': 'chmod 600으로 권한을 없애세요.',
  'This action is named by a tag or branch, which its owner can move to other code. The new code then runs with the token and secrets of this job. Name the full commit instead.': '이 액션은 태그나 브랜치로 지정되어 있어 소유자가 다른 코드로 옮길 수 있습니다. 그러면 새 코드가 이 작업의 토큰과 비밀 정보로 실행됩니다. 전체 커밋 해시로 지정하세요.',
  'The workflow runs with the secrets of the repository and checks out the code of a pull request, so anyone who opens one can run code with them. Use the trigger pull_request, or do not run that code.': '이 워크플로는 저장소의 비밀 정보를 가지고 실행되면서 풀 리퀘스트의 코드를 가져옵니다. 누구든 풀 리퀘스트를 열어 그 권한으로 코드를 실행할 수 있습니다. pull_request 트리거를 쓰거나 그 코드를 실행하지 마세요.',
  'This trigger gives a pull request from anyone the secrets and the write token of the repository. It is safe only as long as no step uses the code or the text of the pull request.': '이 트리거는 누구의 풀 리퀘스트에든 저장소의 비밀 정보와 쓰기 토큰을 줍니다. 어떤 단계도 풀 리퀘스트의 코드나 문구를 쓰지 않을 때만 안전합니다.',
  'Git data could not be read: {detail}': 'Git 데이터를 읽을 수 없습니다: {detail}',
  '{count} more folders could not be opened.': '폴더 {count}개를 더 열 수 없었습니다.',
  '{count} folder(s) stored in the cloud were not inspected.': '클라우드에 있는 폴더 {count}개는 검사하지 않았습니다.',
  '{count} folder(s) on other volumes were not inspected.': '다른 볼륨의 폴더 {count}개는 검사하지 않았습니다.',
};

export const ja: Record<string, string> = {
  Overview: '概要',
  Workspace: 'ワークスペース',
  Dependencies: '依存関係',
  Cleanup: 'クリーンアップ',
  Security: 'セキュリティ',
  History: '履歴',
  Light: 'ライト',
  Dark: 'ダーク',
  Auto: '自動',
  Language: '言語',
  'System language': 'システムの言語',

  Inventory: '一覧',
  'Installed Size': 'インストール容量',
  'Possibly Unused': '未使用の可能性',
  Caches: 'キャッシュ',
  'Related Files': '関連ファイル',
  'Delete Apps': 'アプリの削除',
  'Models & Browsers': 'モデルとブラウザ',
  'Old Files': '古いファイル',
  'Supply Chain': 'サプライチェーン',
  'Executable Integrity': '実行ファイルの整合性',
  Activity: 'アクティビティ',
  'Artifact History': '生成物の履歴',

  'Add Workspace': 'ワークスペースを追加',
  'Analyze Workspace': 'ワークスペースを分析',
  'Analyze All': 'すべて分析',
  'Analyzing…': '分析中…',
  'All saved workspaces': '保存したすべてのワークスペース',
  'Enter a folder path': 'フォルダのパスを入力',
  'Home folder': 'ホームフォルダ',
  Folders: 'フォルダ',
  'Show folders': 'フォルダの一覧を表示',
  'Open Folder…': 'フォルダを開く…',
  'Save this folder as a workspace': 'このフォルダをワークスペースとして保存',
  'The home folder is large. A project folder is faster to analyze.': 'ホームフォルダは範囲が広いため、プロジェクトのフォルダのほうが速く分析できます。',
  'Path does not exist': 'パスが存在しません',
  'Path is not a directory': 'フォルダではありません',
  'Path must not be a symbolic link': 'シンボリックリンクは開けません',
  'Enter a full path or one that starts with ~': '完全なパスか、~で始まるパスを入力してください',
  'The home folder could not be found.': 'ホームフォルダが見つかりません。',
  'Scan again': '再スキャン',
  'Scan Caches': 'キャッシュをスキャン',
  Stop: '停止',
  'Stopping…': '停止中…',
  Cancel: 'キャンセル',
  Close: '閉じる',
  Remove: '削除',
  'Add folder': 'フォルダを追加',
  Refresh: '更新',
  Reveal: 'Finderに表示',
  'Copy path': 'パスをコピー',
  Copied: 'コピーしました',
  Failed: '失敗',
  'Export JSON…': 'JSONを書き出す…',
  'Include full paths': '完全なパスを含める',
  Save: '保存',
  Saved: '保存しました',

  'Recommended cleanup': '推奨クリーンアップ',
  'Needs review': '要確認',
  'Available storage': '空き容量',
  Unavailable: '取得できません',
  'Volume storage': 'ボリュームの容量',
  'macOS itself': 'macOS本体',
  'The macOS system. It is sealed and the Mac needs it to run, so nothing here can be removed.': 'macOSのシステムです。保護されていてMacの動作に必要なため、削除できるものはありません。',
  'My files and apps': '自分のファイルとアプリ',
  'Everything you add: apps, documents, photos, downloads, and development files. Cleaning up frees space here.': '自分で追加したすべてのものです。アプリ、書類、写真、ダウンロード、開発用ファイルが入っています。整理するとここの容量が空きます。',
  'Memory on the disk': 'ディスクに移したメモリ',
  'Memory that macOS moves to the disk when it runs short or the Mac sleeps. macOS manages it, and a restart usually makes it smaller.': 'メモリが足りないときやMacのスリープ時に、macOSがディスクへ移した内容です。macOSが管理し、再起動すると通常は小さくなります。',
  'Startup files': '起動用ファイル',
  'What the Mac needs before macOS starts, and parts of the system that are updated on their own. Without it the Mac does not start.': 'macOSの起動前に必要なファイルと、個別に更新されるシステムの一部です。これがないとMacは起動しません。',
  'Repair tools': '修復ツール',
  'A small system that repairs or reinstalls macOS when the Mac does not start. Keep it.': 'Macが起動しないときにmacOSを修復または再インストールする小さなシステムです。残しておいてください。',
  'macOS updates': 'macOSアップデート',
  'Used by macOS while it installs an update.': 'macOSがアップデートのインストール時に使います。',
  'Time Machine backups': 'Time Machineバックアップ',
  'Backups made by Time Machine. Remove old ones in Time Machine, not by hand.': 'Time Machineが作成したバックアップです。古いものは手作業ではなくTime Machineで削除してください。',
  'Another volume on the same disk. All volumes share the free space.': '同じディスクにある別のボリュームです。空き容量はすべてのボリュームで共有します。',
  'Very small volumes, and what the disk needs to manage its files.': 'ごく小さなボリュームと、ディスクがファイルの管理に使う領域です。',
  'Everything else': 'その他',
  '{percent}% of {volume}': '{volume}の{percent}%',
  'Size unavailable': 'サイズを取得できません',
  'See what takes the space': '何が容量を使っているかを見る',
  'Click to see what takes the space': 'クリックすると何が容量を使っているかを確認できます',
  'Not measured yet': 'まだ測定していません',
  '{count} saved folder': '保存したフォルダ {count}件',
  '{count} saved folders': '保存したフォルダ {count}件',
  'Largest artifacts': '最も大きい生成物',
  'Recent cleanup': '最近のクリーンアップ',
  'View history': '履歴を表示',
  'No cleanup operations yet.': 'クリーンアップの履歴はまだありません。',
  'Developer caches': '開発ツールのキャッシュ',

  'Saved workspaces': '保存したワークスペース',
  'Never scanned': '未スキャン',
  'Kept folders': '保護するフォルダ',
  'Scanned, but never cleaned.': 'スキャンしますが、削除しません。',
  'Nothing is marked as Keep.': '保護に指定したフォルダはありません。',
  'Excluded folders': '除外するフォルダ',
  'Never scanned.': 'スキャンしません。',
  'No folder is excluded.': '除外したフォルダはありません。',
  Volumes: 'ボリューム',
  'Startup disk': '起動ディスク',
  'Warn below': '警告の基準',
  Off: 'オフ',
  '{volume} has only {size} available, which is below your limit.':
    '{volume}の空き容量は{size}で、設定した基準を下回っています。',

  Mode: '方法',
  'Move to Trash': 'ゴミ箱に入れる',
  'Delete permanently': '完全に削除',
  'Review cleanup': 'クリーンアップを確認',
  'Select recommended': '推奨項目を選択',
  'Clear selection': '選択を解除',
  '{count} selected': '{count}件を選択',
  'Free up': '確保する容量',
  Select: '選択',
  'Selected: {count}. Frees about {size}.':
    '{count}件を選択しました。約{size}を確保できます。',
  'Recommended items free only about {size}. Newer, shared, or uncertain items are not selected for you.':
    '推奨項目で確保できるのは約{size}だけです。最近使った項目、共有されている項目、不確かな項目は自動では選択しません。',

  Irreversible: '元に戻せません',
  Recoverable: '復元できます',
  'Cleanup finished': 'クリーンアップが完了しました',
  'Cleanup cancelled': 'クリーンアップを中止しました',
  'Move to Trash?': 'ゴミ箱に入れますか？',
  'Delete permanently?': '完全に削除しますか？',
  'This permanently deletes the selected items. This action cannot be undone.':
    '選択した項目を完全に削除します。この操作は取り消せません。',
  'The selected items will be moved to the system Trash, where they can still be recovered. Disk space is released only after you empty the Trash.':
    '選択した項目をゴミ箱に入れます。ゴミ箱から復元できます。ディスクの空き容量は、ゴミ箱を空にするまで増えません。',
  'Expected to free': '確保できる見込み',
  'Expected to free after emptying the Trash': 'ゴミ箱を空にした後に確保できる見込み',
  'About {size}': '約{size}',
  Unknown: '不明',
  'Will be processed': '処理する項目',
  'Included in a selected parent': '選択した親フォルダに含まれる項目',
  'Will be skipped': 'スキップする項目',
  'Skipped: {reason}': 'スキップ: {reason}',
  'Use could not be checked': '使用中かどうかを確認できませんでした',
  'I reviewed the items that DustFril cannot recreate ({items}).':
    'DustFrilが再作成できない項目（{items}）を確認しました。',
  'Checking the selected items…': '選択した項目を確認しています…',
  'Stopping after the current item…': '現在の項目が終わったら停止します…',
  'Processed {completed} of {total}': '{total}件中{completed}件を処理しました',
  'Cleaning…': 'クリーンアップ中…',
  'Moved {size} to the Trash. To release the space, open the Trash in Finder, check its contents, and empty it.':
    '{size}をゴミ箱に入れました。空き容量を増やすには、Finderでゴミ箱を開き、中身を確認してから空にしてください。',
  'Deleted files with {size} of content.': '内容の合計が{size}のファイルを削除しました。',

  'Moved to Trash': 'ゴミ箱に入れました',
  Deleted: '削除しました',
  'Partly deleted': '一部だけ削除しました',
  'Included in its parent': '親フォルダに含まれています',
  'No longer there': 'すでにありません',
  'Changed since the review': '確認後に変更されました',
  'Not allowed': '許可されていません',
  Cancelled: '中止しました',

  'Selected item': '選択した項目',
  'Generated files': '生成されたファイル',
  Cache: 'キャッシュ',
  General: '一般',
  'Low-space warnings': '空き容量の警告',
  'Language, theme, protected and excluded folders, and low-space warnings': '言語、テーマ、保護・除外フォルダ、空き容量の警告',
  Settings: '設定',
  'Application support': 'アプリのサポートデータ',
  'Developer state': '開発ツールの状態',
  'DustFril state': 'DustFrilの状態',
  'User data': 'ユーザーデータ',
  'High confidence': '確実',
  'Medium confidence': '中程度',
  'Low confidence': '不確か',
  'Shared by every project': 'すべてのプロジェクトで共有',
  'Review only': '確認のみ',
  Details: '詳細',
  'Protected: {reason}': '保護: {reason}',

  '{size} on disk': 'ディスク使用量 {size}',
  '{count} artifact': '生成物{count}件',
  '{count} artifacts': '生成物{count}件',
  '{used} used of {total}': '{total}中{used}を使用',
  '{available} available of {total}': '{total}中{available}が空き',
  'No supported development artifacts were found.': '対応する生成物は見つかりませんでした。',
  'Top {count}': '上位{count}件',
  'Largest so far': '現時点で最大の項目',
  Project: 'プロジェクト',
  Artifact: '生成物',
  Size: 'サイズ',
  Status: '状態',
  Recommended: '推奨',
  Keep: '保持',
  'Detected share unavailable': '検出した割合は不明',
  '{percent}% of used storage': '使用容量の{percent}%',
  'Workspace artifacts': 'ワークスペースの生成物',
  'Not scanned or not classified': '未スキャンまたは未分類',
  Available: '空き',
  'Artifacts: {count}, {size} · scanned {date}': '生成物{count}件、{size} · {date}にスキャン',
  'Artifacts: {count}, {size} or more · scanned {date}': '生成物{count}件、{size}以上 · {date}にスキャン',
  'Add the folders that hold your projects to scan them together.': 'プロジェクトのあるフォルダを追加すると、まとめてスキャンします。',
  'Choose Project…': 'プロジェクトを選択…',
  Protected: '保護',
  'Models and browsers': 'モデルとブラウザ',
  'Old files': '古いファイル',
  'Measure Docker': 'Dockerを測定',
  'Measure Models and Browsers': 'モデルとブラウザを測定',
  'Scan Workspaces': 'ワークスペースをスキャン',
  'Choose Folder…': 'フォルダを選択…',
  Incomplete: '一部のみ',

  'Sends only package names and versions to OSV.dev (no code or paths).':
    'パッケージ名とバージョンだけをOSV.devに送信します（コードとパスは送信しません）。',
  'The supply-chain scan inspects lifecycle scripts, dependency sources, and lockfiles offline. It never runs scripts or contacts a service.':
    'サプライチェーンのスキャンは、ライフサイクルスクリプト、依存関係の取得元、ロックファイルをオフラインで検査します。スクリプトの実行や外部サービスへの接続は行いません。',
  'Reading lockfiles…': 'ロックファイルを読み込み中…',
  'Asking OSV.dev about packages: {completed} of {total}':
    'OSV.devにパッケージを照会中: {total}件中{completed}件',
  'Loading advisories: {completed} of {total}': 'アドバイザリを読み込み中: {total}件中{completed}件',
  'The vulnerability lookup failed. This is not a clean result.': '脆弱性の照会に失敗しました。安全という意味ではありません。',
  'Showing the previous result.': '前回の結果を表示しています。',
  'OSV.dev knows no vulnerability for the checked packages.':
    '確認したパッケージについて、OSV.devに登録された脆弱性はありません。',
  'No vulnerability was found in the checked part. The rest is unknown.':
    '確認した範囲に脆弱性はありません。残りは不明です。',
  'Not checked: no package from a supported lockfile was found.':
    '未確認: 対応するロックファイルに照会できるパッケージがありません。',
  'Not checked (partial result)': '未確認（一部のみの結果）',
  'Packages without an answer: {count}': '応答がなかったパッケージ: {count}件',
  'Could not be read': '読み取れません',
  'Unsupported lockfile': '未対応のロックファイル',
  'No lockfile': 'ロックファイルなし',
  'Not inspected': '未検査',
  'General vulnerability': '一般的な脆弱性',
  'The package is affected, but the details could not be loaded.': '影響を受けるパッケージですが、詳細を読み込めませんでした。',
  'Recommended patched version': '推奨される修正バージョン',
  'Known Vulnerabilities': '既知の脆弱性',
  'Vulnerabilities': '脆弱性',
  'Check for Vulnerabilities': '脆弱性を確認',
  'Compares the exact package versions in the lockfiles of the open folder with OSV.dev, a public list of known security problems (CVE, GHSA).':
    '開いているフォルダーのロックファイルにあるパッケージのバージョンを、公開されたセキュリティ問題の一覧であるOSV.dev（CVE、GHSA）と比較します。',
  'You see the whole list first and can leave packages out.': '送信前に一覧をすべて確認し、除外できます。',
  'Shows how severe each problem is, the version that fixes it, and the file to edit.':
    '問題ごとの深刻度、修正されたバージョン、編集するファイルを表示します。',
  'Packages checked': '確認したパッケージ',
  'Fixed in {version}': '修正済みバージョン {version}',
  'Disk Usage': '容量の確認',
  'No patched version is known': '修正バージョンは不明です',
  'Affected projects': '影響を受けるプロジェクト',
  'Official advisory': '公式アドバイザリ',
  Critical: '緊急',
  High: '高',
  Medium: '中',
  Low: '低',
  'Malicious code': '悪意のあるコード',
  'Remote code execution (RCE)': 'リモートコード実行 (RCE)',
  'Code execution': 'コード実行',
  'Command injection': 'コマンドインジェクション',
  'Privilege escalation': '権限昇格',
  'Authentication bypass': '認証回避',
  'Prototype pollution': 'プロトタイプ汚染',
  'Path traversal': 'パストラバーサル',
  'SQL injection': 'SQLインジェクション',
  'Cross-site scripting (XSS)': 'クロスサイトスクリプティング (XSS)',
  'Request forgery (CSRF/SSRF)': 'リクエストフォージェリ (CSRF/SSRF)',
  'Unsafe deserialization': '安全でないデシリアライゼーション',
  'Memory corruption': 'メモリ破損',
  'Information exposure': '情報漏えい',
  'Denial of service (DoS)': 'サービス拒否 (DoS)',
  'Cryptographic weakness': '暗号の脆弱性',
  'Open redirect': 'オープンリダイレクト',
  'Unmaintained package': 'メンテナンス終了',

  // Folder view of a workspace
  Artifacts: '生成物',
  'Folder view': 'フォルダ表示',
  'Workspace views': 'ワークスペースの表示方法',
  'Parent folder': '親フォルダ',
  'Show hidden items': '隠し項目を表示',
  'Filter by name': '名前で絞り込む',
  'This folder': 'このフォルダ',
  'Names in subfolders': 'サブフォルダの名前',
  'Text in files': 'ファイルの内容',
  'Find in this folder': '名前や内容を検索',
  'Where to look': '検索する場所',
  'Generated folders such as node_modules, and .git, are not searched.': 'node_modules などの生成フォルダと .git の中は検索しません。',
  'Searching…': '検索中…',
  '{count} found': '{count}件見つかりました',
  'Nothing was found.': '見つかりませんでした。',
  'Nothing was found before the search was stopped.': '停止するまでに見つかったものはありません。',
  'Only the first {count} matches are listed. A longer text finds fewer.': '{count}件までを表示しています。文字を増やすと絞り込めます。',
  'The search was stopped. There can be more matches.': '検索を停止しました。ほかにも一致する項目があるかもしれません。',
  'Not searched: {items}': '検索していないもの: {items}',
  '{count} files over 10 MB': '10 MBを超えるファイル{count}件',
  '{count} items only in the cloud': 'クラウドにのみある項目{count}件',
  '{count} excluded folders or other volumes': '除外したフォルダや別のボリューム{count}件',
  '{count} unreadable items': '読み取れない項目{count}件',
  '{count} more lines': 'ほか{count}行',
  Line: '行',
  'Sort by': '並べ替え',
  'View as icons': 'アイコンで表示',
  'View as list': 'リストで表示',
  '{count} items': '{count}項目',
  '{count} item': '{count}項目',
  'Reading the folder…': 'フォルダを読み込んでいます…',
  '{count} items could not be read.': '{count}項目を読み取れませんでした。',
  'No items match the filter.': '条件に一致する項目はありません。',
  'This folder is empty.': 'このフォルダは空です。',
  'Resize {column}': '{column}の幅を調整',
  'Drag to change the width. Double-click to reset it.':
    'ドラッグで幅を調整します。ダブルクリックで元に戻ります。',
  'Folder contents': 'フォルダの内容',
  Name: '名前',
  // Names a date column and the state of a lockfile.
  Modified: '変更',
  'Show {count} more': 'さらに{count}件を表示',
  'Measuring…': '測定中…',
  'Not measured': '未測定',
  Excluded: '除外',
  'In the cloud': 'クラウド上',
  'Other volume': '別のボリューム',
  '{size} or more': '{size}以上',
  'Total size not measured': '合計サイズは未測定',
  '{size} or more in total': '合計{size}以上',
  '{size} in total': '合計{size}',
  'Open {name}': '{name}を開く',
  '{name} could run a program when opened. It is shown in its folder instead.':
    '{name} は開くとプログラムが実行される可能性があるため、開かずにフォルダー内の場所だけを表示しました。',
  'Opening it could run a program': '開くとプログラムが実行される可能性があります',
  'Open with {application}': '{application} で開く',
  'Open with the default application': '既定のアプリで開く',
  'No application on this computer opens this file.': 'このファイルを開けるアプリがこのコンピューターにありません。',
  'Only files can be opened.': '開けるのはファイルだけです。',
  Hidden: '隠し',
  Link: 'リンク',

  // Workspace artifacts
  All: 'すべて',
  Age: '経過日数',
  AGE: '経過日数',
  MODE: '方法',
  '{count} days': '{count}日',
  '{days} day(s)': '{days}日',
  '{size} total': '合計{size}',
  'Ecosystem filters': 'エコシステムの絞り込み',
  'Filter artifacts': '生成物を絞り込む',
  'Filter workspace artifacts': 'ワークスペースの生成物を絞り込む',
  'Clear filter': '絞り込みを解除',
  'Select {artifact} in {project} for cleanup': '{project}の{artifact}をクリーンアップ対象に選択',
  'Artifact inspector': '生成物の詳細',
  Inspector: '詳細',
  'Close inspector': '詳細を閉じる',
  'Keep this project': 'このプロジェクトを保護',
  'Analyzing workspace': 'ワークスペースを分析中',
  'DustFril is scanning the selected workspace for supported development artifacts.':
    '選択したワークスペースで、対応する開発生成物を探しています。',
  'Workspace analysis failed': 'ワークスペースの分析に失敗しました',
  'The workspace could not be analyzed. Choose another workspace or try again.':
    'ワークスペースを分析できませんでした。別のワークスペースを選ぶか、もう一度お試しください。',
  'Choose a workspace folder and click Analyze Workspace to find supported development artifacts.':
    'ワークスペースのフォルダを選び、「ワークスペースを分析」を押すと、対応する開発生成物を探します。',
  'No supported development artifacts match the current filter.': '現在の条件に一致する開発生成物はありません。',
  Type: '種類',
  'Sort by {column}': '{column}で並べ替え',
  'This artifact is relatively recent. DustFril did not recommend cleaning it automatically.':
    '比較的新しい生成物のため、自動ではクリーンアップを推奨していません。',
  'This artifact was recently modified. DustFril recommends keeping it.':
    '最近変更された生成物です。保持をおすすめします。',
  'Needs Review': '要確認',
  'Project root': 'プロジェクトの場所',
  Languages: '言語',
  Runtime: 'ランタイム',
  'Build system': 'ビルドシステム',
  Evidence: '根拠',
  Path: 'パス',
  Kind: '分類',
  '{technology} artifact': '{technology}の生成物',
  'Size on disk': 'ディスク使用量',
  'Unknown: files are shared with another location': '不明: 別の場所と共有しているファイルがあります',
  'Unknown: some content could not be measured': '不明: 一部の内容を測定できませんでした',
  'No workspace selected': 'ワークスペースが選択されていません',
  '{path} was not scanned: {reason}': '{path}はスキャンしていません: {reason}',
  'The scan was stopped. Only the items measured until then are shown.':
    'スキャンを停止しました。それまでに測定した項目だけを表示しています。',
  'Some folders could not be read, so sizes are minimums.': '読み取れないフォルダがあるため、サイズは最小値です。',

  // Operation states and progress
  Loading: '読み込み中',
  Complete: '完了',
  Partial: '一部完了',
  Planned: '予定',
  Error: 'エラー',
  'Scan progress': 'スキャンの進行状況',
  'Scanning…': 'スキャン中…',
  'Looking for projects in {folder}…': '{folder}でプロジェクトを探しています…',
  'Looking for projects…': 'プロジェクトを探しています…',
  'Measuring artifacts…': '生成物を測定しています…',
  '{folders} folders · {measured} of {found} artifacts · {size} · {seconds} s':
    'フォルダ{folders}件 · 生成物{found}件中{measured}件 · {size} · {seconds}秒',
  'Inspecting executable integrity…': '実行ファイルの整合性を検査中…',
  'Analyzing workspace…': 'ワークスペースを分析中…',
  'Cleaning selected items…': '選択した項目をクリーンアップ中…',
  'Running supply-chain scan…': 'サプライチェーンをスキャン中…',
  'Scanning GitHub Actions workflows…': 'GitHub Actionsのワークフローをスキャン中…',
  'Loading dependency inventory…': '依存関係の一覧を読み込み中…',
  'Comparing dependency baseline…': '依存関係を基準と比較中…',
  'Accepting dependency baseline…': '依存関係の基準を保存中…',
  'Clearing history…': '履歴を消去中…',
  'Dependency views': '依存関係の画面',
  'Cleanup views': 'クリーンアップの画面',
  'Security tools': 'セキュリティツール',
  'History views': '履歴の画面',

  // Risk levels and findings
  None: 'なし',
  'No finding': '検出なし',
  'No findings': '検出なし',
  Findings: '検出項目',
  '{count} finding': '検出{count}件',
  '{count} findings': '検出{count}件',
  'Highest risk': '最も高いリスク',
  '{risk} risk': 'リスク: {risk}',
  Source: '出所',
  'Package manager': 'パッケージマネージャー',
  'The latest scan failed: {error}. Showing the previous result until another scan completes.':
    '最新のスキャンに失敗しました: {error}。次のスキャンが完了するまで、前回の結果を表示します。',

  // Supply chain
  'Scan Supply Chain': 'サプライチェーンをスキャン',
  'The supply-chain scan failed.': 'サプライチェーンのスキャンに失敗しました。',
  'No supported lockfile format was inspected for this package manager; the result is partial.':
    'このパッケージマネージャーでは対応するロックファイルを検査できなかったため、結果は一部だけです。',
  'Supply-chain scan summary': 'サプライチェーンスキャンの概要',
  'Scan result': 'スキャン結果',
  'No input': '検査対象なし',
  'Ecosystem / manager': 'エコシステム / マネージャー',
  'Nothing was inspected.': '検査した項目はありません。',
  'Lockfile status': 'ロックファイルの状態',
  Lockfile: 'ロックファイル',
  Format: '形式',
  '{count} checked': '{count}件を確認',
  Clean: '変更なし',
  Untracked: 'Gitの追跡対象外',
  'No supported lockfile was checked. Unsupported or not-applicable package managers are not reported as a missing npm lockfile.':
    '対応するロックファイルは確認していません。未対応または該当しないパッケージマネージャーを、npmロックファイルの欠落として報告することはありません。',
  'Lifecycle scripts': 'ライフサイクルスクリプト',
  '{shown} of {count} hooks': 'フック{count}件中{shown}件',
  'Install and lifecycle hooks found in the workspace. A listed script is not itself a malicious finding.':
    'ワークスペースで見つかったインストールとライフサイクルのフックです。一覧にあるだけでは悪意があるとは限りません。',
  'Findings only': '検出項目のみ',
  'Filter lifecycle scripts': 'ライフサイクルスクリプトを検索',
  'No lifecycle scripts match the filter.': '条件に一致するライフサイクルスクリプトはありません。',
  'No supported lifecycle hooks were found.': '対応するライフサイクルフックは見つかりませんでした。',
  'Core risk classification': 'リスクの分類',
  'When it runs': '実行される条件',
  'No security finding was reported for this lifecycle hook.':
    'このライフサイクルフックでは、セキュリティ上の問題は検出されませんでした。',
  'Threat type': '脅威の種類',
  'When it applies': '該当する条件',
  'Affected versions': '影響を受けるバージョン',
  'All versions': 'すべてのバージョン',
  'Known incident': '既知のインシデント',
  'What to do': '推奨される対応',
  'Suspicious script': '不審なスクリプト',
  'Untrusted dependency': '信頼できない依存関係',
  'Known malicious package': '既知の悪意あるパッケージ',
  'Missing lockfile': 'ロックファイルなし',
  'Modified lockfile': '変更されたロックファイル',
  'Untracked lockfile': '追跡されていないロックファイル',
  'Checks the packages, scripts, and lockfiles of the open folder.':
    '開いているフォルダのパッケージ、スクリプト、ロックファイルを検査します。',
  'Inspecting supply chain inputs': 'サプライチェーンを検査中',
  'DustFril is reading supported manifests and lockfiles and applying offline rules.':
    '対応するマニフェストとロックファイルを読み込み、オフラインのルールで検査しています。',
  'Supply-chain inspection failed': 'サプライチェーンの検査に失敗しました',
  'The required project input could not be inspected. Malformed or unreadable input is not treated as clean.':
    '必要なプロジェクトファイルを検査できませんでした。形式が正しくないファイルや読み取れないファイルを、安全とは見なしません。',
  'Scan completed with a warning': 'スキャンは完了しましたが、警告があります',
  'The security result is available, but part of the requested scope needs review.':
    '結果は表示できますが、一部の範囲は確認が必要です。',
  'No supported project input found': '対応するプロジェクトファイルがありません',
  'No supported package manifest, lifecycle script, or lockfile was returned. This is not a clean security verdict.':
    '対応するパッケージマニフェスト、ライフサイクルスクリプト、ロックファイルがありません。安全という意味ではありません。',
  'No findings in the analyzed inputs': '検査したファイルでは検出なし',
  'Scan completed with zero findings': 'スキャン完了、検出なし',
  'The analyzed inputs produced no findings, but the warning above still needs review.':
    '検査したファイルに問題はありませんでしたが、上の警告を確認してください。',
  'The inspected inputs produced no findings from the supported offline rules.':
    '対応するオフラインルールでは問題は検出されませんでした。',

  // Threat explanations
  'File deletion': 'ファイルの削除',
  'Permission change': '権限の変更',
  'Past supply-chain compromise': '過去のサプライチェーン侵害',
  'Unverified source': '未検証の取得元',
  'Unreviewed dependency change': '未確認の依存関係の変更',
  'Runs automatically when this package is installed': 'このパッケージをインストールすると自動で実行されます',
  'Runs automatically when this project is installed or packed':
    'このプロジェクトのインストール時やパッケージ作成時に自動で実行されます',
  'Runs only when this package is installed from Git': 'このパッケージをGitからインストールするときだけ実行されます',
  'Runs only when the package is published, not when it is installed':
    'パッケージの公開時だけ実行され、インストール時には実行されません',
  'Applies when an affected version is installed or loaded': '影響を受けるバージョンをインストールまたは読み込むと該当します',
  'Applies when dependencies are installed or updated': '依存関係のインストール時や更新時に該当します',
  'Install with --ignore-scripts until you have checked the script.':
    'スクリプトを確認するまでは --ignore-scripts を付けてインストールしてください。',
  'Read the command and every file it runs.': 'コマンドと、そこから実行されるすべてのファイルを確認してください。',
  'Review the lockfile diff for unexpected packages, versions, and sources.':
    'ロックファイルの差分に、想定外のパッケージ、バージョン、取得元がないか確認してください。',
  'Confirm that the installed version is a safe one, and replace it if not.':
    'インストール済みのバージョンが安全か確認し、安全でなければ置き換えてください。',
  'If an affected version was installed, replace the tokens and passwords used on this computer.':
    '影響を受けるバージョンをインストールしたことがある場合は、このコンピュータで使ったトークンとパスワードを変更してください。',
  'Pin the source to an exact revision, or use a registry release.':
    '取得元を正確なリビジョンに固定するか、レジストリのリリースを使ってください。',
  'Create the lockfile and commit it to Git.': 'ロックファイルを作成し、Gitにコミットしてください。',
  'A download command is chained to local executable code.': 'ダウンロードしたファイルをそのままローカルで実行します。',
  'Remote content is piped directly to a shell without verification.': 'リモートの内容を検証せずに、直接シェルで実行します。',
  'PowerShell or a dynamic PowerShell expression can execute untrusted code.':
    'PowerShellまたは動的なPowerShell式が、信頼できないコードを実行する可能性があります。',
  'The script changes file ownership or executable permissions.': 'ファイルの所有者や実行権限を変更します。',
  'The script recursively and forcibly deletes files.': 'ファイルを下位フォルダまで強制的に削除します。',
  "Package name matches DustFril's built-in list of historically compromised packages; verify the exact version and replace it if affected.":
    'DustFrilに内蔵された侵害履歴の一覧にあるパッケージです。正確なバージョンを確認し、影響を受ける場合は置き換えてください。',
  'A malicious package with a name similar to babel-cli that sent environment variables to an attacker (2017).':
    'babel-cliに似た名前で、環境変数を攻撃者に送信した悪意あるパッケージです（2017年）。',
  'A malicious package with a name similar to cross-env that sent environment variables to an attacker (2017).':
    'cross-envに似た名前で、環境変数を攻撃者に送信した悪意あるパッケージです（2017年）。',
  'A hijacked maintainer account published versions that installed password-stealing malware (November 2021).':
    '乗っ取られたメンテナーのアカウントから、パスワードを盗むマルウェア入りのバージョンが公開されました（2021年11月）。',
  'A hijacked maintainer account published a version that stole npm access tokens (July 2018).':
    '乗っ取られたメンテナーのアカウントから、npmのアクセストークンを盗むバージョンが公開されました（2018年7月）。',
  'A new maintainer added the malicious dependency flatmap-stream to steal cryptocurrency wallets (2018).':
    '新しいメンテナーが、暗号資産のウォレットを盗むために悪意ある依存関係flatmap-streamを追加しました（2018年）。',
  'Carried the hidden code that stole cryptocurrency wallets through event-stream (2018).':
    'event-streamを通じて暗号資産のウォレットを盗むコードが隠されていました（2018年）。',
  'The maintainer added code that overwrote files by location or wrote protest messages (2022). A hijacked account later published versions that stole credentials (May 2026).':
    'メンテナーが、地域に応じてファイルを上書きしたり抗議文を残したりするコードを追加しました（2022年）。その後、乗っ取られたアカウントから認証情報を盗むバージョンが公開されました（2026年5月）。',
  'A hijacked maintainer account published versions that installed a cryptocurrency miner and stole passwords (October 2021).':
    '乗っ取られたメンテナーのアカウントから、暗号資産を採掘しパスワードを盗むバージョンが公開されました（2021年10月）。',
  'Expected lockfile is missing; dependency resolution is not reproducible.':
    '必要なロックファイルがないため、依存関係を同じ状態で再現できません。',
  'Lockfile differs from the committed Git state; review the dependency changes before installation.':
    'ロックファイルがGitにコミットされた内容と異なります。インストールする前に依存関係の変更を確認してください。',
  'Lockfile is not tracked by Git; dependency resolution can change without review.':
    'ロックファイルがGitで追跡されていないため、依存関係が確認なしに変わる可能性があります。',
  'Dependency lock entry resolves outside the supported public npm registries; review the artifact source.':
    'ロックファイルの依存関係が、対応する公開npmレジストリ以外を参照しています。取得元を確認してください。',
  'Bun lock entry resolves outside the supported public npm registries; review the artifact source.':
    'Bunのロックファイルの依存関係が、対応する公開npmレジストリ以外を参照しています。取得元を確認してください。',
  'Cargo lock entry resolves outside crates.io; review the source and pinned revision.':
    'Cargoのロックファイルの依存関係がcrates.io以外を参照しています。取得元と固定されたリビジョンを確認してください。',
  'Git or GitHub source': 'GitまたはGitHub',
  'HTTP URL': 'HTTPのURL',
  'HTTPS URL': 'HTTPSのURL',
  'local or workspace source': 'ローカルまたはワークスペース',
  'repository shorthand': 'リポジトリの省略表記',
  'Git source': 'Git',
  'local path': 'ローカルパス',
  'URL source': 'URL',
  'alternate registry': '別のレジストリ',
  'Symbolic links are not followed; this project was not inspected.':
    'シンボリックリンクはたどらないため、このプロジェクトは検査していません。',
  'Yarn lockfiles are not supported.':
    'Yarnのロックファイルには対応していません。',
  'The binary bun.lockb format is not supported.':
    'バイナリ形式のbun.lockbには対応していません。',

  // GitHub Actions
  'GitHub Actions': 'GitHub Actions',
  'Static offline inspection of local workflow files. Nothing is executed, uploaded, or resolved from GitHub.':
    'ローカルのワークフローファイルをオフラインで静的に検査します。実行、アップロード、GitHubからの取得は行いません。',
  'Scan Workflows': 'ワークフローをスキャン',
  'The workflow scan failed.': 'ワークフローのスキャンに失敗しました。',
  'Workflow scan summary': 'ワークフロースキャンの概要',
  'Workflows inspected': '検査したワークフロー',
  'Jobs parsed': '解析したジョブ',
  'Supported findings': '検出項目',
  'Workflow overview': 'ワークフローの概要',
  '{count} parsed': '{count}件を解析',
  '{count} job': 'ジョブ{count}件',
  '{count} jobs': 'ジョブ{count}件',
  '{count} step': 'ステップ{count}件',
  '{count} steps': 'ステップ{count}件',
  '{count} notice': '通知{count}件',
  '{count} notices': '通知{count}件',
  Analyzed: '解析済み',
  Workflow: 'ワークフロー',
  Job: 'ジョブ',
  Step: 'ステップ',
  'job: {job}': 'ジョブ: {job}',
  'Workflow scope': 'ワークフロー全体',
  'Secret reference': 'シークレットの参照',
  'Reference name unavailable': '参照名は不明',
  'Known sink': '出力先',
  'Supported sink': '対応する出力先',
  'Checks the workflow files of the open folder and of every Git repository in it.':
    '開いているフォルダとその中の Git リポジトリにあるワークフローを検査します。',
  'Inspecting workflows': 'ワークフローを検査中',
  'DustFril is parsing local workflow structure and applying supported static rules.':
    'ローカルのワークフロー構造を解析し、対応する静的ルールで検査しています。',
  'Workflow inspection failed': 'ワークフローの検査に失敗しました',
  'The workflow files could not be inspected. Malformed or unreadable input is not treated as clean.':
    'ワークフローファイルを検査できませんでした。形式が正しくないファイルや読み取れないファイルを、安全とは見なしません。',
  'Command findings': 'コマンドの検出項目',
  'Suspicious run commands that match a supported rule.': '対応するルールに一致した不審な実行コマンドです。',
  'Permission findings': '権限の検出項目',
  'Effective workflow/job token permissions, including exact write scopes.':
    'ワークフローとジョブに適用されるトークンの権限と、正確な書き込み範囲です。',
  'Secret-exposure findings': 'シークレットの露出',
  'Only direct references reaching supported stdout or network sinks are reported as findings.':
    '標準出力またはネットワークに直接渡される参照だけを報告します。',
  'No workflow files found': 'ワークフローファイルがありません',
  'The open folder and the Git repositories in it have no .github/workflows/*.yml or *.yaml files. That is an empty inspection result, not a clean security verdict.':
    '開いているフォルダとその中のGitリポジトリには、.github/workflows/*.ymlや*.yamlがありません。検査対象がないという結果であり、安全という判定ではありません。',
  'Analysis is partial': '解析は一部のみです',
  'Some workflow semantics are outside the supported offline rules. The notices below do not claim those paths are safe or leaked.':
    '一部の動作はオフラインルールでは判断できません。以下の通知は、安全または漏えいを示すものではありません。',
  'No supported findings in the analyzed paths': '解析した範囲では検出なし',
  'No supported findings': '検出なし',
  'The analyzed portions produced no findings; review the partial-analysis notices before treating the result as complete.':
    '解析した部分では問題は検出されませんでした。完全な結果と見なす前に、部分解析の通知を確認してください。',
  'The inspected workflows produced no findings from the supported local rules.':
    '対応するローカルルールでは問題は検出されませんでした。',
  'Suspicious command': '不審なコマンド',
  'Token permissions': 'トークンの権限',
  'Secret exposure': 'シークレットの露出',
  "Effective token permissions are not declared; repository and event defaults are outside this offline analyzer's scope.":
    'トークンの権限が宣言されていません。リポジトリとイベントの既定値は、オフライン検査では確認できません。',
  'The workflow grants write access to every available GitHub token permission, so a compromised step can act broadly with the token.':
    'ワークフローがGitHubトークンのすべての権限に書き込みを許可しています。1つのステップが侵害されるだけで、トークンを広く悪用される可能性があります。',

  // Dependencies
  'Read-only manifest and lockfile inventory with explicit baseline comparison.':
    'マニフェストとロックファイルの依存関係を読み取り専用で表示し、指示したときに基準と比較します。',
  'Load Inventory': '一覧を読み込む',
  'Compare Baseline': '基準と比較',
  'Accept Baseline': '基準として保存',
  'Refreshing the inventory…': '一覧を更新中…',
  'Current inventory': '現在の一覧',
  '{count} report': 'レポート{count}件',
  '{count} reports': 'レポート{count}件',
  Manifest: 'マニフェスト',
  'Not reported': '情報なし',
  'Unrecognized format': '不明な形式',
  '{ecosystem} resolved packages': '{ecosystem}の解決済みパッケージ',
  'Unique direct': '直接依存',
  'Resolved packages': '解決済みパッケージ',
  Transitive: '間接',
  Direct: '直接',
  'Duplicate resolved versions': '重複するバージョン',
  '{count} package': 'パッケージ{count}件',
  '{count} packages': 'パッケージ{count}件',
  'No duplicate resolved versions reported.': '重複するバージョンはありません。',
  Package: 'パッケージ',
  Version: 'バージョン',
  Scope: '範囲',
  'No resolved package entries are available.': '解決済みパッケージの情報がありません。',
  'Baseline comparison': '基準との比較',
  'Identity:': '識別子:',
  'Comparison is unavailable because no complete inventory was returned. The stored baseline was not changed.':
    '完全な一覧がないため比較できません。保存済みの基準は変更していません。',
  'No logical dependency changes detected.': '依存関係の変更はありません。',
  'Unknown package': '不明なパッケージ',
  'No package context reported': 'パッケージ情報なし',
  'No version reported': 'バージョン情報なし',
  'Loading dependency inventory': '依存関係の一覧を読み込み中',
  'DustFril is reading supported manifests and lockfiles.': '対応するマニフェストとロックファイルを読み込んでいます。',
  'Dependency inventory failed': '依存関係の一覧を読み込めませんでした',
  'The inventory could not be read. A parse failure is not treated as zero dependencies.':
    '一覧を読み取れませんでした。解析の失敗を、依存関係がないものとは見なしません。',
  'Load the current dependency inventory, or compare it with the stored accepted baseline.':
    '現在の依存関係の一覧を読み込むか、保存済みの基準と比較してください。',
  Added: '追加',
  Removed: '削除',
  'Version changed': 'バージョンの変更',
  'Source changed': '取得元の変更',
  Unsupported: '未対応',
  Parsed: '解析済み',
  Missing: 'なし',
  'Baseline created': '基準を作成しました',
  Compared: '比較済み',
  'The first complete observation established the baseline. No dependencies are treated as newly added.':
    '最初の完全な一覧を基準として保存しました。新しく追加されたと見なす依存関係はありません。',
  'Changes are shown below. Compare does not update the accepted baseline.':
    '変更は以下のとおりです。比較しても保存済みの基準は変わりません。',
  'The current logical inventory matches the accepted baseline.': '現在の一覧は保存済みの基準と一致しています。',
  'A complete inventory is required before the current state can be compared.':
    '比較するには、完全な一覧が必要です。',
  'Java dependency analysis is not supported; Maven and Gradle formats require a separate design.':
    'Javaの依存関係の解析には対応していません（Maven、Gradle）。',
  'Dependency analysis is not supported for this ecosystem.': 'このエコシステムの依存関係の解析には対応していません。',
  'Node dependency reporting requires a package.json manifest.': 'Nodeの依存関係の表示にはpackage.jsonが必要です。',
  'Rust dependency reporting requires a Cargo.toml manifest.': 'Rustの依存関係の表示にはCargo.tomlが必要です。',
  'Cargo workspace dependency reporting is not supported yet; member manifests require a separate workspace-aware design.':
    'Cargoワークスペースの依存関係の表示にはまだ対応していません。',
  'This lockfile records resolved packages but does not preserve enough graph context for a trustworthy direct/transitive split.':
    'このロックファイルの情報だけでは、直接依存と間接依存を正確に区別できません。',
  'Legacy binary bun.lockb is not supported by the dependency report.':
    '旧バイナリ形式のbun.lockbには対応していません。',
  'Yarn lockfiles are not supported by the dependency report.': 'Yarnのロックファイルには対応していません。',
  'The package.json packageManager declares an unsupported package manager.':
    'package.jsonのpackageManagerに、未対応のパッケージマネージャーが指定されています。',
  'the inventory is not complete': '一覧が完全ではありません',

  // Installed size
  'Installed size': 'インストール容量',
  'Scanned {date}.': '{date}にスキャンしました。',
  'Measure Dependencies': '依存関係を測定',
  'Measured {measured} of {total} packages…': 'パッケージ{total}件中{measured}件を測定しました…',
  'Looking for installed packages…': 'インストール済みのパッケージを探しています…',
  'This starts when the running work is finished.': '実行中の処理が終わると始まります。',
  'Report views': '情報の画面',
  'Crates and global packages': 'クレートとグローバルパッケージ',
  'What Cargo, npm, and Bun downloaded for every project, one by one. This list only reports.':
    'Cargo、npm、Bunがすべてのプロジェクト用にダウンロードしたものを一つずつ表示します。この一覧は表示だけを行います。',
  'No crates or global packages were found.': 'クレートやグローバルパッケージは見つかりませんでした。',
  'Part of the Cargo caches above.': '上のCargoキャッシュに含まれている容量です。',
  'Open a folder first': '先にフォルダを開いてください',
  'Project caches': 'プロジェクトのキャッシュ',
  'Project Caches': 'プロジェクトのキャッシュ',
  'Scan Project Caches': 'プロジェクトのキャッシュをスキャン',
  'No project in the open folder has a cache that DustFril knows.':
    '開いているフォルダのプロジェクトに、DustFrilが認識できるキャッシュはありません。',
  'They can be created again. Clean them under Artifacts.': 'もう一度作成できます。「生成物」でクリーンアップしてください。',
  'They may still be needed elsewhere. See the caches under Cleanup.':
    '別の場所でまだ必要かもしれません。「クリーンアップ」のキャッシュを確認してください。',
  'The open folder: its files, artifacts, and dependencies': '開いているフォルダのファイル、生成物、依存関係',
  'For the whole computer: caches, leftovers, and applications': 'コンピュータ全体のキャッシュ、残ったファイル、アプリ',
  'Dependencies & Caches': '依存関係とキャッシュ',
  'Caches and stores that package managers and build tools such as Cargo, npm, Gradle, Xcode, Go, and CocoaPods share between all projects. Scanning only reads folder sizes.':
    'Cargo、npm、Gradle、Xcode、Go、CocoaPodsなどのパッケージマネージャーとビルドツールが、すべてのプロジェクトで共有するキャッシュです。スキャンではフォルダのサイズだけを読み取ります。',
  'Caches that build tools keep inside the projects of the open folder, such as .next/cache and .gradle. Scanning only reads folder sizes.':
    '.next/cacheや.gradleのように、ビルドツールが開いているフォルダのプロジェクト内に置くキャッシュです。スキャンではフォルダのサイズだけを読み取ります。',
  'Node.js packages installed in the open folder. This page only reports. To free space, remove their folders under Artifacts. Shared downloads are under Cleanup.':
    '開いているフォルダにインストールされたNode.jsパッケージです。この画面は表示だけを行います。容量を空けるには「生成物」でそのフォルダを削除してください。共有のダウンロードは「クリーンアップ」にあります。',
  'DustFril looks for files that no installed application claims and decides which of them can go. Only file names and records on this Mac are read.':
    'インストール済みのどのアプリのものでもないファイルを探し、削除してよいか判断します。このMacのファイル名と記録だけを読み取ります。',
  'Package metadata and file sizes are read. No package manager is started.':
    'パッケージのメタデータとファイルサイズだけを読み取ります。パッケージマネージャーは起動しません。',
  'No installed Node.js packages were found.': 'インストール済みのNode.jsパッケージは見つかりませんでした。',
  'Global {manager} packages': '{manager}のグローバルパッケージ',
  'DustFril cannot tell whether you still use these and never removes them. To remove one yourself:':
    'まだ使っているか判断できないため、DustFrilは削除しません。自分で削除する場合:',
  'Largest packages of {project}': '{project}で最も大きいパッケージ',
  '{size} in {count} packages': 'パッケージ{count}件、{size}',
  '{size} or more in {count} packages': 'パッケージ{count}件、{size}以上',
  'Compared with {lockfile}: {extra} installed but not recorded, {absent} recorded but not installed (normal for other platforms).':
    '{lockfile}と比較: インストール済みで記録なし{extra}件、記録ありで未インストール{absent}件（別のプラットフォーム用なら正常）。',
  'the lockfile': 'ロックファイル',
  'Not compared with a lockfile. {reason}': 'ロックファイルと比較していません。{reason}',
  '{size} is shared with files outside this folder, such as a package store.':
    '{size}は、パッケージストアなどこのフォルダの外のファイルと共有しています。',
  '{count} links to other folders are not measured.': '別のフォルダへのリンク{count}件は測定していません。',
  '{count} folders have no readable package metadata.': 'フォルダ{count}件には、読み取れるパッケージのメタデータがありません。',
  '{count} smaller packages take up {size}.': 'より小さいパッケージ{count}件が{size}を使用しています。',
  'Packages installed more than once': '複数回インストールされたパッケージ',
  '{count} copies': '{count}個のコピー',
  'installed as {name}': '{name}としてインストール',
  'not in the lockfile': 'ロックファイルに記録なし',
  Notes: '備考',
  'Downloaded crates': 'ダウンロード済みのクレート',
  '{size} in {count} crates': 'クレート{count}件、{size}',
  'Use is unknown, because not every scanned project has a readable lockfile.':
    '読み取れるロックファイルがないプロジェクトがあるため、使用中かどうかは不明です。',
  '{size} is not recorded in the {count} lockfiles of your workspaces. Projects elsewhere, installed tools, and offline builds may still need it.':
    '{size}は、ワークスペースのロックファイル{count}件に記録がありません。別の場所のプロジェクト、インストール済みのツール、オフラインビルドで必要な場合があります。',
  'Largest downloaded crates': '最も大きいダウンロード済みクレート',
  '{count} smaller crates take up {size}.': 'より小さいクレート{count}件が{size}を使用しています。',
  Crate: 'クレート',
  Lockfiles: 'ロックファイル',
  'In a lockfile': 'ロックファイルに記録あり',
  'Not observed': '確認されていません',

  // Executable integrity
  'Restore defaults': '初期設定に戻す',
  'Run integrity scan': '整合性スキャンを実行',
  'Executable integrity scan controls': '実行ファイルの整合性スキャンの設定',
  'Tools to inspect': '検査するツール',
  '{count} tool selected': 'ツール{count}件を選択',
  '{count} tools selected': 'ツール{count}件を選択',
  'Additional tool name or path': '追加するツールの名前またはパス',
  '/path/to/tool or tool-name': '/path/to/tool またはツール名',
  Add: '追加',
  'Executable integrity results': '実行ファイルの整合性の結果',
  'Comparing a new scan with the previous result…': '新しいスキャンを前回の結果と比較中…',
  'The latest scan failed: {error}. The result below is from the previous completed scan.':
    '最新のスキャンに失敗しました: {error}。以下は前回完了したスキャンの結果です。',
  Checked: '確認済み',
  'Path / content changes': 'パス / 内容の変更',
  'Signature review': '署名の確認が必要',
  'Not resolved': '見つかりません',
  'Not available': '情報なし',
  '{count} bytes': '{count}バイト',
  'Current SHA-256': '現在のSHA-256',
  'Previous SHA-256': '以前のSHA-256',
  'No signature result is available because the target could not be inspected.':
    '対象を検査できなかったため、署名の結果はありません。',
  'Signature evidence': '署名の情報',
  'Run an explicit scan to establish or compare the local executable-integrity baseline.':
    'スキャンを実行すると、ローカルの整合性の基準を作成または比較します。',
  'Inspecting developer tools': '開発ツールを検査中',
  'DustFril is resolving paths, reading metadata, hashing bytes, and collecting supported signature evidence.':
    'パスの解決、メタデータの読み取り、ハッシュの計算、対応する署名情報の収集を行っています。',
  'Integrity scan failed': '整合性スキャンに失敗しました',
  'The executable-integrity scan could not be completed.': '実行ファイルの整合性スキャンを完了できませんでした。',
  'No tools inspected': '検査したツールなし',
  'Select at least one supported developer tool and run the scan again.':
    '対応する開発ツールを1つ以上選び、もう一度スキャンしてください。',
  'Resolved path': '解決されたパス',
  'Canonical target': '実際の対象',
  'Symlink target': 'シンボリックリンクの対象',
  'Previous resolved path': '以前のパス',
  'Observed at': '確認日時',
  'Signer / publisher': '署名者 / 発行元',
  'Team identifier': 'チーム識別子',
  'Verification code': '検証コード',
  'Verifier message': '検証メッセージ',
  'New baseline': '新しい基準',
  Unchanged: '変更なし',
  'Content changed': '内容が変更されました',
  'Resolved path changed': 'パスが変更されました',
  'Inspection failed': '検査に失敗しました',
  Valid: '有効',
  Unsigned: '未署名',
  Invalid: '無効',
  macOS: 'macOS',
  Windows: 'Windows',
  Linux: 'Linux',
  Other: 'その他',
  'codesign accepted the executable signature': 'codesignが実行ファイルの署名を確認しました',
  'codesign accepted the executable signature; signer metadata is unavailable':
    'codesignが実行ファイルの署名を確認しましたが、署名者の情報はありません',
  'codesign found no supported signature': 'codesignは対応する署名を見つけられませんでした',
  'codesign rejected the executable signature': 'codesignが実行ファイルの署名を拒否しました',
  'codesign could not classify the verification result': 'codesignの検証結果を分類できませんでした',
  'codesign returned an unexpected verification result': 'codesignが予期しない検証結果を返しました',
  'macOS signature verifier could not be started': 'macOSの署名検証ツールを起動できませんでした',
  'The executable could not be inspected': '実行ファイルを検査できませんでした',
  'The executable changed while signature verification was in progress': '署名の検証中に実行ファイルが変更されました',
  'Linux does not provide a universal executable code-signature verifier':
    'Linuxには共通の実行ファイル署名検証ツールがありません',
  'Windows Authenticode verification is not implemented in this build':
    'このビルドはWindows Authenticodeの検証に対応していません',
  'No executable code-signature verifier is implemented for this platform':
    'このプラットフォームの実行ファイル署名の検証には対応していません',
  'no DustFril signature verifier is configured for this platform': 'このプラットフォームで使える署名検証ツールがありません',

  // Labels built from identifiers and file dialogs
  'Suspicious Script': '不審なスクリプト',
  'Untrusted Dependency': '信頼できない依存関係',
  'Known Malicious Package': '既知の悪意あるパッケージ',
  'Missing Lockfile': 'ロックファイルなし',
  'Modified Lockfile': '変更されたロックファイル',
  'Untracked Lockfile': '追跡されていないロックファイル',
  'stdout / logging': '標準出力 / ログ',
  'network request': 'ネットワークリクエスト',

  // Folder view: everything inside
  'Checking {name}…': '{name} を確認中…',
  '{name} was not moved': '{name}: 移動しませんでした',
  '{name} was not moved: {reason}': '{name}: 移動しませんでした。{reason}',
  'Moving {name} to the Trash…': '{name} をゴミ箱に移動中…',
  '{name} is in the Trash. Emptying the Trash frees {size}.':
    '{name}: ゴミ箱に入れました。ゴミ箱を空にすると {size} 空きます。',
  'Folders inside the open folder that a project can create again. Analyze Workspace shows which of them can be removed.':
    '開いているフォルダの中で、プロジェクトが再び作成できるフォルダです。削除できるものはワークスペースの分析で分かります。',
  'File count': 'ファイル数',
  'With subfolders': 'サブフォルダも含む',
  'Looks through everything inside the open folder and lists up to {count} of the largest items. Size and age are hints, not reasons to delete.':
    '開いているフォルダの中をすべて調べ、大きいものから最大 {count} 件を表示します。サイズと期間は参考情報であり、削除する理由ではありません。',
  'Choose Folder': 'フォルダを選択',
  '{count} files': 'ファイル{count}件',
  Show: '表示',
  'Largest files': '最も大きいファイル',
  'Installers and archives': 'インストーラとアーカイブ',
  'Search names': '名前を検索',
  'Minimum size': '最小サイズ',
  Any: '指定なし',
  'Unchanged for': '変更されていない期間',
  'Any time': '指定なし',
  '1 year': '1年',
  Folder: 'フォルダ',
  'Nothing to show.': '表示する項目はありません。',
  'changed {date}': '{date}に変更',
  'Project artifact': 'プロジェクトの生成物',
  'Cargo profile': 'Cargoプロファイル',
  'Incremental build data': '増分ビルドのデータ',
  'Git data': 'Gitのデータ',
  Installer: 'インストーラ',
  Archive: 'アーカイブ',
  '{count} other volumes were not entered.': '別のボリューム{count}件は確認していません。',
  '{count} items are stored in the cloud.': '{count}項目はクラウドに保存されています。',
  '{count} folders are excluded.': 'フォルダ{count}件を除外しました。',

  // Related files and reviews
  'Related files': '関連ファイル',
  'Choose a project, file, tool cache, or application to see what provably belongs to it. The item you choose is never selected for you.':
    'プロジェクト、ファイル、ツールのキャッシュ、アプリを選ぶと、確実に関連する項目を表示します。選んだ項目が自動で選択されることはありません。',
  'Choose a Project or Folder': 'プロジェクトまたはフォルダを選択',
  'Choose a File or Application': 'ファイルまたはアプリを選択',
  'Choose File or App': 'ファイルまたはアプリを選択',
  'Looking for related files…': '関連ファイルを探しています…',
  'DustFril looks only at documented locations. It never searches your disk for similar names.':
    '文書化された場所だけを確認します。似た名前をディスクから探すことはありません。',
  'version {version}': 'バージョン{version}',
  'Nothing else provably belongs to this item.': '確実に関連する項目はほかにありません。',
  File: 'ファイル',
  'Developer cache': '開発ツールのキャッシュ',
  Application: 'アプリ',
  'Not supported': '未対応',
  'Cleanup mode': 'クリーンアップの方法',
  '{count} not fully measured': '{count}件は一部のみ測定',
  'Last changed': '最終変更日',
  'DustFril does not remove this. Use:': 'DustFrilはこの項目を削除しません。次を使ってください:',
  'Official documentation': '公式ドキュメント',
  'The application creates its cache again. It may start more slowly once.':
    'アプリがキャッシュを作り直します。最初の起動だけ遅くなることがあります。',
  "Resets the application's settings.": 'アプリの設定がリセットされます。',
  'The application no longer reopens its last windows.': 'アプリは前回のウインドウを開き直さなくなります。',
  'May contain content you created in the application.': 'アプリで作成した内容が含まれている可能性があります。',
  "Holds the application's documents, settings, and caches together.":
    'アプリの書類、設定、キャッシュがまとめて入っています。',
  'Applications can only be reviewed on macOS. This does not mean that nothing is left behind.':
    'アプリの確認はmacOSでのみ行えます。残っているファイルがないという意味ではありません。',
  'Applications from Apple are not reviewed.': 'Appleのアプリは確認の対象外です。',
  'Removes the application. Its settings and data stay unless you select them too.':
    'アプリを削除します。設定とデータは、あわせて選択しない限り残ります。',
  'Finder, which asks for an administrator when one is needed': 'Finder（必要な場合は管理者の許可を求めます）',
  'Finder, after you checked its contents': '内容を確認したうえでFinder',
  'Only items named after the exact bundle identifier are listed. Shared group containers, login items, and Keychain entries are not looked at.':
    'バンドル識別子と名前が完全に一致する項目だけを表示します。共有グループコンテナ、ログイン項目、キーチェーンは確認しません。',
  'It has no application metadata (Contents/Info.plist).': 'アプリのメタデータ（Contents/Info.plist）がありません。',
  'Its application metadata is not a regular file.': 'アプリのメタデータが通常のファイルではありません。',
  'Its application metadata cannot be read.': 'アプリのメタデータを読み取れません。',
  'Its metadata does not describe an application.': 'アプリを示すメタデータではありません。',
  'Its metadata has no bundle identifier.': 'メタデータにバンドル識別子がありません。',
  'Its bundle identifier is not valid.': 'バンドル識別子が正しくありません。',
  'It is a symbolic link. Choose the item it points to.': 'シンボリックリンクです。リンク先の項目を選んでください。',
  'It is neither a file nor a folder.': 'ファイルでもフォルダでもありません。',
  'It contains your home folder.': 'ホームフォルダが含まれています。',
  'Only this cache is listed. It is shared by every project.':
    'このキャッシュだけを表示します。すべてのプロジェクトで共有しています。',
  'Some folders could not be read, so this list may be incomplete.':
    '読み取れないフォルダがあるため、この一覧は完全ではない可能性があります。',
  'Removes the whole project, including source files that may exist nowhere else.':
    'ほかの場所にない可能性があるソースファイルも含め、プロジェクト全体を削除します。',
  'Caches that other projects share are not listed. They are on the Caches tab.':
    'ほかのプロジェクトと共有するキャッシュは表示しません。キャッシュタブで確認できます。',
  'You picked this item': '自分で選んだ項目',
  'The file names this source map in its last line': 'ファイルの最終行にこのソースマップの名前があります',
  'Debuggers show the generated code instead of the original source.':
    'デバッガが元のソースではなく生成されたコードを表示します。',
  'The bundle holds debug symbols for a binary with this exact name':
    'この名前と完全に一致するバイナリのデバッグシンボルが入っています',
  'Crash reports and debuggers lose function names until the next build.':
    '次のビルドまで、クラッシュレポートとデバッガに関数名が表示されません。',
  'Removes this file. DustFril does not know whether another copy exists.':
    'このファイルを削除します。別のコピーがあるかどうかは分かりません。',
  'Only source maps and debug symbols that name this exact file are looked for.':
    'このファイルを正確に示すソースマップとデバッグシンボルだけを探します。',
  'The next dependency comparison starts from a new baseline. This is deleted at once and does not go to the Trash.':
    '次の依存関係の比較は新しい基準から始まります。ゴミ箱には入らず、すぐに削除されます。',
  'The artifact history of this project starts again. This is deleted at once and does not go to the Trash.':
    'このプロジェクトの生成物の履歴が最初からになります。ゴミ箱には入らず、すぐに削除されます。',
  'it contains files committed to Git': 'Gitにコミットされたファイルが含まれています',
  'it is a symbolic link': 'シンボリックリンクです',
  'it no longer exists': 'すでに存在しません',
  'some of its content is stored in the cloud': '一部の内容がクラウドにあります',
  'another volume is mounted inside it': '中に別のボリュームがマウントされています',
  'Git does not ignore this location, so it may hold work you created':
    'Gitの無視対象ではないため、自分で作成したものが含まれている可能性があります',
  'Ignored by the repository': 'リポジトリで無視されています',
  'You marked this folder as Keep.': '保護に指定したフォルダです。',

  // Applications, folders, and what removing an item leads to
  LaunchAgent: 'LaunchAgent',
  'Application itself': 'アプリ本体',
  'Protected area': '保護領域',
  'High confidence (bundle ID match)': '高い信頼度（Bundle ID一致）',
  'Medium confidence (app name match · check first)': '中程度の信頼度（アプリ名一致・要確認）',
  'Review related files': '関連ファイルを確認',
  'Choose or drop an application, project, file, or folder to see what belongs to it. The item you choose is never selected for you.':
    'アプリ、プロジェクト、ファイル、フォルダを選ぶかドロップすると、それに属する項目を表示します。選んだ項目自体は自動では選択しません。',
  'All applications': 'アプリの一覧',
  'Drop the item to review its related files.': 'ドロップすると関連ファイルを確認します。',
  'Drop to open this folder': 'ドロップするとこのフォルダを開きます',
  'Another folder can be opened when the running work is finished.':
    '実行中の処理が終わると、別のフォルダを開けます。',
  'Drop one item at a time.': '一度に1つだけドロップしてください。',
  'Installed applications': 'インストール済みのアプリ',
  'Search applications': 'アプリを検索',
  'Recently changed first': '最近変更された順',
  'Reading installed applications…': 'インストール済みのアプリを読み込んでいます…',
  'Applications can only be listed on macOS.': 'アプリの一覧はmacOSでのみ表示できます。',
  '{path} could not be read.': '{path}を読み込めませんでした。',
  'No application matches.': '一致するアプリがありません。',
  'No applications were found.': 'アプリが見つかりませんでした。',
  'Applications from Apple are not listed.': 'Appleのアプリは表示しません。',
  'Left out because their metadata could not be read: {count}.': '情報を読み取れず除外したアプリ: {count}件。',
  'Network cache': 'ネットワークキャッシュ',
  'Web content data': 'Webコンテンツのデータ',
  Logs: 'ログ',
  'Settings for this Mac': 'このMac専用の設定',
  Cookies: 'Cookie',
  'Saved windows': '保存されたウインドウの状態',
  'Application scripts': 'アプリのスクリプト',
  'Sandbox container': 'サンドボックスコンテナ',
  'The application creates its network cache again.': 'アプリがネットワークキャッシュを作り直します。',
  'Removes data that web content saved in the application. You may be signed out, and content saved only here is lost.':
    'アプリ内のWebコンテンツが保存したデータを削除します。サインアウトされることがあり、ここにしかない内容は失われます。',
  'Removes past log files. They can help to explain earlier problems.':
    '過去のログファイルを削除します。以前の問題を調べるときに役立つことがあります。',
  'Resets the settings the application keeps only for this Mac.': 'このMacだけに保存されたアプリの設定が初期化されます。',
  'Removes the sign-ins and site settings that the application saved. It creates new cookies the next time you use it.':
    'アプリが保存したサインイン状態とサイトの設定を削除します。次に使うと、Cookieが新しく作られます。',
  'May sign you out': 'サインアウトの可能性',
  'You may have to sign in again to the application and to websites opened in it. Have your password and two-step verification ready. Your account and passwords saved in Keychain are not deleted.':
    'アプリと、アプリ内で開いたWebサイトに再度サインインが必要になることがあります。パスワードと2段階認証の手段を先に用意してください。アカウントとキーチェーンに保存されたパスワードは削除されません。',
  'May hold your own content': '自分で作成した内容の可能性',
  'Content saved only here is gone. Back up what you need first.':
    'ここにしかない内容は失われます。必要なものは先にバックアップしてください。',
  'Resets settings': '設定の初期化',
  'The application starts with its default settings again.': 'アプリは初期設定で起動します。',
  'Stops background work': 'バックグラウンド動作の停止',
  'What the application does at login and in the background no longer runs.':
    'ログイン時やバックグラウンドでのアプリの処理が実行されなくなります。',
  'What happens afterwards': '削除後に起こること',
  'I understand what happens afterwards ({items}).': '削除後に起こること（{items}）を確認しました。',
  'it holds sign-in data. Review the application it belongs to instead':
    'サインイン情報が含まれています。代わりに、このファイルを使うアプリを確認してください',
  'A LaunchAgent, which runs automatically in the background. Removing it stops what the application does at login and in the background.':
    'バックグラウンドで自動実行される項目（LaunchAgent）です。削除すると、ログイン時の起動とバックグラウンドでの動作が止まります。',
  'Removes scripts the application may run, including any you added.':
    'アプリが実行できるスクリプトを削除します。自分で追加したものも含まれます。',
  "Matches only the application's name. Check that it is not data of another application.":
    'アプリ名のみの一致です。別のアプリのデータでないか確認してください。',
  "Matches only the application's name. Check that it is not data of another application. May contain content you created.":
    'アプリ名のみの一致です。別のアプリのデータでないか確認してください。作成した内容が含まれていることがあります。',
  "Some items match only the application's name. Check that they are not data of another application.":
    '一部の項目はアプリ名だけが一致しています。別のアプリのデータでないか確認してください。',
  'Removes this folder and everything in it. DustFril does not know whether another copy exists.':
    'このフォルダと中身をすべて削除します。別のコピーがあるかどうかはわかりません。',
  'Only items named after the exact bundle identifier or the exact application name are listed. Shared group containers, login items, and Keychain entries are not looked at.':
    'Bundle IDまたはアプリ名と完全に一致する項目だけを表示します。共有グループコンテナ、ログイン項目、キーチェーンは確認しません。',
  'DustFril does not know what this folder is for. Nothing outside it is listed.':
    'このフォルダの用途はわかりません。フォルダの外の項目は表示しません。',
  'macOS and other applications share this folder. Choose the application instead.':
    'macOSやほかのアプリと共有しているフォルダです。代わりにアプリを選んでください。',
  'DustFril does not remove this folder: {reason}.': 'DustFrilはこのフォルダを削除しません: {reason}。',
  'it is a shared parent directory': '複数のアプリが共有する親フォルダです',
  'it is a system location': 'システムの場所です',
  'it is at the top level of the filesystem': 'ファイルシステムの最上位です',
  'it is a home directory or a volume': 'ホームフォルダまたはボリュームです',
  'it contains your home directory': 'ホームフォルダを含んでいます',
  'it may contain credentials or keys': '認証情報や鍵が含まれていることがあります',
  'it holds credentials, backups, synchronised data, or installed tools':
    '認証情報、バックアップ、同期データ、またはインストール済みのツールがある場所です',
  'Named exactly like the application, {name}': 'アプリ名{name}と完全に一致します',
  'Its name {name} starts with {identifier}.': '名前{name}が{identifier}.で始まります',
  'Finder, because the folder belongs to another user': 'Finder（別のユーザーが所有するフォルダです）',

  // History
  '{count} activity': 'アクティビティ{count}件',
  '{count} activities': 'アクティビティ{count}件',
  'Clear History': '履歴を消去',
  'Clearing…': '消去中…',
  'Clear Activity History?': 'アクティビティ履歴を消去しますか？',
  "This removes DustFril's local scan, cleanup, and activity history. It does not delete project files or cleanup artifacts.":
    'DustFrilのローカルのスキャン、クリーンアップ、アクティビティの履歴を消去します。プロジェクトのファイルや生成物は削除しません。',
  'No activity yet': 'アクティビティはまだありません',
  'Scans and cleanup operations will appear here.': 'スキャンやクリーンアップを行うと、ここに表示されます。',
  'Activity history': 'アクティビティ履歴',
  Scan: 'スキャン',
  'Inspect {kind} activity for {target}': '{target}の{kind}アクティビティを表示',
  '{kind} details': '{kind}の詳細',
  'History details': '履歴の詳細',
  'Close history details': '履歴の詳細を閉じる',
  Time: '日時',
  Action: '操作',
  Target: '対象',
  Result: '結果',
  'Target / workspace': '対象 / ワークスペース',
  'Total size': '合計サイズ',
  Items: '項目',
  'Deleted size': '削除したサイズ',
  'Observed free space change': '空き容量の変化',
  'Affected targets': '処理した項目',
  '{count} succeeded': '{count}件成功',
  '{count} failed': '{count}件失敗',
  '{count} failure': '失敗{count}件',
  '{count} failures': '失敗{count}件',
  '{size} moved to Trash': '{size}をゴミ箱に移動',
  '{size} deleted': '{size}を削除',
  'Deleted permanently': '完全に削除しました',
  'Failed: {reason}': '失敗: {reason}',
  Success: '成功',
  'Partial failure': '一部失敗',
  Ecosystems: 'エコシステム',
  'Scan access': 'スキャンのアクセス情報',
  Directories: 'フォルダ',
  'Files inspected': '検査したファイル',
  'Metadata files': 'メタデータファイル',
  'Artifact candidates': '生成物の候補',
  'Symlinks skipped': 'スキップしたシンボリックリンク',
  Failures: '失敗',
  'Representative failures': '主な失敗',

  // Artifact history
  'Scan access summary': 'スキャンのアクセス概要',
  'What the latest scan of this workspace read. Only counts and a few failed paths are kept.':
    'このワークスペースの最新のスキャンが読み取った内容です。件数と、失敗したパスの一部だけを保存します。',
  'Scan summary unavailable.': 'スキャンの概要がありません。',
  'This scan record does not contain bounded access metrics.': 'このスキャンの記録にはアクセス情報がありません。',
  'Representative failure samples': '主な失敗の例',
  'Total failures remain authoritative; displayed paths are bounded representative samples.':
    '失敗の合計数が正確な値です。表示しているパスは一部の例です。',
  'Generated artifact snapshots': '生成物のスナップショット',
  '{count} of {limit} retained': '最大{limit}件中{count}件を保存',
  'DustFril retains at most {limit} snapshots per workspace. Opening this view is read-only and does not create a snapshot.':
    'ワークスペースごとに最大{limit}件のスナップショットを保存します。この画面を開くだけではスナップショットは作成されません。',
  'First retained baseline for this workspace identity. There is no earlier snapshot for a size comparison. If this directory was moved, Core treats it as a new identity and does not match the previous location.':
    'このワークスペースの最初の基準です。サイズを比較できる以前のスナップショットはありません。フォルダを移動した場合は新しいワークスペースとして扱い、以前の場所とは関連付けません。',
  'The earlier snapshot for this retained entry is no longer available because the history retention limit was reached. No comparison is inferred.':
    '保存数の上限に達したため、以前のスナップショットは残っていません。比較結果は推定しません。',
  'No generated-artifact changes were reported for this snapshot.': 'このスナップショットでは生成物の変更はありません。',
  'Artifact snapshot changes': '生成物のスナップショットの変更',
  State: '状態',
  Previous: '以前',
  Current: '現在',
  Delta: '差分',
  'Loading artifact history': '生成物の履歴を読み込み中',
  'Reading retained scan summaries and generated-artifact snapshots.':
    '保存されたスキャンの概要と生成物のスナップショットを読み込んでいます。',
  'Artifact history unavailable': '生成物の履歴を表示できません',
  'DustFril could not read the retained artifact snapshot state.': '保存された生成物のスナップショットを読み取れませんでした。',
  'Choose a workspace to view its scan summary and artifact snapshots.':
    'ワークスペースを選ぶと、スキャンの概要と生成物のスナップショットを表示します。',
  'Scan time': 'スキャン日時',
  Operation: '操作番号',
  'Directories visited': '確認したフォルダ',
  'No retained scan activity is available for this workspace. The artifact snapshots below remain available from Core.':
    'このワークスペースのスキャンの記録はありません。以下の生成物のスナップショットは引き続き表示できます。',
  'No scan has been run for this workspace identity yet. If this directory was moved, Core treats it as a new identity rather than matching history from its previous location.':
    'このワークスペースはまだスキャンしていません。フォルダを移動した場合は新しいワークスペースとして扱い、以前の場所の履歴とは関連付けません。',
  'No artifact snapshot is available for the latest scan. A snapshot persistence warning may explain why.':
    '最新のスキャンの生成物のスナップショットがありません。スナップショットの保存に関する警告で理由を確認できる場合があります。',
  'No generated-artifact baseline exists for this workspace identity yet.':
    'このワークスペースの生成物の基準はまだありません。',
  Completed: '完了',
  'Completed with warnings': '警告付きで完了',
  New: '新規',
  'Size increased': 'サイズ増加',
  'Size decreased': 'サイズ減少',
  'Comparison unavailable': '比較できません',

  // Panels that other pages show with the shared components
  'Scanning reads folder sizes. Nothing is changed or sent anywhere.':
    'スキャンではフォルダのサイズだけを読み取ります。変更や送信は行いません。',
  'No caches were found': 'キャッシュは見つかりませんでした',
  'The list below shows what was checked.': '以下の一覧で確認した項目を表示します。',

  // Leftovers of applications
  Leftovers: '残ったファイル',
  Leftover: '残ったファイル',
  'Leftovers of removed applications': '削除したアプリが残したファイル',
  'Look for leftovers': '残ったファイルを探す',
  'Looking for leftovers…': '残ったファイルを探しています…',
  'No leftovers were found': '残ったファイルはありません',
  'Every item in the checked folders belongs to something that is installed.':
    '確認したフォルダの項目は、すべてインストール済みのアプリのものです。',
  'Leftovers can only be looked for on macOS.': '残ったファイルはmacOSでのみ探せます。',
  'Not checked': '確認できなかった項目',
  'macOS did not let DustFril read these folders, so they may hold more.':
    'macOSがこれらのフォルダの読み取りを許可しなかったため、ほかにも残っている可能性があります。',
  'Safe to remove': '削除してよい',
  'Nothing uses these, and nothing of value is lost.': '何にも使われておらず、削除しても失うものはありません。',
  'Check first': '確認してから削除',
  'These belong to something that is gone, but may hold something you want to keep.':
    '削除したアプリのものですが、残しておきたい内容が含まれている可能性があります。',
  'There is not enough evidence. Leave these alone unless you know what they are.':
    '判断する根拠が足りません。何かわからない場合は、そのままにしてください。',
  'Something uses these now.': '現在使われています。',
  'Empty folder': '空のフォルダ',
  'Broken link': 'リンク切れ',
  'Background item without its program': 'プログラムのないバックグラウンド項目',
  'A part of it could not be read, so what it holds is not known.': '一部を読み取れなかったため、何が入っているかわかりません。',
  'Not every installed application could be looked for, so its owner may still be there.':
    'インストール済みのアプリをすべて探せなかったため、これを使うアプリがまだある可能性があります。',
  'It changed within the last 30 days, so something may still use it.':
    '30日以内に変更されているため、まだ使われている可能性があります。',
  'Another application of the same maker is installed and may use it.':
    '同じ開発元の別のアプリがインストールされており、使っている可能性があります。',
  'It holds no files, and no installed application has its name.':
    'ファイルが1つもなく、この名前のアプリもインストールされていません。',
  'What it starts is gone, so it can no longer do anything.': '起動するプログラムがすでにないため、何も実行できません。',
  'Only its name is known, and that does not tell what it belongs to.':
    'わかるのは名前だけで、どのアプリのものかは判断できません。',
  'Its application is gone, but it holds sign-in data.': 'アプリはすでにありませんが、サインイン情報が含まれています。',
  'Its application is gone, and it holds only files that a program creates by itself.':
    'アプリはすでになく、プログラムが自動で作成するファイルだけが入っています。',
  'No application has its identifier, but a command-line tool may still use it.':
    'この識別子のアプリはありませんが、コマンドラインツールが使っている可能性があります。',
  'No application has its identifier, but it holds a program that may still be used.':
    'この識別子のアプリはありませんが、まだ使われる可能性のあるプログラムが入っています。',
  'Its application is gone, but it may hold something you want to keep.':
    'アプリはすでにありませんが、残しておきたい内容が含まれている可能性があります。',
  'Whether something uses it now could not be checked.': '現在使われているか確認できませんでした。',
  'Removes an empty folder. Nothing is lost.': '空のフォルダを削除します。失うものはありません。',
  'Removes a background item that no longer works. Nothing else changes.':
    '動作しなくなったバックグラウンド項目を削除します。ほかは何も変わりません。',
  'Removes temporary files. A program that needs them creates them again.':
    '一時ファイルを削除します。必要なプログラムがあれば作り直します。',
  'Show it in Finder and move it to the Trash there. macOS asks for an administrator. If its maker offers an uninstaller, use that instead.':
    'DustFrilはこの項目を削除しません。Finderで表示し、ゴミ箱に入れてください。macOSが管理者のパスワードを求めます。開発元がアンインストーラを提供している場合は、そちらを使ってください。',
  'Show its folder in Finder and move it to the Trash there.':
    'DustFrilはリンクを削除しません。Finderでフォルダを表示し、ゴミ箱に入れてください。',
  'No installed application has this identifier': 'この識別子のアプリはインストールされていません',
  'Another application of the same maker is installed': '同じ開発元の別のアプリがインストールされています',
  'Its owner is not known': 'どのアプリのものか不明です',
  'Applications outside the Applications folders could not be looked for, so DustFril does not know whether an owner is still installed.':
    'アプリケーションフォルダ以外のアプリを探せなかったため、ファイルを使うアプリがまだあるかどうかわかりません。',
  'The records of the macOS installer could not be read, so install dates are missing.':
    'macOSのインストール記録を読み取れなかったため、インストール日を表示できません。',
  'it is no longer empty': '空ではなくなりました',
  'what it starts is there again': '起動するプログラムが再び存在します',
  'an application that may use it is installed now': '使う可能性のあるアプリがインストールされました',
  'It is in use now: {detail}.': '現在使用中です: {detail}。',
  'A background item uses it: {path}.': 'バックグラウンド項目が使っています: {path}。',
  'Signed by {maker}': '{maker}の署名があります',
  'Contains the program {path}': 'プログラムが入っています: {path}',
  'Points to {path}, which is gone': '参照先がありません: {path}',
  'Installed by {package} on {date}, {present} of {files} files left':
    '{date}に{package}でインストール、{files}個のうち{present}個のファイルが残っています',
  'Installed by {package}, {present} of {files} files left':
    '{package}でインストール、{files}個のうち{present}個のファイルが残っています',

  // Offline explanations of items, see `dictionary/entries.json` in Core
  'What it is': 'これは何か',
  'Used for': '用途',
  'After removing it': '削除するとどうなるか',
  'How to remove it': '削除方法',
  'About {name}': '{name}について',
  'Only the name matches': '名前だけが一致',
  'Source, checked on {date}': '出典（{date}に確認）',
  'DustFril has no explanation for this item.': 'この項目の説明はまだありません。',
  'Browser profile': 'ブラウザのプロファイル',
  'The browser keeps its profile here': 'ブラウザがプロファイルを保存する場所です',
  'Holds your sign-ins, cookies, history, bookmarks, and extensions together.':
    'サインイン情報、Cookie、履歴、ブックマーク、拡張機能がまとめて入っています。',
  'Lets Korean security programs work together with different web browsers.':
    '韓国のセキュリティプログラムがさまざまなウェブブラウザで動くようにつなぎます。',
  'Websites of Korean banks and public offices.': '韓国の銀行や公的機関のウェブサイトで使います。',
  'Security programs that need it no longer work in the browser. A website that needs it asks you to install it again.':
    'これを必要とするセキュリティプログラムがブラウザで動かなくなります。必要とするウェブサイトでは、再インストールを求められます。',
  'Run UnInstallCrossEX in Applications > CrossEX > touchenex, if it is still there.':
    'アプリケーション > CrossEX > touchenexにUnInstallCrossEXが残っていれば、実行してください。',
  'Protects what you type, such as passwords, from programs that record the keyboard.':
    'パスワードなどのキー入力を盗み取られないように保護します。',
  'Signing in and transfers on websites of Korean banks.': '韓国の銀行のウェブサイトでサインインや振込をするときに使います。',
  'A website that needs it asks you to install it again.': '必要とするウェブサイトでは、再インストールを求められます。',
  'Run TKUninstall in Applications > TouchEn nxKey, if it is still there.':
    'アプリケーション > TouchEn nxKeyにTKUninstallが残っていれば、実行してください。',
  'Installs and manages the security programs that a bank asks for.':
    '銀行が求めるセキュリティプログラムをまとめてインストールし、管理します。',
  'Run Uninstaller in Applications > Veraport, if it is still there.':
    'アプリケーション > VeraportにUninstallerが残っていれば、実行してください。',
  'Signs in and signs documents with a Korean joint certificate.': '韓国の共同認証書でサインインや電子署名をします。',
  'Run DelfinoUninstaller in Applications > Delfino, if it is still there.':
    'アプリケーション > DelfinoにDelfinoUninstallerが残っていれば、実行してください。',
  'Copies certificates between this computer and a phone.': 'コンピュータとスマートフォンの間で認証書をコピーします。',
  'Websites of Korean banks, when you move a certificate.': '韓国の銀行のウェブサイトで認証書を移すときに使います。',
  'Run UnInstallKSCertRelay in Applications > KSCertRelay, if it is still there.':
    'アプリケーション > KSCertRelayにUnInstallKSCertRelayが残っていれば、実行してください。',
  'Collects information about this computer for a bank to prevent fraud.':
    '詐欺を防ぐため、このコンピュータの情報を集めて銀行に提供します。',
  'Websites of Korean banks.': '韓国の銀行のウェブサイトで使います。',
  'Look for an uninstaller from its maker in Applications.': 'アプリケーションフォルダに開発元のアンインストーラがあるか探してください。',
  'Protects certificates that you print from a website against forgery.':
    'ウェブサイトから印刷する証明書の偽造や改ざんを防ぎます。',
  'Printing certificates from websites of Korean banks and public offices.':
    '韓国の銀行や公的機関のウェブサイトから証明書を印刷するときに使います。',
  'A firewall that protects this computer during online banking.':
    'ネットバンキングの間、このコンピュータを保護するファイアウォールです。',
  'Run Uninstaller in Applications > AhnLab > ASTx, if it is still there.':
    'アプリケーション > AhnLab > ASTxにUninstallerが残っていれば、実行してください。',
  'Protects what you type during online banking.': 'ネットバンキングの間、キー入力を保護します。',
  'Submits and checks the certificate that you sign in with.': 'サインインに使う認証書を提出し、検証します。',
  'Confirms who you are when you sign in with a Korean joint certificate. Attackers used a security hole in earlier versions.':
    '韓国の共同認証書でサインインするときに本人確認をします。以前のバージョンの脆弱性が攻撃に使われたことがあります。',
  'Websites of Korean public offices and banks.': '韓国の公的機関や銀行のウェブサイトで使います。',
  'Transfers files between this computer and a website. Attackers used a security hole in earlier versions.':
    'このコンピュータとウェブサイトの間でファイルを転送します。以前のバージョンの脆弱性が攻撃に使われたことがあります。',
  'Korean websites for financial and administrative tasks.': '韓国の金融や行政手続きのウェブサイトで使います。',
  'You are signed out of websites and lose the settings they saved. Your accounts are not deleted. Removing the whole folder also removes your history, bookmarks, and extensions.':
    'すべてのウェブサイトからサインアウトし、保存された設定が失われます。アカウント自体は削除されません。フォルダごと削除すると、履歴、ブックマーク、拡張機能も失われます。',
  'To sign out of one website only, open Chrome > Settings > Privacy and security > Third-party cookies > See all site data and permissions, and delete that website.':
    '1つのウェブサイトだけからサインアウトするには、Chrome > 設定 > プライバシーとセキュリティ > サードパーティ Cookie > すべてのサイトデータと権限を表示 で、そのサイトを削除してください。',
  'To sign out of one website only, open Edge > Settings > Privacy, search, and services > Cookies > See all cookies and site data, and delete that website.':
    '1つのウェブサイトだけからサインアウトするには、Edge > 設定 > プライバシー、検索、サービス > Cookie > すべての Cookie とサイトデータを表示する で、そのサイトを削除してください。',
  'To sign out of one website only, open Firefox > Settings > Privacy & Security, manage the cookies and site data, and remove that website.':
    '1つのウェブサイトだけからサインアウトするには、Firefox > 設定 > プライバシーとセキュリティ の Cookie とサイトデータの管理で、そのサイトを削除してください。',
  'Everything that Google Chrome saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Google Chromeが保存したすべての情報です。ウェブサイトがサインイン状態や設定を記憶するCookieも含まれます。',
  'Every website that you open in Google Chrome.': 'Google Chromeで開くすべてのウェブサイトで使われます。',
  'Everything that Microsoft Edge saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Microsoft Edgeが保存したすべての情報です。ウェブサイトがサインイン状態や設定を記憶するCookieも含まれます。',
  'Every website that you open in Microsoft Edge.': 'Microsoft Edgeで開くすべてのウェブサイトで使われます。',
  'Everything that Firefox saved for you. It includes cookies, in which websites remember your sign-ins and settings.':
    'Firefoxが保存したすべての情報です。ウェブサイトがサインイン状態や設定を記憶するCookieも含まれます。',
  'Every website that you open in Firefox.': 'Firefoxで開くすべてのウェブサイトで使われます。',

  // Web search for an unknown item
  'Look it up on the web…': 'ウェブで調べる…',
  'Search words': '検索する言葉',
  'Search in the browser': 'ブラウザで検索',
  'The browser could not be opened.': 'ブラウザを開けませんでした。',

  // Sentences Core composes, see `messageTemplates`
  '{reason} Lifecycle hook: {hook}.': '{reason} ライフサイクルフック: {hook}。',
  'Dependency uses a non-registry source ({source}); review and pin the source before installation.':
    'レジストリ以外の取得元（{source}）を使う依存関係です。インストールする前に取得元を確認し、固定してください。',
  'Cargo dependency uses a non-crates.io source ({source}); review the source and pin the revision.':
    'crates.io以外の取得元（{source}）を使うCargoの依存関係です。取得元を確認し、リビジョンを固定してください。',
  'Bun lock entry uses a non-registry source ({source}); review the resolved package.':
    'Bunのロックファイルの依存関係がレジストリ以外の取得元（{source}）を使っています。解決されたパッケージを確認してください。',
  'Permission mapping contains an unsupported level or scope; effective write scope is unresolved ({detail})':
    '権限の設定に未対応のレベルまたは範囲があるため、書き込み範囲を確認できません（{detail}）',
  'The workflow grants write access to multiple token scopes ({scopes}), broadening what a compromised step can modify.':
    'ワークフローが複数のトークン範囲（{scopes}）に書き込みを許可しています。ステップが侵害された場合に変更できる対象が広がります。',
  'The workflow grants write access to the narrow token scope {scope}; review whether that write capability is required.':
    'ワークフローがトークン範囲{scope}に書き込みを許可しています。書き込み権限が必要か確認してください。',
  'Permission declaration {value} is unsupported; effective token scope is unresolved.':
    '権限の宣言{value}には未対応のため、トークンの範囲を確認できません。',
  'Secret reference {reference} is used in step {step} outside the supported direct stdout/network sink forms; its flow is unresolved.':
    'シークレットの参照{reference}がステップ{step}で使われていますが、標準出力やネットワークへ直接渡す形ではないため、流れを確認できません。',
  'Secret reference {reference} is available as environment variable {name} in step {step}, but no supported direct sink was proven; indirect script flow is unresolved.':
    'シークレットの参照{reference}は、ステップ{step}で環境変数{name}として使えます。直接の出力先は確認されませんでしたが、スクリプト経由の間接的な流れは確認できません。',
  'GitHub secret reference {reference} is passed directly to a supported {sink} sink.':
    'GitHubシークレットの参照{reference}が{sink}に直接渡されています。',
  'Expected {lockfile} is missing; resolved and transitive dependency counts are unknown.':
    '{lockfile}がないため、解決済みパッケージと間接依存の数は不明です。',
  '{ecosystem} dependency baseline comparison skipped: {reason}':
    '{ecosystem}の依存関係は基準と比較していません: {reason}',
  'codesign returned an unclassified verification failure (exit code {code})':
    'codesignが分類できない検証エラーを返しました（終了コード{code}）',
  'no PATH candidate found for {tool}': 'PATHで{tool}が見つかりませんでした',
  'resolved target for {tool} is not a regular file: {path}': '{tool}の実際の対象が通常のファイルではありません: {path}',
  'resolved target for {tool} is not executable: {path}': '{tool}の実際の対象は実行できません: {path}',
  'Its metadata names it {identifier}': 'メタデータの識別子が{identifier}です',
  'Named exactly {identifier}': '名前が{identifier}と完全に一致します',
  'Saved for exactly {path}': '{path}だけを対象に保存されました',
  'Dependency baselines were not read: {error}': '依存関係の基準を読み取れませんでした: {error}',
  'Artifact snapshots were not read: {error}': '生成物のスナップショットを読み取れませんでした: {error}',
  '{path} is excluded from scans': '{path}はスキャンから除外されています',
  'already included in {path}': 'すでに{path}に含まれています',
  '{reason} ({kind})': '{reason} ({kind})',

  // Executable integrity: accepting a change
  'A changed path or hash is integrity evidence for review, not proof of malware or compromise. Unsigned, invalid, and unsupported signature states are reported as evidence only. A change is reported again on every scan until you accept it.':
    'パスやハッシュの変化は確認のための手がかりであり、マルウェアや侵害の証拠ではありません。署名なし、無効な署名、未対応も参考情報としてのみ表示します。変更は承認するまでスキャンのたびに表示されます。',
  'Compare developer tools with the local baseline. DustFril looks in PATH and the usual install folders. Reads metadata and bytes only; never launches a tool.':
    '開発ツールを保存済みの基準と比較します。PATHと一般的なインストール先を探します。メタデータと内容だけを読み取り、ツールは実行しません。',
  'The change was not accepted: {error}': '変更を承認できませんでした: {error}',
  'Accept it only if you know why it changed, for example after an update. This path and hash become the new baseline.':
    'アップデートなど、変わった理由が分かる場合だけ承認してください。現在のパスとハッシュが新しい基準になります。',
  'Accept this change': 'この変更を承認',
  'Accept the change of {tool}': '{tool}の変更を承認',
  'Review again: {tool} changed since it was checked': '{tool}はスキャン後にまた変わりました。もう一度スキャンしてください。',

  // Damaged activity history
  'The activity history {path} cannot be read: {error}': 'アクティビティ履歴 {path} を読み取れません: {error}',
  'Until this is solved, no new activity is recorded. DustFril can keep the damaged file under another name and start a new history.':
    '解決するまで新しいアクティビティは記録されません。壊れたファイルを別名で残し、新しい履歴を始めることができます。',
  'The earlier activity will no longer be shown here. Continue?': '以前のアクティビティはここに表示されなくなります。続けますか？',
  'Keep the file and start over': 'ファイルを残して新しく始める',
  'Start a new history…': '新しい履歴を始める…',
  'A new history was started. The damaged file was kept as {path}.': '新しい履歴を始めました。壊れたファイルは {path} に残しています。',

  // More applications, see `dictionary/entries.json` in Core
  'Quit the app first. If you still use it, reset it from its own settings instead.':
    '先にアプリを終了してください。まだ使う場合は、アプリの設定からリセットしてください。',
  'Move the app to the Trash first, if it is still installed.': 'アプリがまだインストールされていれば、先にゴミ箱に入れてください。',
  'Runs Linux containers on this computer. This is where it keeps them.':
    'このコンピュータでLinuxコンテナを実行します。コンテナの保存場所です。',
  'Developing and running servers and databases in containers.': 'コンテナでサーバーやデータベースを開発・実行するときに使います。',
  'Containers, images, and volumes are lost, including databases stored in them. They cannot be restored.':
    'コンテナ、イメージ、ボリュームが失われ、その中のデータベースも失われます。元に戻せません。',
  'Save important data from your containers first. Then use Uninstall in the Troubleshoot menu of Docker Desktop.':
    '先にコンテナの重要なデータを保存してください。その後、Docker DesktopのTroubleshootメニューでUninstallを使ってください。',
  'Settings and saved state of the Visual Studio Code editor.': 'エディタVisual Studio Codeの設定と保存された状態です。',
  'Writing code in Visual Studio Code.': 'Visual Studio Codeでコードを書くときに使います。',
  'The editor starts as if it was new. Settings and unsaved files that it kept are lost. Your projects are not affected.':
    'エディタは新規インストールの状態で起動します。設定と、エディタが保持していた未保存のファイルは失われます。プロジェクトには影響しません。',
  'Settings, plugins, caches, and logs of JetBrains editors such as IntelliJ IDEA and PyCharm. Each version has its own folder.':
    'IntelliJ IDEAやPyCharmなど、JetBrainsエディタの設定、プラグイン、キャッシュ、ログです。バージョンごとにフォルダがあります。',
  'Writing code in a JetBrains editor.': 'JetBrainsエディタでコードを書くときに使います。',
  'The editors lose their settings and plugins and build their caches again. Your projects are not affected.':
    'エディタの設定とプラグインが失われ、キャッシュが作り直されます。プロジェクトには影響しません。',
  'Remove only folders of versions that you no longer use.': '使わなくなったバージョンのフォルダだけを削除してください。',
  'You are signed out of the app and its settings on this computer are lost. What is stored in your account stays.':
    'アプリからサインアウトされ、このコンピュータの設定が失われます。アカウントに保存された内容は残ります。',
  'Data that the Slack app keeps on this computer.': 'Slackアプリがこのコンピュータに保存するデータです。',
  'Team chat in the Slack app.': 'Slackアプリでのチームチャットに使います。',
  'Data that the Notion app keeps on this computer.': 'Notionアプリがこのコンピュータに保存するデータです。',
  'Notes and documents in the Notion app.': 'Notionアプリのメモと書類に使います。',
  'Settings, cache, and downloaded music of the Spotify app.': 'Spotifyアプリの設定、キャッシュ、ダウンロードした音楽です。',
  'Listening to music in the Spotify app.': 'Spotifyアプリで音楽を聴くときに使います。',
  'You sign in again and download music and podcasts for offline listening again.':
    'もう一度サインインし、オフライン用の音楽とポッドキャストを再ダウンロードします。',
  'Data that the Microsoft Teams app keeps on this computer.': 'Microsoft Teamsアプリがこのコンピュータに保存するデータです。',
  'Meetings and chat in Microsoft Teams.': 'Microsoft Teamsの会議とチャットに使います。',
  'Data that Word, Excel, PowerPoint, and Outlook share. It can include the mail that Outlook keeps on this computer.':
    'Word、Excel、PowerPoint、Outlookが共有するデータです。Outlookがこのコンピュータに保存するメールを含むことがあります。',
  'Working in Microsoft Office apps.': 'Microsoft Officeアプリを使うときに必要です。',
  'Office apps lose their settings. Outlook data that is only on this computer is lost.':
    'Officeアプリの設定が失われます。このコンピュータにしかないOutlookのデータも失われます。',
  'Remove the Office apps first, and back up Outlook data that you need.':
    '先にOfficeアプリを削除し、必要なOutlookのデータをバックアップしてください。',
  'Looks for updates of Microsoft apps and installs them.': 'Microsoftアプリのアップデートを探してインストールします。',
  'Keeping apps such as Word and Excel up to date.': 'WordやExcelなどのアプリを最新に保つために使います。',
  'Microsoft apps no longer update by themselves, which also means no security fixes.':
    'Microsoftアプリが自動で更新されなくなり、セキュリティ修正も届きません。',
  'Keep it while you use Microsoft apps.': 'Microsoftアプリを使っている間は残してください。',
  'Looks for updates of Google apps and installs them. It is also called Keystone.':
    'Googleアプリのアップデートを探してインストールします。Keystoneとも呼ばれます。',
  'Keeping apps such as Google Chrome up to date.': 'Google Chromeなどのアプリを最新に保つために使います。',
  'Google apps may no longer update by themselves, which also means no security fixes.':
    'Googleアプリが自動で更新されなくなることがあり、その場合はセキュリティ修正も届きません。',
  'Keep it while you use Google apps such as Chrome.': 'ChromeなどのGoogleアプリを使っている間は残してください。',
  'Data of the Ollama app, which runs AI models on this computer.': 'このコンピュータでAIモデルを実行するOllamaアプリのデータです。',
  'Running AI models without a network connection.': 'ネットワークなしでAIモデルを実行するときに使います。',
  'The app loses its settings. Models are in the .ollama folder of your home folder and stay there.':
    'アプリの設定が失われます。モデルはホームフォルダの.ollamaフォルダにあり、残ります。',
  'Settings and logs of Unity Hub, which manages Unity versions and projects.':
    'UnityのバージョンとプロジェクトをまとめるUnity Hubの設定とログです。',
  'Making games with Unity.': 'Unityでゲームを作るときに使います。',
  'Unity Hub loses its settings on this computer. Your project folders are not in it.':
    'このコンピュータのUnity Hubの設定が失われます。プロジェクトのフォルダはここにはありません。',
  'The game folder of Minecraft: Java Edition. It holds your worlds, settings, and resource packs.':
    'Minecraft: Java Editionのゲームフォルダです。ワールド、設定、リソースパックが入っています。',
  'Playing Minecraft: Java Edition.': 'Minecraft: Java Editionを遊ぶときに使います。',
  'Your single-player worlds are lost and cannot be downloaded again.': 'シングルプレイのワールドが失われ、再ダウンロードできません。',
  'Copy the saves folder inside it to another place first.': '先に中のsavesフォルダを別の場所にコピーしてください。',

  // More developer caches
  'Go build cache': 'Goビルドキャッシュ',
  'Go module cache': 'Goモジュールキャッシュ',
  'Downloaded pods': 'ダウンロード済みのPod',
  'Swift package cache': 'Swiftパッケージキャッシュ',
  'Downloaded Dart packages': 'ダウンロード済みのDartパッケージ',
  'NuGet packages': 'NuGetパッケージ',
  'NuGet download cache': 'NuGetダウンロードキャッシュ',
  'Composer cache': 'Composerキャッシュ',
  'Downloaded Deno modules': 'ダウンロード済みのDenoモジュール',
  'npm packages for Deno': 'Deno用のnpmパッケージ',
  'Nuxt generated files': 'Nuxtの生成ファイル',
  'SvelteKit generated files': 'SvelteKitの生成ファイル',
  'Astro build cache': 'Astroビルドキャッシュ',
  'Swift packages': 'Swiftパッケージ',
  'Dart and Flutter': 'DartとFlutter',
  'The next Go builds and tests start from scratch and take longer.': '次回のGoのビルドとテストは最初からやり直すため、時間がかかります。',
  'Go downloads modules again. Offline builds fail until then.': 'Goがモジュールを再ダウンロードします。それまでオフラインビルドは失敗します。',
  'CocoaPods downloads pods again at the next install. Installed projects keep their files.':
    'CocoaPodsが次回のインストール時にPodを再ダウンロードします。インストール済みのプロジェクトのファイルは残ります。',
  'Swift and Xcode download packages again. Offline builds can fail until then.':
    'SwiftとXcodeがパッケージを再ダウンロードします。それまでオフラインビルドは失敗することがあります。',
  'Dart and Flutter projects do not build until you run pub get again, which downloads the packages.':
    'pub getを再実行してパッケージをダウンロードするまで、DartとFlutterのプロジェクトはビルドできません。',
  '.NET projects do not build until you restore them again, which downloads the packages.':
    '復元を再実行してパッケージをダウンロードするまで、.NETプロジェクトはビルドできません。',
  'NuGet downloads package lists again.': 'NuGetがパッケージの一覧を再ダウンロードします。',
  'Composer downloads packages again. Installed projects keep their files.':
    'Composerがパッケージを再ダウンロードします。インストール済みのプロジェクトのファイルは残ります。',
  'Deno downloads modules again. Offline runs fail until then.':
    'Denoがモジュールを再ダウンロードします。それまでオフラインでの実行は失敗します。',
  'Nuxt creates the folder again at the next start or build.': 'Nuxtが次回の起動またはビルド時にフォルダを作り直します。',
  'SvelteKit creates the folder again at the next start or build.': 'SvelteKitが次回の起動またはビルド時にフォルダを作り直します。',

  // Putting items back from the Trash
  'Put back {path}': '{path}を元に戻す',
  'Putting back…': '元に戻しています…',
  'Only the first {count} items are listed. The others can be put back from the Trash in Finder.':
    '最初の{count}個だけを表示しています。残りはFinderのゴミ箱から戻せます。',
  'The Trash holds another item under this name now': 'ゴミ箱にあるのは同じ名前の別の項目です',
  'It is no longer in the Trash. The Trash was probably emptied': 'ゴミ箱にもうありません。ゴミ箱を空にした可能性があります',
  'Its old place is not known': '元の場所がわかりません',
  'Its old folder {path} does not exist anymore': '元のフォルダ{path}はもうありません',
  'Something else is at its old place now. Nothing was replaced': '元の場所に別の項目があります。何も置き換えていません',
  'The item in the Trash changed. Nothing was put back': 'ゴミ箱の項目が変わりました。何も戻していません',
  'Finder can put it back from the Trash. DustFril could not: {reason}':
    'Finderのゴミ箱から戻せます。DustFrilでは戻せませんでした: {reason}',
  'This cleanup is no longer in the history': 'このクリーンアップの記録はもうありません',
  'DustFril does not know where this item was': 'この項目が元々どこにあったかわかりません',

  // Putting items back from the Trash, actions
  'Put back': '元に戻す',
  'Back at its old place': '元の場所に戻しました',

  // Overview of what can be removed
  'What can be removed': '削除できるもの',
  'Check everything': 'すべて確認',
  'Check everything again': 'すべてもう一度確認',
  'Compares package versions with the public list OSV.dev. Only names and versions are sent, after you agree.':
    'パッケージのバージョンを公開リストOSV.devと比較します。同意した後に名前とバージョンだけを送信します。',
  'Pause': '一時停止',
  'Continue checking': '続きから確認',
  '{current} of {total}': '{total}件中{current}件目',
  'Holds all images and volumes. Never delete it yourself.':
    'すべてのイメージとボリュームが入っています。自分で削除しないでください。',
  'Executable integrity summary': '実行ファイルの整合性の概要',
  Advisory: 'アドバイザリ',
  'Pick the app to delete. Its settings, caches, and data are listed with it.':
    '削除するアプリを選んでください。設定、キャッシュ、データも一緒に表示します。',
  'Drop an item here, or choose one.': '項目をここにドロップするか、選択してください。',
  'Nothing is changed or sent anywhere.': '確認するだけです。何も変更せず、どこにも送信しません。',
  'The check is paused, so there may be more than what is shown.': '確認を一時停止したため、表示されているものより多い可能性があります。',
  'Not every check is complete, so there may be more than what is shown.':
    '完了していない確認があります。表示されているもの以外にもある可能性があります。',
  'Checks': '確認項目',
  'Not checked yet': 'まだ確認していません',
  'Checking…': '確認中…',
  'Nothing found': '見つかりませんでした',
  'Item': '項目',
  'Found in': '見つかった場所',
  'Still checking': '確認中',
  'Not fully checked': 'すべては確認できていません',
  'Everything, by where it was found:': '見つかった場所ごとの合計:',
  'Found in:': '見つかった場所:',
  'Nothing found so far': '今のところ見つかっていません',
  '{name}: {size} in {count}': '{name}: {count}項目、{size}',
  'These can go, but something may still need them. Read what happens afterwards first.':
    '削除できますが、まだ必要な場合があります。削除後にどうなるかを先に読んでください。',

  // Overview of what can be removed, states
  'Not complete': '一部のみ確認',

  // conda, Android, and containers
  'No installed application of its maker was found. DustFril does not look inside, and it can hold documents.':
    'この開発元のアプリは見つかりませんでした。DustFrilは中を確認しません。書類が入っている場合があります。',
  'Show it in Finder and look inside first. Then move it to the Trash there.':
    'Finderで表示して、まず中身を確認してください。その後、Finderでゴミ箱に入れてください。',

  // Stopping, progress, and errors
  'Other projects may rely on some of these items.': '他のプロジェクトがこれらの項目の一部を使っている可能性があります。',
  "DustFril's saved state is deleted immediately. It does not go to the Trash.":
    'DustFril が保存した状態はすぐに削除されます。ゴミ箱には入りません。',
  'Partial result': '一部のみ',
  'Earlier result': '前回の結果',
  'Changed since': 'その後に変更あり',
  'The scan was stopped. Only what was measured until then is shown, and sizes are minimums.':
    'スキャンを中止しました。それまでに測定したものだけを表示し、サイズは最小値です。',
  'The scan was stopped. Only the caches measured until then are shown.':
    'スキャンを中止しました。それまでに測定したキャッシュだけを表示しています。',
  'Stopped': '中止しました',
  'Stopped before it finished. No new result was produced.': '完了する前に中止しました。新しい結果はありません。',
  'The latest check was stopped. The result below is from the check before it.':
    '最新の確認は中止しました。以下はその前の確認の結果です。',
  'The check was stopped': '確認を中止しました',
  'It did not finish, so there is no result. This does not mean that nothing was found.':
    '完了していないため結果はありません。問題がないという意味ではありません。',
  'Checked {checked} of {total} items…': '{total} 項目中 {checked} 項目を確認しました…',

  // Pages that were still in English
  'Primary navigation': 'メインメニュー',
  'Color theme': '配色',
  'Storage summary, largest artifacts, and recent activity': '容量の概要、大きな生成物、最近の履歴',
  'Offline supply-chain, GitHub Actions, and executable integrity inspection':
    'オフラインのサプライチェーン、GitHub Actions、実行ファイルの整合性の検査',
  'Workspace activity log and generated-artifact snapshot history': 'ワークスペースの履歴と生成物のスナップショット履歴',
  'Cleanup outcome': 'クリーンアップの結果',
  'Free space fell by {size} during the cleanup. Other activity on the disk also affects this.':
    'クリーンアップ中に空き容量が {size} 減りました。ディスク上のほかの処理もこの値に影響します。',
  'Free space rose by {size} during the cleanup. Other activity on the disk also affects this.':
    'クリーンアップ中に空き容量が {size} 増えました。ディスク上のほかの処理もこの値に影響します。',
  'Remove {path} from saved workspaces': '保存したワークスペースから {path} を削除',
  'Remove {path} from {list}': '{list}から {path} を削除',
  'Low space warning for {path}': '{path} の空き容量の警告',
  'Choose Workspace': 'ワークスペースを選択',
  'Choose a Folder to Keep': '保護するフォルダを選択',
  'Choose a Folder to Exclude': '除外するフォルダを選択',
  'Choose a Project': 'プロジェクトを選択',
  'Measured {measured} of {total} caches…': 'キャッシュ {total} 件中 {measured} 件を測定しました…',
  'Looking for caches…': 'キャッシュを探しています…',
  'Tools without a measured cache': 'キャッシュを測定していないツール',
  'Found': '検出',
  'Not found': '見つかりません',
  'Copy command': 'コマンドをコピー',
  'Type in a terminal':
    'ターミナルに入力',
  'Nothing runs until you press Enter there.':
    'ターミナルでEnterを押すまで実行されません。',
  'The terminal is open. The command is copied, so paste it there.':
    'ターミナルを開きました。コマンドはコピー済みなので貼り付けてください。',
  'The terminal is open. Copy the command and paste it there.':
    'ターミナルを開きました。コマンドをコピーして貼り付けてください。',
  'Unknown size': 'サイズ不明',
  'Context': 'コンテキスト',
  '{name} (not on this computer)': '{name} (このコンピュータではありません)',
  'What a running Docker on this computer says it uses. DustFril never starts Docker and removes nothing from it.':
    'このコンピュータで実行中の Docker が報告する使用量です。DustFril は Docker を起動せず、Docker から何も削除しません。',
  'Docker is asked two read-only questions. Containers are not started.':
    'Docker に読み取り専用の問い合わせを 2 つ行います。コンテナは起動しません。',
  'Images': 'イメージ',
  'Containers': 'コンテナ',
  'Build cache': 'ビルドキャッシュ',
  'On this Mac': 'この Mac 上',
  'Docker keeps its data in a virtual disk. Space you free inside Docker is not always given back to macOS. Never delete the disk itself: it holds all images and volumes.':
    'Docker はデータを仮想ディスクに保存します。Docker 内で空けた容量が必ず macOS に戻るとは限りません。仮想ディスク自体は決して削除しないでください。すべてのイメージとボリュームが入っています。',
  'Inside Docker': 'Docker の内部',
  'Rounded by Docker. “Reclaimable” is Docker’s word for data that no container uses now. For volumes that can be a database you need.':
    'Docker が丸めた値です。「再利用可能」は、現在どのコンテナも使っていないデータを指す Docker の用語です。ボリュームの場合は必要なデータベースかもしれません。',
  '{count} in total, {active} in use, {size} reclaimable': '合計 {count}、使用中 {active}、再利用可能 {size}',
  'Largest items in Docker': 'Docker 内の大きな項目',
  'Largest items': '大きな項目',
  'In use': '使用中',
  '{size} shared with other images': '{size} はほかのイメージと共有',
  '{count} smaller items are not listed.': 'より小さい {count} 項目は表示していません。',
  'Commands to run yourself': '自分で実行するコマンド',
  'Downloads of Hugging Face, Ollama, and Playwright. They are large and slow to get back, so remove them with their own tool.':
    'Hugging Face、Ollama、Playwright がダウンロードしたファイルです。大きく再取得に時間がかかるため、それぞれのツールで削除してください。',
  'Only the folders of these tools are read. No tool is started.': 'これらのツールのフォルダだけを読み取ります。ツールは起動しません。',
  '{size} shared with other models': '{size} はほかのモデルと共有',
  'Repositories, Git worktrees, large archives, and installers. DustFril cannot know whether you still need them, so it only lists them.':
    'リポジトリ、Git ワークツリー、大きなアーカイブ、インストーラです。まだ必要かどうか DustFril には判断できないため、一覧だけを表示します。',
  'Scan your workspaces, or choose another folder such as Downloads.':
    'ワークスペースをスキャンするか、ダウンロードなど別のフォルダを選んでください。',
  'Repositories and worktrees': 'リポジトリとワークツリー',
  'Sizes include everything in the folder. To free space without losing work, clean the generated folders on the Workspace page first.':
    'サイズにはフォルダ内のすべてが含まれます。作業を失わずに容量を空けるには、まずワークスペースのページで生成されたフォルダをクリーンアップしてください。',
  'Folder is gone': 'フォルダがありません',
  'Worktree': 'ワークツリー',
  'Repository': 'リポジトリ',
  'Last Git activity {date}': '最後の Git の操作 {date}',
  'belongs to {path}': '{path} に所属',
  'Large archives and installers': '大きなアーカイブとインストーラ',
  'Files over 20 MB. An archive can be the only copy of its contents. Reveal it in Finder to check it.':
    '20 MB を超えるファイルです。アーカイブの中身が唯一のコピーかもしれません。Finder で表示して確認してください。',
  'Inspect {project} {artifact}': '{project} {artifact} の詳細を見る',
  'Storage unavailable:': '容量を取得できません:',
  'No storage summary was returned for this analysis.': 'この分析では容量の概要を取得できませんでした。',
  'Used storage': '使用済みの容量',
  'Partial analysis: some filesystem entries could not be measured.': '部分的な分析: 測定できなかったファイルやフォルダがあります。',
  'Possibly unused': '未使用の可能性',
  'Dependencies this project declares but may not use, as reported by an analyzer you installed. DustFril never changes your manifest or lockfile.':
    'このプロジェクトが宣言しているものの、使っていない可能性がある依存関係です。自分でインストールした分析ツールの報告であり、DustFril はマニフェストもロックファイルも変更しません。',
  'Running {name}…': '{name} を実行中…',
  'Choose a workspace first.': '先にワークスペースを選んでください。',
  'No analyzer supports this folder. Choose a project that has a package.json or a Cargo.toml.':
    'このフォルダに対応する分析ツールはありません。package.json または Cargo.toml があるプロジェクトを選んでください。',
  'Unused can mean three things': '「未使用」には 3 つの意味があります',
  'Generated folders of old projects': '古いプロジェクトの生成されたフォルダ',
  'Shared downloads that no known lockfile records': '既知のロックファイルに記録がない共有ダウンロード',
  'Declared dependencies your code may not use': 'コードが使っていない可能性がある宣言済みの依存関係',
  'They are listed here as advice for a code review, not as a way to free space.':
    '容量を空けるためではなく、コードレビューの参考としてここに表示します。',
  'Installed': 'インストール済み',
  'Not installed': '未インストール',
  'Exact command': '実行するコマンド',
  'macOS stops this command from using the network and from changing files.':
    'macOS がこのコマンドによるネットワークの使用とファイルの変更を防ぎます。',
  'It ends after {seconds} seconds at the latest.': '遅くとも {seconds} 秒後に終了します。',
  'I trust this project.': 'このプロジェクトを信頼します。',
  'Its configuration files can run code.': '設定ファイルがコードを実行する場合があります。',
  'Run {name}': '{name} を実行',
  'DustFril does not install it. If you have it elsewhere, run this yourself:':
    'DustFril はインストールしません。別の場所にある場合は、次のコマンドを自分で実行してください:',
  'Check before you remove': '削除する前に確認してください',
  'Nothing was reported': '報告された項目はありません',
  'Analyzers miss dynamic imports, plugins named in configuration, programs called from scripts, macros, features, and other platforms. Remove a dependency with your package manager, then build and test.':
    '分析ツールは、動的 import、設定に名前で書かれたプラグイン、スクリプトから呼び出すプログラム、マクロ、feature、ほかのプラットフォームでの使用を見落とすことがあります。パッケージマネージャで依存関係を削除してから、ビルドとテストを行ってください。',

  // Sentences Core composes about caches, tools, and cleanup
  'Rust toolchains': 'Rust ツールチェーン',
  'Not supported on this operating system': 'この OS には対応していません',
  'Documented default location': '公式ドキュメントの既定の場所',
  'Cargo downloads crates again when a build needs them. Offline builds fail until then.':
    'ビルドで必要になると Cargo がクレートを再ダウンロードします。それまでオフラインのビルドは失敗します。',
  'Unpacked crate sources': '展開済みのクレートのソース',
  'Cargo unpacks sources again from the downloaded crates.': 'Cargo がダウンロード済みのクレートからソースを再展開します。',
  'Registry index': 'レジストリのインデックス',
  'Cargo fetches index entries again. Resolving dependencies offline can fail until then.':
    'Cargo がインデックスを再取得します。それまでオフラインでの依存関係の解決に失敗することがあります。',
  'Git dependency repositories': 'Git 依存関係のリポジトリ',
  'Cargo clones Git dependencies again. Offline builds that use them fail until then.':
    'Cargo が Git の依存関係を再クローンします。それまで、それらを使うオフラインのビルドは失敗します。',
  'Git dependency checkouts': 'Git 依存関係のチェックアウト',
  'Cargo checks out Git dependencies again from its local repositories.':
    'Cargo がローカルのリポジトリから Git の依存関係を再チェックアウトします。',
  '{impact} Cargo 1.88 and later also removes files it has not used for a while.':
    '{impact} Cargo 1.88 以降は、しばらく使っていないファイルを自動的に削除することもあります。',
  'Cargo build output was skipped: {reason}': 'Cargo のビルド出力をスキップしました: {reason}',
  'Build output: {profile}': 'ビルド出力: {profile}',
  'The next build with this profile starts from scratch and takes longer.':
    'このプロファイルの次のビルドは最初からになり、時間がかかります。',
  'Projects that use this toolchain stop building until it is installed again.':
    'このツールチェーンを使うプロジェクトは、再インストールするまでビルドできません。',
  'Package cache': 'パッケージキャッシュ',
  'npm downloads packages again. Offline installs fail until then. Installed projects keep working.':
    'npm がパッケージを再ダウンロードします。それまでオフラインのインストールは失敗します。インストール済みのプロジェクトはそのまま動作します。',
  'npx packages': 'npx のパッケージ',
  'npx downloads a tool again the next time you run it.': '次に実行するとき、npx がツールを再ダウンロードします。',
  'Package store': 'パッケージストア',
  'Installed projects share files with the store, so its size is not what removing it would free.':
    'インストール済みのプロジェクトがこのストアとファイルを共有しているため、表示サイズの分だけ容量が空くわけではありません。',
  'Metadata and dlx cache': 'メタデータと dlx のキャッシュ',
  'pnpm downloads package metadata and dlx tools again.': 'pnpm がパッケージのメタデータと dlx のツールを再ダウンロードします。',
  'Classic package cache ({version})': 'Classic のパッケージキャッシュ ({version})',
  'Yarn downloads packages again. Offline installs fail until then.':
    'Yarn がパッケージを再ダウンロードします。それまでオフラインのインストールは失敗します。',
  'Global package cache': 'グローバルのパッケージキャッシュ',
  'Yarn downloads packages again. Projects that load packages from this cache do not start until you run an install.':
    'Yarn がパッケージを再ダウンロードします。このキャッシュからパッケージを読み込むプロジェクトは、インストールを実行するまで起動しません。',
  'Bun downloads packages again. Installed projects keep their files.':
    'Bun がパッケージを再ダウンロードします。インストール済みのプロジェクトのファイルは残ります。',
  'Dependency and build caches': '依存関係とビルドのキャッシュ',
  'Gradle downloads dependencies and rebuilds its caches. Offline builds fail until then.':
    'Gradle が依存関係をダウンロードし、キャッシュを作り直します。それまでオフラインのビルドは失敗します。',
  'Wrapper distributions': 'ラッパーのディストリビューション',
  'Projects download their Gradle version again before the next build.':
    '次のビルドの前に、プロジェクトが使用する Gradle のバージョンを再ダウンロードします。',
  '{path} moves the repository, and DustFril does not read that setting':
    '{path} でリポジトリの場所が変更されていますが、DustFril はその設定を読み取りません',
  '{path} moves the packages, and DustFril does not read that setting':
    '{path} でパッケージの場所が変更されていますが、DustFril はその設定を読み取りません',
  'Local repository': 'ローカルリポジトリ',
  'It can hold artifacts you installed locally, which cannot be downloaded again.':
    '自分でインストールした成果物が含まれている場合があり、それらは再ダウンロードできません。',
  'pip downloads packages and builds wheels again. Installed environments keep working.':
    'pip がパッケージをダウンロードし、wheel を再ビルドします。インストール済みの環境はそのまま動作します。',
  'uv asks not to change its cache directly. Its own commands remove entries safely.':
    'uv はキャッシュを直接変更しないよう案内しています。uv 自身のコマンドなら安全に削除できます。',
  'Xcode is available only on macOS': 'Xcode は macOS でのみ利用できます',
  'CocoaPods is available only on macOS': 'CocoaPods は macOS でのみ利用できます',
  'Archives hold builds and symbols of released versions. They cannot be recreated exactly.':
    'アーカイブにはリリース済みバージョンのビルドとシンボルが含まれます。まったく同じものは作り直せません。',
  'Device support files': 'デバイスサポートファイル',
  'Xcode copies these files again when you connect the device': 'デバイスを接続すると Xcode がこれらのファイルを再コピーします',
  'Debugging on a device needs the files for its system version.': 'デバイスでのデバッグには、そのシステムバージョンのファイルが必要です。',
  'Simulators hold the apps and data you installed in them.': 'シミュレータには、自分でインストールしたアプリとデータが入っています。',
  'Shared build cache: {name}': '共有ビルドキャッシュ: {name}',
  'The next builds compile system modules again and take longer.': '次のビルドではシステムモジュールを再コンパイルするため、時間がかかります。',
  'Build and index data: {name}': 'ビルドとインデックスのデータ: {name}',
  'Xcode created it for {path}': 'Xcode が {path} のために作成しました',
  'Xcode builds and indexes the project again.': 'Xcode がプロジェクトを再ビルドし、インデックスを作り直します。',
  'Homebrew downloads files again when you reinstall a package.':
    'パッケージを再インストールするとき、Homebrew がファイルを再ダウンロードします。',
  'conda uses the location {value}, which DustFril cannot resolve':
    'conda は {value} を使用していますが、DustFril はその場所を特定できません',
  'Beside an installed conda': 'インストール済みの conda と同じ場所',
  'conda packages': 'conda のパッケージ',
  'conda downloads packages again when you create an environment. Environments can link to these files.':
    '環境を作成するとき、conda がパッケージを再ダウンロードします。既存の環境がこれらのファイルにリンクしている場合があります。',
  'Virtual devices': '仮想デバイス',
  'Virtual devices hold the apps and data you installed in them.': '仮想デバイスには、自分でインストールしたアプリとデータが入っています。',
  'System images of virtual devices': '仮想デバイスのシステムイメージ',
  'A virtual device does not start without its system image.': 'システムイメージがないと仮想デバイスは起動しません。',
  'Android Studio indexes projects again. The folder also holds Local History, which can bring back changes that are not in Git.':
    'Android Studio がプロジェクトのインデックスを作り直します。このフォルダには、Git にない変更を復元できる Local History も含まれています。',
  'Next.js build cache': 'Next.js のビルドキャッシュ',
  'The next build takes longer. The last build output is kept.': '次のビルドに時間がかかります。最後のビルド出力は残ります。',
  'Turborepo cache': 'Turborepo のキャッシュ',
  'Turborepo runs every task again once.': 'Turborepo がすべてのタスクを一度やり直します。',
  'Vite dependency cache': 'Vite の依存関係キャッシュ',
  'Vite prepares dependencies again at the next start.': '次の起動時に Vite が依存関係を準備し直します。',
  'Build tool caches': 'ビルドツールのキャッシュ',
  'Tools such as Babel, ESLint, and webpack process files again once.':
    'Babel、ESLint、webpack などのツールがファイルを一度処理し直します。',
  'Parcel cache': 'Parcel のキャッシュ',
  'The next build takes longer.': '次のビルドに時間がかかります。',
  'Angular build cache': 'Angular のビルドキャッシュ',
  'package.json declares {package}': 'package.json に {package} が記載されています',
  'Shared cache location for Node.js tools': 'Node.js ツールの共有キャッシュの場所',
  'Yarn project cache': 'Yarn のプロジェクトキャッシュ',
  'Yarn project directory': 'Yarn のプロジェクトフォルダ',
  'Projects can commit this folder so that installs work without a network.':
    'ネットワークなしでインストールできるよう、このフォルダをコミットするプロジェクトもあります。',
  'Gradle project cache': 'Gradle のプロジェクトキャッシュ',
  'Gradle settings are next to it': '隣に Gradle の設定があります',
  'Gradle checks every task again once.': 'Gradle がすべてのタスクを一度確認し直します。',
  '{path} sets a location DustFril cannot resolve': '{path} で指定された場所を DustFril は特定できません',
  '{ecosystem} project metadata is next to it': '隣に {ecosystem} プロジェクトの情報があります',
  'the project no longer identifies it as generated output': 'プロジェクトの生成物と確認できなくなりました',
  'Packages must be installed again before the project runs. That can need a network connection.':
    'プロジェクトを実行する前にパッケージの再インストールが必要です。ネットワーク接続が必要になる場合があります。',
  'Environments and caches must be recreated. Packages installed by hand are not restored.':
    '環境とキャッシュを作り直す必要があります。手動でインストールしたパッケージは復元されません。',
  'The next build starts from scratch and takes longer.': '次のビルドは最初からになり、時間がかかります。',
  'The docker command was not found.': 'docker コマンドが見つかりません。',
  'Docker has no such context.': 'Docker にそのコンテキストはありません。',
  'The context {name} is not a socket on this computer, so its storage is not counted here.':
    'コンテキスト {name} はこのコンピュータのソケットではないため、使用量は集計していません。',
  'Docker answered in a form that DustFril does not understand.': 'Docker の応答形式を DustFril が解釈できませんでした。',
  'Docker is not running in this context. DustFril does not start it.':
    'このコンテキストでは Docker が実行されていません。DustFril は起動しません。',
  'Docker reported an error: {reason}': 'Docker がエラーを報告しました: {reason}',
  'Untagged {id}': 'タグなし {id}',
  'Last used {since}': '最終使用 {since}',
  'Removes build cache that no build uses. The next builds take longer.':
    'どのビルドも使っていないビルドキャッシュを削除します。次のビルドに時間がかかります。',
  'Removes untagged images that no container uses.': 'コンテナが使っていないタグなしのイメージを削除します。',
  'Lists containers with the size of their own changes. Removing a container loses them.':
    'コンテナと、それぞれの変更分のサイズを一覧表示します。コンテナを削除すると変更分は失われます。',
  'Lists volumes. They can hold databases, also when no container uses them.':
    'ボリュームを一覧表示します。使っているコンテナがなくても、データベースが入っている場合があります。',
  '{tool}: nothing at {path}': '{tool}: {path} には何もありません',
  '{tool}: browsers are kept inside each project': '{tool}: ブラウザは各プロジェクト内に保存されています',
  '{tool}: {name} is not an absolute path': '{tool}: {name} は絶対パスではありません',
  '{name} is not an absolute path': '{name} は絶対パスではありません',
  'Removed models and datasets are downloaded again when a program needs them. Without a network connection, or after the owner removes them, they are gone.':
    '削除したモデルとデータセットは、プログラムが必要とするときに再ダウンロードされます。ネットワークがない場合や、所有者が削除した後は取り戻せません。',
  'Shows what would be removed. Run it without --dry-run to remove it.':
    '削除される項目を表示します。実際に削除するには --dry-run なしで実行してください。',
  'Tests that need a removed browser fail until it is downloaded again.':
    '削除したブラウザが必要なテストは、再ダウンロードするまで失敗します。',
  'Used by {count} Playwright installation': '{count} 個の Playwright が使用',
  'Used by {count} Playwright installations': '{count} 個の Playwright が使用',
  'No known Playwright installation uses it': '使用している Playwright は見つかりません',
  'Use is not known': '使用状況は不明',
  'Removes the browsers of every Playwright installation. Installing browsers with Playwright also removes the ones no installation uses.':
    'すべての Playwright のブラウザを削除します。Playwright でブラウザをインストールすると、どこからも使われていないものも削除されます。',
  'Removed models are downloaded again when you run them. Models you created yourself are gone.':
    '削除したモデルは実行時に再ダウンロードされます。自分で作成したモデルは失われます。',
  'Removes the model. Files that other models use are kept.': 'モデルを削除します。ほかのモデルが使うファイルは残ります。',
  '{size} MB belongs to no model, such as unfinished downloads. Ollama removes such files itself when it starts.':
    '{size} MB は、ダウンロード途中のファイルなど、どのモデルにも属していません。こうしたファイルは Ollama が起動時に自動で削除します。',
  'Some models could not be read, so shared files are not known.': '一部のモデルを読み取れなかったため、共有ファイルは不明です。',
  'model': 'モデル',
  '{path} was not read: {reason}': '{path} は読み取れませんでした: {reason}',
  'Some folders in {path} could not be read.': '{path} の一部のフォルダを読み取れませんでした。',
  'The folder is gone, but Git still lists the worktree. It may be on a disk that is not connected.':
    'フォルダはありませんが、Git の一覧にはワークツリーが残っています。接続されていないディスクにあるかもしれません。',
  'Git keeps this worktree locked.': 'Git がこのワークツリーをロックしています。',
  'Git keeps this worktree locked: {note}': 'Git がこのワークツリーをロックしています: {note}',
  'Removes the folder and keeps the branch. Git refuses when files are changed or untracked.':
    'フォルダを削除し、ブランチは残します。変更済みまたは未追跡のファイルがあると Git が拒否します。',
  'Shows which entries Git would forget. Run it without --dry-run to forget them.':
    'Git が一覧から消す項目を表示します。実際に消すには --dry-run なしで実行してください。',
  'Files that Git ignores, such as local settings, have no copy in the repository.':
    'ローカル設定など Git が無視するファイルは、リポジトリにコピーがありません。',
  'The project is not in a Git repository. DustFril does not know whether another copy exists.':
    'プロジェクトは Git リポジトリにありません。ほかにコピーがあるかどうか DustFril にはわかりません。',
  'The Git status could not be read.': 'Git の状態を読み取れませんでした。',
  'The Git status could not be read completely.': 'Git の状態を完全には読み取れませんでした。',
  '{count} commit is on no branch and would be hard to find again.':
    '{count} 件のコミットがどのブランチにもなく、見つけ直すのが困難です。',
  '{count} commits are on no branch and would be hard to find again.':
    '{count} 件のコミットがどのブランチにもなく、見つけ直すのが困難です。',
  '{count} changed file is not committed.': '変更された {count} 個のファイルがコミットされていません。',
  '{count} changed files are not committed.': '変更された {count} 個のファイルがコミットされていません。',
  '{count} file or folder is not in Git at all.': '{count} 個のファイルまたはフォルダが Git にまったく含まれていません。',
  '{count} files or folders are not in Git at all.': '{count} 個のファイルまたはフォルダが Git にまったく含まれていません。',
  'The folder is part of the Git repository {path}.': 'このフォルダは Git リポジトリ {path} の一部です。',
  'The repository has no remote, so its history may exist only here.': 'リポジトリにリモートがないため、履歴はここにしかないかもしれません。',
  'At least {count} commits are on no known remote branch.': '{count} 件以上のコミットが、既知のリモートブランチにありません。',
  '{count} commit is on no known remote branch.': '{count} 件のコミットが、既知のリモートブランチにありません。',
  '{count} commits are on no known remote branch.': '{count} 件のコミットが、既知のリモートブランチにありません。',
  'The repository holds {count} stash.': 'リポジトリに {count} 件のスタッシュがあります。',
  'The repository holds {count} stashes.': 'リポジトリに {count} 件のスタッシュがあります。',
  '{count} linked worktree depends on this repository and would stop working.':
    '{count} 個のリンクされたワークツリーがこのリポジトリに依存しており、使えなくなります。',
  '{count} linked worktrees depend on this repository and would stop working.':
    '{count} 個のリンクされたワークツリーがこのリポジトリに依存しており、使えなくなります。',
  'It contains {count} Git {noun}, such as {path}. Their uncommitted work goes with the folder.':
    '{path} など、Git {noun}が {count} 個含まれています。コミットしていない作業もフォルダとともに失われます。',
  'it is not a file or directory': 'ファイルでもフォルダでもありません',
  'its content is stored in the cloud': '内容がクラウドに保存されています',
  'it is a mounted volume': 'マウントされたボリュームです',
  'a parent directory changed': '親フォルダが変わりました',
  'its type changed': '種類が変わりました',
  'it was replaced after the review': '確認後に別の項目に置き換わりました',
  'it was modified after the review': '確認後に変更されました',
  'the location is not an absolute path': '場所が絶対パスではありません',
  'it is Git repository data': 'Git リポジトリのデータです',
  'it belongs to a backup or a media library': 'バックアップまたはメディアライブラリの一部です',
  'it belongs to another user': '別のユーザのものです',
  'DustFril is running from it': 'DustFril がここから実行されています',
  "it is DustFril's own data": 'DustFril 自身のデータです',
  'you marked {path} as Keep': '{path} を保護に指定しています',
  'you excluded {path}': '{path} を除外しています',
  'a different item was found and moved to {path}': '別の項目が見つかり、{path} に移されました',
  'the Trash operation finished but the item is still present': 'ゴミ箱への移動は終わりましたが、項目が残っています',
  'the path is not valid Unicode': 'パスに読み取れない文字が含まれています',
  'permanent removal cannot be verified on this platform; use the Trash':
    'この OS では完全な削除を検証できません。ゴミ箱を使ってください',
  'permanent removal cannot be verified on this platform': 'この OS では完全な削除を検証できません',
  'a mounted volume was found inside it': '内部にマウントされたボリュームがあります',
  'this review is no longer available': 'この確認結果はもう使えません',
  'unknown reviewed item': '確認した項目が見つかりません',
  '{path} is shown for review only': '{path} は確認用に表示しているだけです',
  'nothing is selected': '何も選択されていません',
  'the selection includes items that must be acknowledged': '確認のチェックが必要な項目が含まれています',
  'this cleanup plan expired or was already used': 'このクリーンアップの計画は期限切れか、すでに使用済みです',
  'the operation was cancelled': '操作を中止しました',
  'a selected parent directory was not removed': '選択した親フォルダを削除できませんでした',
  'only part of it was removed: {reason}': '一部だけ削除しました: {reason}',
  'this kind of item can only be moved to the Trash': 'この種類の項目はゴミ箱に移すことしかできません',
  'the saved state changed after the review': '確認後に保存済みの状態が変わりました',
  'it contains a mounted volume or content stored in the cloud': 'マウントされたボリュームまたはクラウドに保存された内容が含まれています',
  'its content changed after the review': '確認後に内容が変わりました',
  'The cleanup finished but was not added to History: {reason}': 'クリーンアップは終わりましたが、履歴に追加できませんでした: {reason}',
  'the application changed after the review': '確認後にアプリが変わりました',
  'its name no longer matches the application': '名前がアプリと一致しなくなりました',
  'the file no longer names it as its companion': 'ファイルがこの項目を関連ファイルとして示さなくなりました',
  'Dependency baseline': '依存関係のベースライン',
  'The next dependency comparison starts from a new baseline.': '次の依存関係の比較は新しいベースラインから始まります。',
  'Artifact snapshots': '生成物のスナップショット',
  'The artifact history of this project starts again.': 'このプロジェクトの生成物の履歴が最初から始まります。',
  '{impact} This is deleted at once and does not go to the Trash.': '{impact} ゴミ箱を経由せず、すぐに削除されます。',
  'a build holds {path}': 'ビルドが {path} を使用しています',
  '{command} (pid {pid}) is running from it': '{command} (pid {pid}) がここから実行されています',
  '{command} (pid {pid}) is working inside it': '{command} (pid {pid}) がこの中で動作しています',
  '{command} (pid {pid}) is running in the project': '{command} (pid {pid}) がプロジェクト内で実行されています',
  '{command} (pid {pid}) is running and may use this cache':
    '{command} (pid {pid}) が実行中で、このキャッシュを使う可能性があります',
  'running processes could not be listed': '実行中のプロセスを一覧できませんでした',
  'running processes could not be listed: {reason}': '実行中のプロセスを一覧できませんでした: {reason}',
  'active-use detection is not supported on this platform': 'この OS では使用中かどうかを確認できません',
  'the project was not confirmed as trusted': '信頼するプロジェクトとして確認されていません',
  'this command expired or was already used': 'このコマンドは期限切れか、すでに使用済みです',
  'the analyzer changed after it was shown': '表示後に分析ツールが変わりました',
  '{name} reported problems, so the result may be incomplete.': '{name} が問題を報告したため、結果が不完全な可能性があります。',
  '{program} could not start: {reason}': '{program} を起動できませんでした: {reason}',
  '{program} was stopped': '{program} を中止しました',
  '{program} printed more than expected': '{program} の出力が想定より多すぎます',
  '{program} did not finish in time': '{program} が時間内に終わりませんでした',
  '{program} could not be observed: {reason}': '{program} の状態を確認できませんでした: {reason}',
  'Global packages': 'グローバルパッケージ',
  'Installed packages': 'インストール済みパッケージ',
  'No lockfile was found.': 'ロックファイルが見つかりません。',
  'The lockfile format is not known.': 'ロックファイルの形式が不明です。',
  'The lockfile could not be used.': 'ロックファイルを使用できませんでした。',
  'Workspace analysis was partial: {count} artifact measurement failure(s) were not measured.':
    'ワークスペースを部分的に分析しました。{count} 件の生成物を測定できませんでした。',
  'Workspace analysis was partial: {count} filesystem access failure(s) were not measured.':
    'ワークスペースを部分的に分析しました。アクセスできないファイルやフォルダが {count} 件ありました。',
  'Permission denied': 'アクセス権がありません',
  'Unsafe path': '安全でないパス',
  'Symbolic link': 'シンボリックリンク',
  'Operation cancelled': '操作を中止しました',
  'Review again: {reason}': 'もう一度確認してください: {reason}',
  'Invalid cleanup selection: {reason}': 'クリーンアップの選択が正しくありません: {reason}',
  'Workspace preferences error: {reason}': 'ワークスペース設定のエラー: {reason}',
  'Manifest error: {reason}': 'マニフェストのエラー: {reason}',
  'Executable integrity state error: {reason}': '実行ファイルの整合性の記録のエラー: {reason}',
  'Dependency baseline state error: {reason}': '依存関係のベースラインのエラー: {reason}',
  'Artifact snapshot state error: {reason}': '生成物のスナップショットのエラー: {reason}',
  'Workflow inspection error: {reason}': 'ワークフローの検査エラー: {reason}',
  'Analysis failed: {reason}': '分析に失敗しました: {reason}',
  'Vulnerability lookup failed: {reason}': '脆弱性の照会に失敗しました: {reason}',
  'Invalid path: {path}': 'パスが正しくありません: {path}',
  'OSV.dev did not answer in time': 'OSV.dev が時間内に応答しませんでした',
  'OSV.dev answered with status {status}': 'OSV.dev がステータス {status} で応答しました',
  'OSV.dev could not be reached: {reason}': 'OSV.dev に接続できませんでした: {reason}',
  'OSV.dev did not answer every query': 'OSV.dev が一部の照会に応答しませんでした',
  'the home directory could not be determined': 'ホームフォルダを特定できませんでした',
  '{path} is not readable: {reason}': '{path} を読み取れません: {reason}',
  '{path} was written by a different DustFril version': '{path} は別のバージョンの DustFril が保存したものです',
  'this result is no longer available. Scan again': 'この結果はもう使えません。もう一度スキャンしてください',
  'This result is no longer available. Analyze the workspace again.': 'この結果はもう使えません。ワークスペースをもう一度分析してください。',
  'The last scan was not saved: {reason}': '最後のスキャンの情報を保存できませんでした: {reason}',
  'Dependency inventory changed since it was reviewed. Compare again before accepting the baseline.':
    '確認後に依存関係の一覧が変わりました。ベースラインを承認する前にもう一度比較してください。',
  'Failed to record artifact snapshot: {reason}': '生成物のスナップショットを保存できませんでした: {reason}',
  'Failed to record {operation} activity history: {reason}': '履歴 ({operation}) を保存できませんでした: {reason}',
  'it is in use: {reason}': '使用中です: {reason}',

  // More sentences Core composes
  '{noun}, {count} revision. Some files are in a shared store and not counted here':
    '{noun}、リビジョン {count} 件。一部のファイルは共有ストアにあり、ここには含まれていません',
  '{noun}, {count} revisions. Some files are in a shared store and not counted here':
    '{noun}、リビジョン {count} 件。一部のファイルは共有ストアにあり、ここには含まれていません',
  '{noun}, {count} revision': '{noun}、リビジョン {count} 件',
  '{noun}, {count} revisions': '{noun}、リビジョン {count} 件',
  'dataset': 'データセット',
  'space': 'スペース',
  'I/O error: {reason}. Free a few megabytes, for example by emptying the Trash, and try again':
    '入出力エラー: {reason}。ゴミ箱を空にするなど数 MB の空きを作ってから、もう一度お試しください',
  'I/O error: {reason}': '入出力エラー: {reason}',
  'Spotlight knows no applications': 'Spotlight でアプリが見つかりません',
  'the installer records could not be read': 'インストーラの記録を読み取れませんでした',
  'Without a lockfile the installed versions are unknown.': 'ロックファイルがないと、インストールされているバージョンはわかりません。',
  'It printed no explanation.': '説明は出力されませんでした。',

  'Open Trash': 'ゴミ箱を開く',
  'What was removed is gone from the list, but the other sizes could not be checked again: {reason}':
    '削除した項目は一覧から外れましたが、残りのサイズを再確認できませんでした: {reason}',
  'Check again': 'もう一度確認',
  'Something shown here was removed after this scan. Scan again for current sizes.':
    'このスキャンのあとに、ここに表示されている項目の一部が削除されました。現在のサイズを見るには再スキャンしてください。',
  'Put back as {path}': '{path}として戻しました',
  'Something else is there now': '元の場所に別の項目があります',
  'The old folder is gone': '元のフォルダがありません',
  'Another item is at the old place. DustFril never replaces it. The item from the Trash can go beside it under another name.':
    '元の場所に別の項目があります。DustFrilは置き換えません。ゴミ箱の項目は、別の名前でその隣に置けます。',
  'The folder that held this item does not exist anymore. DustFril can create it again and put the item there.':
    'この項目が入っていたフォルダはもうありません。DustFrilがフォルダを作り直し、項目をその中に戻せます。',
  'Leave in the Trash': 'ゴミ箱に残す',
  'Keep both': '両方とも残す',
  'Create the folder': 'フォルダを作成',
  'DustFril does not know how far the cleanup came. The list is being checked again, and nothing is removed twice.':
    'クリーンアップがどこまで進んだかわかりません。一覧を再確認しています。同じ項目を二度削除することはありません。',
  'The current item takes long. DustFril is waiting for the system and has not finished.':
    '現在の項目に時間がかかっています。システムの応答を待っており、まだ終わっていません。',
  'Review the rest again': '残りをもう一度確認',
  'Cleanup partly finished': '一部だけクリーンアップしました',
  'Nothing was cleaned': '何もクリーンアップしていません',
  'Checking changed items again…': '変わった項目を再確認中…',
  'Largest first': '大きい順',
  'By name': '名前順',
  'Oldest first': '古い順',
  'Select all shown': '表示中をすべて選択',
  'Select all': 'すべて選択',
  'Filter by name or path': '名前またはパスで絞り込み',
  'Sort order': '並べ替え',
  'Nothing in this list matches the filter.': '条件に合う項目はありません。',
  'Select all in {group}': '{group}をすべて選択',
  'Choose this one on its own': '個別に選ぶ項目',
  'Selection': '選択',
  'Also selects items that the filter hides': 'フィルターで隠れている項目も選択します',
  'Select all {count} in the list': '一覧の{count}件をすべて選択',
  'About {size} can be freed': '約{size}を解放できます',
  '{count} without an estimate': '{count}件は見積もり不可',
  '{count} more selected items are hidden by the filter and stay untouched':
    '選択した{count}件はフィルターで隠れており、クリーンアップしません',
  'Its old folder {path} cannot be created here': '元のフォルダ{path}をここに作成できません',
  'No free name was found beside its old place. Nothing was replaced':
    '元の場所の隣に使える名前が見つかりませんでした。何も置き換えていません',
  'Open the Trash from your desktop.': 'デスクトップからゴミ箱を開いてください。',
  'The home folder is unknown.': 'ホームフォルダがわかりません。',
  'Nothing is left in this list': 'この一覧に残っている項目はありません',
  'Packages that were not sent: {count}': '送信しなかったパッケージ: {count} 件',
  'Version in the lockfile': 'ロックファイルに記録されたバージョン',
  'Check what is sent to OSV.dev': 'OSV.dev に送る内容の確認',
  'OSV.dev is a public vulnerability database on the internet. It receives the ecosystem, name, and version of the packages you agree to below, but no code and no paths. Nothing has been sent yet.':
    'OSV.dev はインターネット上の公開脆弱性データベースです。下で同意したパッケージのエコシステム、名前、バージョンだけを送り、コードやパスは送りません。まだ何も送信していません。',
  'No package that is known to be public was found, so there is nothing to look up.':
    '公開と確認できたパッケージがないため、照会する内容がありません。',
  'Never sent: {count}': '送信しない: {count} 件',
  'Not read: {count}': '読み取れなかった項目: {count} 件',
  'Agree and send ({count})': '同意して送信（{count} 件）',
  'From Git, a URL, or another registry': 'Git、URL、または別のレジストリから取得',
  'Your settings name another registry': '設定で別のレジストリが指定されています',
  'The registry in your settings could not be determined': '設定のレジストリを判別できません',
  'Same scope as your project, so possibly private': 'プロジェクトと同じスコープのため非公開の可能性があります',
  'This project': 'このプロジェクト',
  'Incident list as of': 'インシデント一覧の基準日',
  'Confirmed affected version': '影響を受けるバージョンと確認済み',
  'Not an affected version': '影響を受けるバージョンではありません',
  'Unknown, because the exact version is not recorded': '正確なバージョンの記録がないため不明',
  'Package Incident': '過去にインシデントがあったパッケージ',
  'Package with a past incident': '過去にインシデントがあったパッケージ',
  'This version was part of a documented supply-chain attack. Replace it and check what it could have accessed.':
    'このバージョンは記録されているサプライチェーン攻撃に使われました。別のバージョンに置き換え、アクセスされた可能性のある情報を確認してください。',
  'Other versions of this package were part of a documented attack. The exact version is not known here, so it is not known whether this project is affected.':
    'このパッケージの別のバージョンが記録されている攻撃に使われました。ここでは正確なバージョンが不明なため、このプロジェクトが影響を受けるかどうかは分かりません。',
  'Other versions of this package were part of a documented attack. The recorded version is not one of them.':
    'このパッケージの別のバージョンが記録されている攻撃に使われました。記録されているバージョンは該当しません。',
  'OSV.dev was not found. This computer is probably offline':
    'OSV.dev が見つかりません。インターネットに接続されていない可能性があります',
  'OSV.dev accepts no more requests for now. Try again in a few minutes':
    'OSV.dev は現在これ以上リクエストを受け付けていません。数分後にもう一度お試しください',
  'OSV.dev is not available at the moment (status {status})': 'OSV.dev は現在利用できません（ステータス {status}）',
  'The packages changed after the list was shown. Nothing was sent. Review the list again':
    '一覧の表示後にパッケージが変わりました。何も送信していません。一覧をもう一度確認してください',
  'DustFril does not open this address, because it is not on its list of sites.':
    'DustFril のサイト一覧にないアドレスのため開きません。',
  'DustFril does not run it on this system, because nothing would keep it from the network and your files. If you trust the project, run this yourself:':
    'このシステムではネットワークやファイルへのアクセスを防ぐ手段がないため、DustFril は実行しません。プロジェクトを信頼できる場合は自分で実行してください:',
  'this system offers no way to keep the analyzer from the network and your files. Run the command yourself if you trust the project':
    'このシステムには分析ツールのネットワークやファイルへのアクセスを防ぐ手段がありません。プロジェクトを信頼できる場合はコマンドを自分で実行してください',
  'Show in Finder': 'Finder で表示',
  'Show in File Explorer': 'エクスプローラーで表示',
  'Show in file manager': 'ファイルマネージャーで表示',
  'What is this?': 'これは何ですか？',
  'Is it safe to remove?': '削除しても安全ですか？',
  'How to clean this?': 'どう整理しますか？',
  'What happens after removing it?': '削除するとどうなりますか？',
  'How to fix the vulnerability?': '脆弱性をどう修正しますか？',
  'Official website': '公式サイト',
  'App Store': 'App Store',
  'Where is its official website?': '公式サイトはどこですか？',
  'How to remove it completely?': '完全に削除するには？',
  'The application names no website of its own.': 'このアプリは自分のサイトを示していません。',
  'Look up {name}': '{name} を調べる',
  'What to search for': '検索する内容',
  'DustFril cannot tell whether this name is public, so it filled in nothing. Type only what others may see.':
    'この名前が公開されているか判断できないため、検索語を入力していません。他の人に見られてもよい内容だけを入力してください。',
  'Search engine': '検索エンジン',
  'This looks like a path, an address, or a key. Remove it before you search.':
    'パス、メールアドレス、またはキーのようです。検索する前に削除してください。',
  'Your browser sends exactly these words to {engine}, and nothing else about the item. Results can be wrong, so check who wrote them.':
    'ブラウザーは {engine} にこの検索語だけをそのまま送り、項目に関するほかの情報は送りません。検索結果は誤っている場合があるため、誰が書いたものか確認してください。',
  'Package information': 'パッケージ情報',
  'Go to or run': '移動または実行',
  'Go to a page or run an action': 'ページへ移動するか操作を実行',
  'Nothing matches.': '一致する項目がありません。',
  'Cleanup mode at first': '最初の整理方法',
  'A page keeps this until you change it there. Every cleanup is still confirmed.':
    'ページで変更するまでこの方法を使います。整理のたびに確認する点は変わりません。',
  'Used when you look something up. The words are always shown first.': '調べるときに使います。検索語は必ず先に表示します。',
  'Pages': 'ページ',
  'Actions': '操作',
  'Open the Trash': 'ゴミ箱を開く',
  'Keep activity for': 'アクティビティの保存期間',
  'No time limit': '期限なし',
  'The latest 500 activities are kept at most. DustFril can no longer put an item back after its activity is forgotten. The item itself stays in the Trash.':
    '最新のアクティビティを最大 500 件保存します。記録が消えると DustFril から項目を元に戻せなくなりますが、項目はゴミ箱に残ります。',
  'Problem report': '問題報告用の情報',
  'Saves the version, the system, and counts to a file. It holds no names or paths, and nothing is sent.':
    'バージョン、システムの種類、件数をファイルに保存します。名前やパスは含まれず、どこにも送信されません。',
  'Run {name}…': '{name} を実行…',
  'Run {name}?': '{name} を実行しますか？',
  'Activity must be kept for at least one day': 'アクティビティは 1 日以上保存する必要があります',
  'This page could not be shown. Nothing was changed by it, and the other pages still work.':
    'このページを表示できませんでした。このエラーで変更されたものはなく、ほかのページは引き続き使えます。',
  'Try again': '再試行',
  // Nouns inside sentences
  'repository': 'リポジトリ',
  'repositories': 'リポジトリ',

  // Developer environment and project facts
  'Technical details': '技術情報',
  'Run all checks': 'すべてチェック',
  'Stop all': 'すべて停止',
  'Runs the four local checks one after another. Nothing is sent.': 'ローカルの4つのチェックを順に実行します。何も送信しません。',
  '{count} folders could not be opened.': '{count}個のフォルダを開けませんでした。',
  'Checked without findings: {checks}': '検出なし: {checks}',
  'Developer Environment': '開発環境',
  'Offline supply-chain, GitHub Actions, developer environment, and executable integrity inspection': 'サプライチェーン、GitHub Actions、開発環境、実行ファイル整合性のオフライン検査',
  'Secrets in files': 'ファイル内の秘密情報',
  'Git settings': 'Git設定',
  'Git hooks': 'Gitフック',
  'Folders in PATH': 'PATHのフォルダ',
  'Programs with the same name': '同じ名前のプログラム',
  'Files with sign-in data': 'サインイン情報のファイル',
  'Git settings and hooks, the programs in PATH, and files that hold secrets. Only the place and the kind of a secret are shown. Nothing is started, changed, or sent.': 'Gitの設定とフック、PATHのプログラム、秘密情報を含むファイルを調べます。秘密情報は場所と種類だけを表示します。何も実行、変更、送信しません。',
  Check: 'チェック',
  'Reads your workspaces, the Git settings of your account, and the folders in PATH on this computer.': 'このコンピュータのワークスペース、アカウントのGit設定、PATHのフォルダを読み取ります。',
  '{count} repository': 'リポジトリ{count}件',
  '{count} repositories': 'リポジトリ{count}件',
  '{count} file': 'ファイル{count}件',
  '{count} folder in PATH': 'PATHのフォルダ{count}件',
  '{count} folders in PATH': 'PATHのフォルダ{count}件',
  'Not everything was checked: {count}': '確認できなかった場所があります: {count}',
  '{count} findings of lower risk are not listed.': 'リスクの低い{count}件は一覧にありません。',
  'Nothing was found': '検出された項目はありません',
  'None of the known patterns matched. That does not prove that there are no secrets.': '既知の形式に一致するものはありません。秘密情報がないという証明ではありません。',
  Started: '実行される',
  'Private key': '秘密鍵',
  'AWS access key': 'AWSアクセスキー',
  'GitHub token': 'GitHubトークン',
  'GitLab token': 'GitLabトークン',
  'Slack token': 'Slackトークン',
  'Stripe key': 'Stripeキー',
  'Google API key': 'Google APIキー',
  'Anthropic API key': 'Anthropic APIキー',
  'OpenAI API key': 'OpenAI APIキー',
  'npm token': 'npmトークン',
  'Code from pull requests': 'プルリクエストのコード',
  'Workflows that a pull request from anyone starts with the rights of the repository.': '誰かのプルリクエストによって、リポジトリの権限で実行されるワークフローです。',
  'Movable actions': '変わりうるアクション',
  'Movable action': '変わりうるアクション',
  'Actions of others that are named by a tag or branch instead of a commit.': 'コミットではなくタグやブランチで指定された外部のアクションです。',
  'Project size': 'プロジェクトのサイズ',
  'Since the last analysis': '前回の分析から',
  'No package manager found': 'パッケージマネージャーなし',
  'Known vulnerabilities': '既知の脆弱性',
  'Check with an analyzer': '解析ツールで確認',
  'Something could not be read, so this is incomplete.': '読み取れない部分があり、完全ではありません。',
  'Reads size, lockfiles, and supply-chain risks on this computer.': 'このコンピュータでサイズ、ロックファイル、サプライチェーンのリスクを読み取ります。',
  'Check this project': 'このプロジェクトをチェック',
  'Nothing to compare yet': '比較できる記録がありません',
  'No change': '変化なし',
  'Not looked up': '未照会',
  'This repository setting makes Git start a program. A setting of a repository that you copied or unpacked can come from someone else.': 'このリポジトリ設定により、Gitはプログラムを起動します。コピーまたは展開したリポジトリの場合、他人の設定かもしれません。',
  'Read the setting with git config --local --list, and remove it if you did not set it.': 'git config --local --listで設定を確認し、自分で設定したものでなければ削除してください。',
  'This repository setting makes Git start a program on almost every command, even on git status.': 'このリポジトリ設定により、git statusを含むほぼすべてのコマンドでプログラムが起動します。',
  'Git does not check the certificate of the server, so someone in the network can read and change what is transferred.': 'Gitがサーバー証明書を確認しないため、ネットワーク上の誰かが通信内容を読んだり変更したりできます。',
  'Remove the setting. For a server with its own certificate, set http.sslCAInfo instead.': 'この設定を削除してください。独自の証明書を使うサーバーには、http.sslCAInfoを設定します。',
  'The address of a remote contains sign-in data. It is stored as plain text and appears in the output of Git.': 'リモートのアドレスにサインイン情報が含まれています。平文で保存され、Gitの出力にも表示されます。',
  'Replace the token or password at the service, and set the address again without it.': 'サービス側でトークンやパスワードを再発行し、それを含まないアドレスを設定し直してください。',
  'Git stores passwords and tokens in a plain text file.': 'Gitはパスワードとトークンを平文のファイルに保存します。',
  'Use the keychain of the system, such as the helper osxkeychain on macOS.': 'macOSのosxkeychainなど、システムのキーチェーンを使用してください。',
  'This repository setting replaces addresses, so Git can contact another server than the one that is shown.': 'このリポジトリ設定はアドレスを置き換えるため、Gitが表示とは別のサーバーに接続することがあります。',
  'Git starts these programs by itself, for example on a commit. Git does not copy hooks with a repository, so a tool or a person put them there.': 'コミット時などにGitが自動で起動するプログラムです。フックはリポジトリと一緒に複製されないため、ツールか人が置いたものです。',
  'Read the files if you do not know which tool installed them.': 'どのツールが入れたか分からない場合は、ファイルの内容を確認してください。',
  'Git starts hooks from a folder outside of this repository.': 'Gitはこのリポジトリの外にあるフォルダからフックを起動します。',
  'Check that the folder belongs to you or to a tool that you know.': '自分または既知のツールのフォルダか確認してください。',
  'Every account and program on this computer can put a program into this folder, and you would start it by its name.': 'このコンピュータのすべてのアカウントとプログラムがこのフォルダにプログラムを置くことができ、名前を入力するとそれが起動します。',
  'Take the permission away with chmod o-w, or remove the folder from PATH.': 'chmod o-wで権限を外すか、PATHからこのフォルダを削除してください。',
  'PATH names a folder without its full path. Programs are then looked for in the folder that is open, which can belong to a downloaded project.': 'PATHに完全なパスではないフォルダがあります。その場合、開いているフォルダでプログラムが探されますが、そこはダウンロードしたプロジェクトかもしれません。',
  'Write the full path into PATH, and remove empty entries.': 'PATHには完全なパスを書き、空の項目は削除してください。',
  'Several programs have this name. The first one is started, and the others are hidden.': 'この名前のプログラムが複数あります。最初のものが起動し、ほかは隠れます。',
  'That is common with a version manager. Check the order in PATH if you expect another version.': 'バージョン管理ツールを使うとよくあることです。別のバージョンを想定していた場合は、PATHの順序を確認してください。',
  'This looks like a secret in a file that Git tracks, so everyone with a copy of the repository has it.': 'Gitが追跡するファイルに秘密情報らしきものがあり、リポジトリのコピーを持つ全員が見られます。',
  'Replace it at the service first. Removing it from the file does not remove it from the history.': 'まずサービス側で再発行してください。ファイルから消しても、Gitの履歴には残ります。',
  'This looks like a secret in a file that Git does not ignore, so the next commit can include it.': 'Gitが無視しないファイルに秘密情報らしきものがあり、次のコミットに含まれる可能性があります。',
  'Add the file to .gitignore, or move the secret to the keychain or to a file outside of the project.': 'ファイルを.gitignoreに追加するか、秘密情報をキーチェーンまたはプロジェクト外のファイルに移してください。',
  'This looks like a secret in a file that stays on this computer. Every program that you start can read it.': 'このコンピュータにだけあるファイルに秘密情報らしきものがあります。起動するすべてのプログラムが読み取れます。',
  'Nothing needs to be done if you put it there. Do not copy the folder to others.': '自分で置いたものなら対応は不要です。このフォルダを他人にコピーしないでください。',
  'Git tracks this file, which usually holds passwords and tokens.': '通常パスワードやトークンが入るこのファイルを、Gitが追跡しています。',
  'Check what is in it. Keep only an example without real values in the repository.': '内容を確認し、リポジトリには実際の値のない例だけを置いてください。',
  'Other accounts on this computer may read this file with sign-in data.': 'このコンピュータの他のアカウントが、サインイン情報を含むこのファイルを読める可能性があります。',
  'Take the permission away with chmod 600.': 'chmod 600で権限を外してください。',
  'This action is named by a tag or branch, which its owner can move to other code. The new code then runs with the token and secrets of this job. Name the full commit instead.': 'このアクションはタグやブランチで指定されており、所有者が別のコードに移せます。その場合、新しいコードがこのジョブのトークンとシークレットで実行されます。完全なコミットハッシュで指定してください。',
  'The workflow runs with the secrets of the repository and checks out the code of a pull request, so anyone who opens one can run code with them. Use the trigger pull_request, or do not run that code.': 'このワークフローはリポジトリのシークレットを持って実行され、プルリクエストのコードを取得します。そのため誰でもプルリクエストを開いて、その権限でコードを実行できます。pull_requestトリガーを使うか、そのコードを実行しないでください。',
  'This trigger gives a pull request from anyone the secrets and the write token of the repository. It is safe only as long as no step uses the code or the text of the pull request.': 'このトリガーは、誰のプルリクエストにもリポジトリのシークレットと書き込みトークンを与えます。どのステップもプルリクエストのコードや文章を使わない場合に限り安全です。',
  'Git data could not be read: {detail}': 'Gitデータを読み取れません: {detail}',
  '{count} more folders could not be opened.': 'さらに{count}個のフォルダを開けませんでした。',
  '{count} folder(s) stored in the cloud were not inspected.': 'クラウド上のフォルダ{count}個は検査していません。',
  '{count} folder(s) on other volumes were not inspected.': '別ボリュームのフォルダ{count}個は検査していません。',
};

/**
 * English sentences Core composes with values. They are matched in this order
 * and translated with the entries above.
 */
export const messageTemplates: string[] = [
  'Git data could not be read: {detail}',
  '{count} more folders could not be opened.',
  '{count} folders could not be opened.',
  '{count} folder(s) stored in the cloud were not inspected.',
  '{count} folder(s) on other volumes were not inspected.',
  'Activity must be kept for at least one day',
  'OSV.dev is not available at the moment (status {status})',
  'Its old folder {path} cannot be created here',
  '{reason} Lifecycle hook: {hook}.',
  'Dependency uses a non-registry source ({source}); review and pin the source before installation.',
  'Cargo dependency uses a non-crates.io source ({source}); review the source and pin the revision.',
  'Bun lock entry uses a non-registry source ({source}); review the resolved package.',
  'Permission mapping contains an unsupported level or scope; effective write scope is unresolved ({detail})',
  'The workflow grants write access to multiple token scopes ({scopes}), broadening what a compromised step can modify.',
  'The workflow grants write access to the narrow token scope {scope}; review whether that write capability is required.',
  'Permission declaration {value} is unsupported; effective token scope is unresolved.',
  'Secret reference {reference} is used in step {step} outside the supported direct stdout/network sink forms; its flow is unresolved.',
  'Secret reference {reference} is available as environment variable {name} in step {step}, but no supported direct sink was proven; indirect script flow is unresolved.',
  'GitHub secret reference {reference} is passed directly to a supported {sink} sink.',
  'Expected {lockfile} is missing; resolved and transitive dependency counts are unknown.',
  '{ecosystem} dependency baseline comparison skipped: {reason}',
  'codesign returned an unclassified verification failure (exit code {code})',
  'no PATH candidate found for {tool}',
  'resolved target for {tool} is not a regular file: {path}',
  'resolved target for {tool} is not executable: {path}',
  'Its metadata names it {identifier}',
  'Named exactly like the application, {name}',
  'Named exactly {identifier}',
  'Its name {name} starts with {identifier}.',
  'DustFril does not remove this folder: {reason}.',
  'Saved for exactly {path}',
  'Dependency baselines were not read: {error}',
  'Artifact snapshots were not read: {error}',
  'it is in use: {reason}',
  '{path} is excluded from scans',
  'already included in {path}',
  'It is in use now: {detail}.',
  'A background item uses it: {path}.',
  'Signed by {maker}',
  'Contains the program {path}',
  'Points to {path}, which is gone',
  'Installed by {package} on {date}, {present} of {files} files left',
  'Installed by {package}, {present} of {files} files left',
  '{reason} ({kind})',
  'Review again: {tool} changed since it was checked',
  'The activity history {path} cannot be read: {error}',
  'Its old folder {path} does not exist anymore',
  'Finder can put it back from the Trash. DustFril could not: {reason}',
  '{impact} Cargo 1.88 and later also removes files it has not used for a while.',
  'Cargo build output was skipped: {reason}',
  'Build output: {profile}',
  'Classic package cache ({version})',
  '{path} moves the repository, and DustFril does not read that setting',
  '{path} moves the packages, and DustFril does not read that setting',
  'Shared build cache: {name}',
  'Build and index data: {name}',
  'Xcode created it for {path}',
  'conda uses the location {value}, which DustFril cannot resolve',
  'package.json declares {package}',
  '{path} sets a location DustFril cannot resolve',
  '{ecosystem} project metadata is next to it',
  'The context {name} is not a socket on this computer, so its storage is not counted here.',
  'Docker reported an error: {reason}',
  'Untagged {id}',
  'Last used {since}',
  '{tool}: nothing at {path}',
  '{tool}: browsers are kept inside each project',
  '{tool}: {name} is not an absolute path',
  '{name} is not an absolute path',
  'Used by {count} Playwright installation',
  'Used by {count} Playwright installations',
  '{size} MB belongs to no model, such as unfinished downloads. Ollama removes such files itself when it starts.',
  '{path} was not scanned: {reason}',
  '{path} was not read: {reason}',
  'Some folders in {path} could not be read.',
  'Git keeps this worktree locked: {note}',
  '{count} commit is on no branch and would be hard to find again.',
  '{count} commits are on no branch and would be hard to find again.',
  '{count} changed file is not committed.',
  '{count} changed files are not committed.',
  '{count} file or folder is not in Git at all.',
  '{count} files or folders are not in Git at all.',
  'The folder is part of the Git repository {path}.',
  'At least {count} commits are on no known remote branch.',
  '{count} commit is on no known remote branch.',
  '{count} commits are on no known remote branch.',
  'The repository holds {count} stash.',
  'The repository holds {count} stashes.',
  '{count} linked worktree depends on this repository and would stop working.',
  '{count} linked worktrees depend on this repository and would stop working.',
  'It contains {count} Git {noun}, such as {path}. Their uncommitted work goes with the folder.',
  'you marked {path} as Keep',
  'you excluded {path}',
  'a different item was found and moved to {path}',
  '{path} is shown for review only',
  'only part of it was removed: {reason}',
  'The cleanup finished but was not added to History: {reason}',
  '{impact} This is deleted at once and does not go to the Trash.',
  'a build holds {path}',
  '{command} (pid {pid}) is running from it',
  '{command} (pid {pid}) is working inside it',
  '{command} (pid {pid}) is running in the project',
  '{command} (pid {pid}) is running and may use this cache',
  'running processes could not be listed: {reason}',
  '{name} reported problems, so the result may be incomplete.',
  '{program} could not start: {reason}',
  '{program} was stopped',
  '{program} printed more than expected',
  '{program} did not finish in time',
  '{program} could not be observed: {reason}',
  'Workspace analysis was partial: {count} artifact measurement failure(s) were not measured.',
  'Workspace analysis was partial: {count} filesystem access failure(s) were not measured.',
  'Review again: {reason}',
  'Invalid cleanup selection: {reason}',
  'Workspace preferences error: {reason}',
  'Manifest error: {reason}',
  'Executable integrity state error: {reason}',
  'Dependency baseline state error: {reason}',
  'Artifact snapshot state error: {reason}',
  'Workflow inspection error: {reason}',
  'Analysis failed: {reason}',
  'Vulnerability lookup failed: {reason}',
  'Invalid path: {path}',
  'OSV.dev answered with status {status}',
  'OSV.dev could not be reached: {reason}',
  '{path} is not readable: {reason}',
  '{path} was written by a different DustFril version',
  'The last scan was not saved: {reason}',
  'Failed to record artifact snapshot: {reason}',
  'Failed to record {operation} activity history: {reason}',
  '{noun}, {count} revision. Some files are in a shared store and not counted here',
  '{noun}, {count} revisions. Some files are in a shared store and not counted here',
  '{noun}, {count} revision',
  '{noun}, {count} revisions',
  'I/O error: {reason}. Free a few megabytes, for example by emptying the Trash, and try again',
  'I/O error: {reason}',
];
