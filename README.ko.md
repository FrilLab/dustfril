# DustFril

> **DustFril 1.0.0은 Apple Silicon Mac용입니다.** [릴리스
> 페이지](https://github.com/FrilLab/dustfril/releases)에서 내려받으세요. 아직 Apple 서명이
> 없어서 처음 실행할 때 [한 단계가 더](#macos에-설치) 필요합니다.

DustFril은 개발 산출물을 스캔, 분석, 점검, 정리하기 위한 워크스페이스입니다.

이 저장소는 재사용 가능한 Rust 코어 크레이트, CLI 앱, Tauri 데스크톱 앱으로 나뉘어 있습니다.

## 워크스페이스 구성

- `crates/core`: 스캔, 분석, 정리, 점검 로직을 담은 공용 코어
- `apps/cli`: `dfr` 커맨드라인 인터페이스
- `apps/tauri`: React + Tauri 기반 데스크톱 앱 셸
- `apps/tauri/src-tauri`: `dustfril-core`와 연결된 Tauri Rust 백엔드

## 현재 기능

이 버전의 새 기능은 [1.0.0 릴리스 노트](docs/releases/v1.0.0.md)에 있습니다.

**디스크 공간 확인과 정리**

- 스캔하기 전에 볼륨의 사용량과 남은 용량 표시
- 여러 작업 폴더를 저장하고 한 번에 스캔, 진행 상황 표시와 중지
- Rust, Node.js, Java, CMake, .NET, Python, Swift, Dart/Flutter, Kotlin, PHP,
  Elixir, Zig 프로젝트의 빌드 산출물 탐지
- 지울 수 있는 항목을 확실한 정도에 따라 나누어 한 화면에 표시
- Cargo, npm, pnpm, Yarn, Bun, Gradle, pip, Xcode, Go, CocoaPods, Swift 패키지,
  Dart와 Flutter, NuGet, Composer, Deno 캐시와 프로젝트 내부 빌드 도구 캐시 측정 및
  정리
- macOS 앱을 그 앱에 속한다는 근거가 있는 항목과 함께 삭제하고, 이미 삭제한 앱이 남긴
  파일 찾기
- 프로젝트, 파일, 폴더 하나에 속한다는 근거가 있는 항목만 표시
- 파일 관리자처럼 폴더를 둘러보고, 가장 큰 파일을 찾고, 하위 폴더의 이름과 파일 내용 검색
- 원하는 용량을 확보하는 데 필요한 만큼만 선택
- 폴더를 유지(정리하지 않음) 또는 제외(스캔하지 않음)로 지정

**보고만 하고 삭제하지 않는 항목**

- 설치된 Node.js 패키지, 내려받은 크레이트, 전역 패키지의 용량
- Docker 데이터, Hugging Face와 Ollama 모델, Playwright 브라우저, 오래된 저장소와
  worktree, 큰 압축 파일과 설치 파일
- 이미 설치한 Knip 또는 cargo-machete로 찾은 미사용 가능성이 있는 의존성

**안전**

- 모든 정리는 먼저 검토하고, 한 번만 실행되며, 삭제 직전에 항목을 다시 확인
- 기본값은 휴지통이며, 휴지통 이동에 실패해도 영구 삭제로 바꾸지 않음
- 휴지통으로 보낸 항목은 앱에서 되돌릴 수 있고, 되돌릴 때 다른 파일을 덮어쓰지 않음
- 공유되거나, 불확실하거나, 최근에 사용했거나, 일부만 측정한 항목은 미리 선택하지 않음
- 근거가 없는 용량은 알 수 없음으로 표시

**점검과 기록**

- 오프라인 공급망 점검, GitHub Actions 점검, 의존성 baseline, 개발 도구의 SHA-256 baseline
- 알려진 취약점 조회(선택 사항). 보낼 패키지 이름과 버전 목록을 확인하고 동의한 뒤에만
  OSV.dev에 조회
- 로컬 활동 기록과 산출물 용량 기록

플랫폼별 지원 범위와 테스트는 [저장 공간 지원 표](docs/storage-support.md)에, 이전 전체
검증 기록은 [v0.2 검증 결과](docs/v0.2-validation.md)에 있습니다. 개발과 검증은 Apple Silicon
macOS에서 합니다. Linux에서는 Cargo 캐시와 프로젝트 산출물만 정리할 수 있고,
Windows는 검증하지 않았습니다.

## macOS에 설치

1.0.0은 Apple Silicon(M1 이후) Mac용입니다. [릴리스
페이지](https://github.com/FrilLab/dustfril/releases)에서 DMG와 `.sha256` 파일을 내려받으세요.

이 DMG는 Apple Developer ID 서명과 공증을 받지 않아 처음에는 macOS가 실행을 막습니다. 위
페이지에서 받았고 체크섬이 일치하는 파일만 다음 순서로 여세요.

1. 두 파일이 있는 폴더에서 `shasum -a 256 -c DustFril_1.0.0_aarch64.dmg.sha256`을 실행합니다.
2. DMG를 열어 DustFril을 **응용 프로그램**으로 옮기고 엽니다. macOS가 확인할 수 없다는
   안내가 나오면 닫습니다.
3. **시스템 설정 > 개인정보 보호 및 보안**에서 DustFril 옆의 **그래도 열기**를 누릅니다.

이전 `v0.1.0`은 “손상되었기 때문에 열 수 없습니다”라는 안내와 함께 열리지 않을 수 있으니
1.0.0을 사용하세요. 서명된 버전은 [#161](https://github.com/FrilLab/dustfril/issues/161),
Homebrew는 [#162](https://github.com/FrilLab/dustfril/issues/162), Chocolatey는
[#163](https://github.com/FrilLab/dustfril/issues/163)에서 다룹니다.

## 소스에서 설치

DMG에 들어 있지 않은 `dfr` 명령도 이 방법으로 설치합니다.
[Rust](https://rustup.rs), Node.js 24, Xcode Command Line Tools가 필요합니다.

```bash
git clone https://github.com/FrilLab/dustfril.git
cd dustfril
cargo install --path apps/cli --locked   # dfr 명령
cd apps/tauri
npm ci
npm run tauri build -- --bundles app     # 데스크톱 앱
```

앱은 `target/release/bundle/macos/DustFril.app`에 만들어집니다. 응용 프로그램 폴더로
복사해도 됩니다. Developer ID 서명이 없으므로 빌드한 Mac에서만 사용하고 다른
사람에게 전달하지 마세요.

## 현재 탐지 대상

| 기술 | 탐지 대상 |
| ------ | --------- |
| Rust / Cargo, Java / Maven | `target/` |
| Java, Kotlin / Gradle | `build/` |
| JavaScript, TypeScript / Node.js | `node_modules/` |
| C, C++ / CMake | 검증된 `build/`, `cmake-build-*` |
| C#, F# / .NET | 프로젝트의 `bin/`, `obj/` |
| Python | 프로젝트의 `.venv/`와 지원하는 캐시 |
| Swift / SwiftPM | `.build/` |
| Dart, Flutter | `.dart_tool/`, Flutter `build/` |
| PHP / Composer | `vendor/` |
| Elixir / Mix | `_build/`, `deps/` |
| Zig | `.zig-cache/`, `zig-out/` |

보안 스캐너가 구조적으로 분석하는 형식은 `package-lock.json`(1–3), pnpm
YAML, Bun JSONC `bun.lock`(1–2), Cargo.lock(1–4)입니다. Yarn lockfile과
레거시 바이너리 `bun.lockb`는 파싱하지 않으며, 이 파일들만 있는 경우 npm
lockfile 누락으로 잘못 보고하지 않습니다. Core API는 `Missing`, `Modified`,
`Untracked`, `Clean` 상태를 반환합니다. Git worktree에서는 porcelain과 같은
상태를 사용하고, Git 저장소가 아니면 파일 존재 여부만 확인합니다.

## CLI 사용법

워크스페이스 루트에서 다음처럼 실행합니다.

```bash
cargo run -p dustfril-cli -- <command>
```

예시입니다. `dfr`은 위 명령을 뜻합니다.

```bash
dfr workspaces add ~/projects          # 폴더 저장
dfr workspaces scan                    # 저장한 폴더 모두 스캔
dfr workspaces keep ~/projects/thesis  # 이 폴더는 정리하지 않음
dfr workspaces keep-history 90         # 90일이 지난 활동 기록은 지움
dfr diagnostics                        # 문제 보고용 개수 정보, 이름이나 경로 없음
dfr clean ~/projects --dry-run         # 계획만 표시
dfr clean ~/projects --free 10GB       # 필요한 만큼만 선택
dfr caches list
dfr caches clean <path> --dry-run
dfr related ~/projects/old-app
dfr leftovers
dfr explore ~/Downloads --installers
dfr inventory docker
dfr dependencies ~/projects/web --storage
```

지원 명령:

- `scan [path]`, `analyze [path] [--json <file>]`, `snapshot [path]` (`--rust`, `--node`, `--java`, `--ecosystem <name>`)
- `clean [path] [--dry-run] [--permanent] [--free <size>] [--ecosystem <name>]`
- `workspaces list|add|remove|exclude|include|keep|unkeep|scan`
- `caches list [--json <file>]`, `caches clean <path>... [--dry-run] [--permanent]`
- `related <target> [--clean <number>] [--dry-run] [--permanent]`
- `leftovers [--json <file>] [--clean <number>] [--dry-run] [--permanent]` (macOS)
- `explore [path] [--top <n>] [--installers] [--artifacts] [--search <text>] [--min-mb <n>] [--older-than-days <n>]`
- `inventory docker|models|files [--json <file>] [--include-paths]`
- `dependencies [path] [--compare] [--accept-baseline] [--storage] [--json <file>]`
- `unused [path] [--run knip|cargo-machete]`
- `audit [path] [--node]`, `security scan [path]`, `security workflows [path]`
- `security environment [path]... [--json <file>]`, `project [path] [--json <file>]`
- `security vulnerabilities [path] --list | --online [--leave-out <name>]...`
- `integrity scan [--tool <name>]...`, `integrity accept <name>...`
- `history [--json|--table] [--recover]`

용량은 Finder와 같은 단위로 표시합니다. 1GB는 1,000,000,000바이트이고, `--free`와
`--min-mb`에 적는 값도 같습니다. `--free`에 2진 단위를 쓰려면 `GiB`로 적습니다.

`scan`, `analyze`, `clean`, `snapshot`은 `workspaces exclude`로 제외한 폴더를 건너뜁니다.
저장된 설정을 읽을 수 없으면 전체를 스캔하지 않고 멈춥니다.

`history`는 터미널에서는 표로, 파일이나 다른 명령으로 넘길 때는 JSON으로 출력합니다.
`--json`으로 저장하는 보고서에는 `--include-paths`를 붙이지 않으면 전체 경로가 들어가지
않습니다.

`history --recover`는 기록 파일이 손상되었을 때 사용합니다. 손상된 파일의 이름을 바꾸어
위치를 알려 주고 새 기록을 시작합니다. 손상된 파일은 삭제하지 않습니다.

`security scan`은 `package.json`, `Cargo.toml`, `package-lock.json`,
`pnpm-lock.yaml`, `bun.lock`, `Cargo.lock`을 읽기 전용으로 오프라인 점검합니다.
의심스러운 라이프사이클 스크립트, 공개 레지스트리 외부에서 가져오는 의존성,
공개적으로 기록된 공격에 쓰인 npm 패키지, 누락되거나 변경된 lockfile을 경고합니다.
영향받은 버전일 때만 심각으로 표시하고, 다른 버전은 낮은 위험으로, 버전을 모르면 모른다고
표시합니다. 버전은 설치된 파일이 아니라 lockfile 기준입니다. 폴더 아래의
모든 프로젝트를 검사하며 `node_modules`, `target`, `build`, `dist`, `.github`을 제외한
숨김 폴더, 사용자가 제외한 폴더는 프로젝트로 보지 않습니다. 폴더 바로 아래의 파일이
잘못되었으면 스캔이 실패하고, 하위 프로젝트의 파일이 잘못되었으면 미검사 항목으로
표시한 부분 결과를 냅니다. workspace 멤버는 상위 lockfile로 확인합니다. 탐지된
명령이나 패키지 매니저를 실행하지 않고, 네트워크 및 프로젝트 파일 변경도 사용하지
않습니다.

데스크톱 앱에서는 **보안 > 알려진 취약점**에서 검사를 시작했을 때만, 명령에서는
`security vulnerabilities`에 `--online`을 붙였을 때만 알려진 취약점(CVE,
GHSA, RustSec)을 조회합니다. 앱은 보낼 목록을 먼저 보여 주고 범위(scope)별로 뺄 수
있으며, `--list`는 네트워크 없이 목록만 출력합니다. 목록에 있는 패키지의
생태계·이름·정확한 버전만 [OSV.dev](https://osv.dev)로 보내며 코드, 경로, 환경변수는
보내지 않습니다.

공개 패키지로 확인된 것만 보냅니다. 다음 패키지는 보내지 않습니다.
- lockfile이 Git, URL, 다른 레지스트리에서 받았다고 기록한 패키지
- `.npmrc`, `bunfig.toml`, `.yarnrc.yml`, `pnpm-workspace.yaml`, 환경변수에서 레지스트리나
  범위가 다른 곳을 가리키거나, 그 설정을 해석할 수 없는 패키지
- 프로젝트와 범위가 같은 패키지. 프로젝트가 `publishConfig.access`를 `public`으로 정한
  경우는 제외합니다.

Finder에서 실행한 앱은 셸에서만 설정한 환경변수를 볼 수 없고, npmjs.com의 비공개
패키지는 공개 패키지와 구분되지 않으므로 보내기 전에 목록을 확인하세요. 보내지 않은
패키지, 실패한 요청, 지원되지 않거나 없는 lockfile은 안전이 아니라 미검사로 표시합니다.

`dependencies`는 매니페스트와 lockfile만 읽어 카테고리별 직접 의존성 수,
해결된 lockfile 노드 수, 형식이 보존하는 경우의 전이 의존성 수, 여러 버전으로
해결된 패키지를 출력합니다. `package.json`은 npm `package-lock.json`(1–3),
`pnpm-lock.yaml`(5–9), Bun JSONC `bun.lock`(1–2)을 지원하고, Rust는
`Cargo.toml`과 `Cargo.lock`(1–4)을 지원합니다. Cargo workspace 루트는 member
매니페스트를 집계하는 별도 설계가 마련될 때까지 명시적으로 지원하지 않습니다.
lockfile 누락과 Yarn, 레거시 `bun.lockb`, Java 및 지원하지 않는 package manager는
명시적인 상태로 출력합니다. 취약점 점수는 계산하지 않습니다. 설치된 용량은
`dependencies --storage`로 측정합니다.

`dependencies --compare`는 OS 앱 데이터 디렉터리의 버전 형식
`dependency-baseline.json`에 저장된 명시적 baseline과 현재 정규화된
inventory를 비교합니다. 첫 번째 완전한 관측은 기존 의존성을 전부 추가로
출력하지 않고 baseline만 생성합니다. 비교만 수행할 때 기존 baseline은
변경되지 않으며, diff를 확인한 뒤 `--accept-baseline`을 명시해야 현재
inventory로 교체됩니다. baseline 키는 canonical workspace 경로이므로
심볼릭 링크와 canonical 경로는 같은 프로젝트로 처리하고, workspace를
이동하면 새 프로젝트로 처리합니다. 불완전하거나 지원되지 않는 결과는
경고로 남기며 기존 baseline을 지우지 않습니다.
완전한 inventory가 하나도 없으면 비교 상태를 `Unavailable`로 표시하고
해당 경고를 그대로 반환합니다.

`integrity scan`은 PATH에서 요청한 개발 도구를 찾고 파일 메타데이터와 바이트를
읽어 SHA-256을 스트리밍 계산합니다. 대상 실행 파일을 절대 실행하지 않으며,
activity history와 분리된 버전 형식의 baseline을 저장합니다. macOS에서는 시스템
`codesign`으로 읽기 전용 서명 정보도 확인하고, Linux와 Windows에서는 서명 검증을
명시적으로 `Unsupported`로 보고합니다. 기본 대상은 `node`, `bun`, `cargo`,
`rustc`, `git`, `java`, `gradle`이고, `--tool`을 반복해 일부만 선택할 수 있습니다.
경로 또는 해시 변경은 무결성 변경으로 보고하며 악성 코드의 증거라고 단정하지
않습니다. 서명 결과도 소프트웨어 전체의 신뢰성 판정이 아닙니다. 변경은
`integrity accept <name>`이나 앱에서 받아들일 때까지 스캔할 때마다 보고합니다. 앱과
명령은 같은 위치에서 도구를 찾으므로 같은 프로그램을 검사합니다.

`security workflows`는 폴더와 그 아래 모든 Git 저장소의 `.github/workflows/*.yml`,
`*.yaml` 파일을 구조적으로 읽습니다. 제외한 폴더는 보지 않습니다. 워크플로·job·step 구조와 환경 변수, action 입력 메타데이터를
보존하고 기존 의심 명령 규칙을 run 내용에만 적용하며, 유효한 토큰 권한 범위와 넓은
쓰기 권한, 커밋으로 고정하지 않은 외부 action, `pull_request_target`과 `workflow_run`
워크플로를 점검합니다. 풀 리퀘스트의 코드를 가져오면 높은 위험으로 표시합니다. 선언되지 않았거나 지원하지 않는 권한 의미는 추측하지 않고
partial 분석 notice로 출력합니다. 워크플로·action을 실행하거나 expression을
평가하지 않으며, GitHub 네트워크 및 저장소 파일도 변경하지 않습니다. 잘못되었거나
읽을 수 없는 워크플로 파일이 폴더 바로 아래에 있으면 명령이 실패하고, 하위 저장소에
있으면 미검사 항목으로 표시합니다.

`security environment`는 저장한 작업 폴더나 지정한 폴더와 현재 계정을 점검합니다.
프로그램을 실행하거나 주소를 바꾸는 저장소의 Git 설정, 활성화된 Git 훅, 안전하지 않은
`PATH` 폴더, 여러 개 발견되는 개발 도구, 다른 계정이 읽을 수 있는 로그인 파일, 토큰이나
개인 키로 보이는 문자열을 알려 줍니다. 비밀 정보는 파일, 줄, 종류만 표시합니다. 정해진
형식만 엄격하게 찾으므로 결과가 없어도 비밀 정보가 없다는 증명은 아닙니다. Git 기록,
1MB가 넘는 파일, 설치된 패키지, 빌드 결과물은 찾지 않습니다. 아무것도 실행하거나
바꾸거나 보내지 않습니다.

`project`는 프로젝트 하나의 크기, 빌드 결과물, 설치된 패키지, 마지막 변경, lockfile,
공급망 점검 결과를 모아 보여 줍니다. 점수는 매기지 않습니다. 앱에서는 산출물을 고르면 옆에
같은 정보가 나옵니다.

## 데스크톱 앱

| 화면 | 내용 |
| --- | --- |
| 개요 | 볼륨별 디스크 용량, 지울 수 있는 항목 전체, 최근 결과, 저장한 작업 폴더, 용량 부족 경고 |
| 작업 폴더 | 연 폴더의 내용과 가장 큰 항목, 이름과 파일 내용 검색, 파일을 연결된 앱으로 열기, 프로젝트 산출물과 근거, 프로젝트 정보, 목표 용량 선택, 정리. 그 프로젝트들의 설치 용량, 캐시, 의존성 목록, 미사용 가능성 |
| 정리 | 컴퓨터 전체: 도구 캐시, 크레이트와 전역 패키지, 앱 삭제와 삭제한 앱이 남긴 파일(macOS), 관련 파일, Docker, 모델 및 브라우저, 오래된 파일 |
| 보안 | 공급망, GitHub Actions, 개발 환경, 실행 파일 무결성. 하나씩 또는 **모두 점검**으로 한 번에. 알려진 취약점은 OSV.dev에 묻기 때문에 따로 검사 |
| 기록 | 스캔과 정리 기록, 휴지통에서 되돌리기, 산출물 용량 변화 |
| 설정 | 언어, 화면 색상, 검색 엔진, 정리 방식, 기록, 유지·제외 폴더, 용량 부족 기준 |

모든 화면과 설명, 날짜를 한국어, 영어, 일본어로 제공합니다. Docker나 분석 도구가
알려 준 내용과 잘못된 파일의 자세한 오류는 원문 그대로 표시합니다.

캐시와 남은 파일의 첫 검사는 그 화면을 열 때 시작됩니다. 읽기만 하고 아무것도 선택하거나
지우지 않습니다. 다른 검사는 요청할 때만 실행됩니다. 모든 검사는 실행 중임을 표시하며,
중지할 수 있습니다. 중지한
검사는 끝나지 않았다고 알리고 문제가 없는 것처럼 보이지 않습니다. 미사용 기간을
바꾸면 다시 스캔하지 않고 이미 아는 크기로 추천을 새로 계산합니다.

`apps/tauri`에서 실행합니다.

```bash
npm install
npm run tauri dev
```

## 개발

워크스페이스 루트에서 Rust 테스트를 실행합니다.

```bash
cargo test --workspace
```

데스크톱 테스트는 `apps/tauri`에서 `npm test -- --run`으로 실행합니다.

## 라이선스

MIT License
