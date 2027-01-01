<img src="apps/client/src-tauri/icons/128x128.png" alt="" width="64" align="right">

# Memoa

**[한국어](#한국어) · [English](#english)**

---

## 한국어

Windows 바탕화면에 떠 있는 포스트잇 메모를, 내 Google Drive를 통해 Android 휴대폰과 동기화합니다.
따로 운영하는 서버가 없고, 오프라인에서도 모두 동작하며, 한국어·영어·아랍어를 지원합니다.

> Memoa는 [aaltatan/waraqa](https://github.com/aaltatan/waraqa)(MIT 라이선스)의 포크입니다.
> 원작의 MIT 저작권·허가 고지는 [LICENSE](LICENSE)에 그대로 유지합니다.

### 스크린샷 안내
스크린샷은 아직 없습니다. 넣을 때는 **합성 데모 데이터로만**(실제 메모·계정·이메일·이름 금지) 찍어
`docs/assets/screenshots/`에 `demo-desktop.png`(바탕화면 메모 3~4개, 제목 우클릭 상자 하나),
`demo-manager.png`(그룹 트리가 보이는 Notes Manager), `demo-android.png`(Android 목록)로 저장한 뒤,
이 README 소스의 주석 속 표를 켜면 됩니다. 폭은 1280px 정도, PNG로 저장해 주세요.

<!-- 스크린샷 표: 위 파일 3개를 넣은 뒤 주석을 풉니다.
| Windows 바탕화면 | Notes Manager | Android |
|---|---|---|
| ![](docs/assets/screenshots/demo-desktop.png) | ![](docs/assets/screenshots/demo-manager.png) | ![](docs/assets/screenshots/demo-android.png) |
-->

### 주요 기능
- **바탕화면 메모**: 메모마다 독립된 창. 색·글꼴·투명도, 항상 위, 제목줄만 남기고 접기, 화면 가장자리·다른 메모에 자석처럼 붙기.
- **전역 단축키**: Memoa 기본 세트 또는 에스메모 스타일 세트 중 선택, 키는 모두 바꿀 수 있음.
- **빠른 Inbox** (1.1): `Ctrl+Alt+I` → 한 줄 입력 → Enter로 지정한 Inbox 그룹에 바로 저장. 클립보드는 읽지 않습니다.
- **창 격자 정렬 + 되돌리기** (1.1): 트레이 → 열린 창 → 격자 정렬. 지금 보이는 메모만, 마우스가 있는 모니터에서 정렬하고, 한 번에 원래 자리로 되돌릴 수 있습니다.
- **제목 우클릭 상자** (2.0): 제목줄을 우클릭하면 바로 아래에 제목 입력칸(Enter 저장 · Esc 취소, 한글 조합 중에도 안전)과 색상 팔레트가 열립니다. 하단 서식 막대의 색상 버튼은 Windows에서 빠졌습니다.
- **우상귀 기준 접기·펼치기** (2.0.2): 접을 때와 펼칠 때 모두 메모의 오른쪽 위 모서리가 그대로 있어, 오른쪽 끝의 메모는 오른쪽 끝에 붙은 채 왼쪽으로 넓어집니다. 화면을 벗어나면 안쪽으로 보정합니다(모니터 여러 대·배율 지원).
- **접힌 메모는 제목만** (2.0.2): 접힌 제목줄에는 버튼·아이콘 없이 제목만 보입니다.
- **고채도 메모 색** (2.0.2): 기본·선명 팔레트의 유채색을 포스트잇처럼 선명하게(색 이름은 그대로, 흰색·회색 유지, 글자 대비 WCAG AA 4.5:1 이상).
- **그룹 안의 그룹** (2.0): 하위 그룹을 만들고 접기·펼치기(Notes Manager, Android). 기존 그룹·백업·동기화와 호환.
- **Android**: 색 카드 목록, 전체 화면 편집기, 홈 화면 위젯, 다른 앱에서 공유 → Memoa.
- **어디서나**: 서식 있는 글, 체크리스트, 표(합계), 그림, 그룹·태그·보관·휴지통, 미리 알림, 버전 기록, 한국어 업무 템플릿.

### 원작(Waraqa)에서 바뀐 점
- 이름·표시를 Memoa로 변경(앱 내부 식별자 `com.waraqa.app`, 링크 `waraqa://note/`, 백업 형식은 원작과 호환되도록 그대로).
- 한국어 UI와 한국어 업무 템플릿, 에스메모 스타일 단축키 프리셋, 최근 메모(`Ctrl+Alt+O`).
- 더 얇은 메모 제목줄, 제목줄에서 이름·색 바꾸기, Esc로 접기, 옆에 새 메모 만들기, 표 버튼, 바깥 링크 열기.
- Android 흰 종이 배경과 카드 색 띠, 트레이의 열린 창 일괄 제어.
- AI 연동(2.0.4): 이 PC의 AI 비서용 `127.0.0.1` 연결(기본 꺼짐, 토큰 필요)과, 클라우드 AI가 읽을 수 있는 Google Drive `Memoa_AI_Bridge` 폴더 미러링(기본 켜짐, 설정에서 체크 해제 가능, 동기화와 별개).
- 자세한 내역은 [CHANGELOG.md](CHANGELOG.md). AI 연동은 [docs/ai-interface.md](docs/ai-interface.md), 저장소 이름 변경 준비는 [docs/memoa-rebrand-checklist.md](docs/memoa-rebrand-checklist.md).

### 설치와 업데이트
**Windows 10/11**
1. [Releases](https://github.com/cws2512/waraqa/releases/latest)에서 `Waraqa_x.y.z_x64-setup.exe`를 받습니다.
2. 실행해 설치합니다. SmartScreen 경고가 나오면 **추가 정보 → 실행**(코드 서명 전 단계).
3. **업데이트**: 새 버전 설치 파일을 그대로 실행하면 메모와 설정은 유지됩니다. 자동 업데이트는 아직 없습니다.

**Android 7.0 이상 (API 24)**
1. Releases에서 `.apk`를 휴대폰으로 받습니다.
2. "알 수 없는 앱 설치"를 허용하고 설치합니다.
3. **업데이트**: 새 `.apk`를 기존 앱 위에 설치합니다(같은 서명 키로 만든 파일만 덮어쓰기 됩니다). 업데이트 후 앱을 한 번 열어 주세요.

### Google Drive 동기화 설정
1. 앱에서 **설정 → Google Drive 동기화 → 로그인**.
2. 브라우저(Windows) 또는 Google 로그인 화면(Android)에서 계정을 고르고 허용합니다.
3. 같은 Google 계정으로 다른 기기에서도 로그인하면 메모가 오갑니다.
- Memoa는 Drive의 **앱 전용 숨김 폴더**(`drive.appdata`)만 씁니다. 내 Drive의 다른 파일은 보거나 바꾸지 않습니다.
- 메모 위치·크기처럼 **기기마다 다른 창 상태는 동기화하지 않습니다**.
- 직접 빌드해 배포하는 경우 Google Cloud 프로젝트와 OAuth 클라이언트가 필요합니다: [docs/google-drive-setup.md](docs/google-drive-setup.md).

### 보안과 개인정보
- 우리 서버는 없습니다. 메모는 내 기기와 **내 Google Drive 앱 전용 폴더**에만 있습니다.
- 로그인 토큰은 OS 보안 저장소(Windows 자격 증명 관리자, Android Keystore)에 보관합니다.
- 선택 사항인 종단 간 암호화(XChaCha20-Poly1305, 암호에서 Argon2id로 키 생성)를 켜면 Drive에는 암호문만 올라갑니다. 암호를 잊으면 복구할 수 없습니다.
- 클립보드는 "클립보드에서 새 메모"를 누른 순간에만 읽습니다. 빠른 Inbox는 클립보드를 읽지 않습니다.
- 분석·추적 코드는 없습니다.
- 보안 문제는 공개 이슈 대신 GitHub의 비공개 보안 신고(Security → Report a vulnerability)로 알려 주세요. <!-- 연락처가 필요하면 noreply 주소 또는 GitHub 보안 신고만 사용 -->

### 문서와 직접 빌드
- 사용법 전체: [docs/user-guide.md](docs/user-guide.md) (영문)
- 개발 환경과 빌드: [docs/developer-setup.md](docs/developer-setup.md), [docs/install-desktop.md](docs/install-desktop.md), [docs/install-android.md](docs/install-android.md)
- 제품 명세와 규칙: [CLAUDE.md](CLAUDE.md)

### 라이선스
MIT. 원작 [aaltatan/waraqa](https://github.com/aaltatan/waraqa)의 저작권·허가 고지는 [LICENSE](LICENSE)에 있습니다. Memoa의 변경분도 같은 MIT 조건으로 배포합니다.

---

## English

Sticky notes that float on your Windows desktop and sync to your Android phone through your own
Google Drive. No server to run, fully offline-capable, in Korean, English and Arabic.

> Memoa is a fork of [aaltatan/waraqa](https://github.com/aaltatan/waraqa) (MIT). The original
> project's MIT copyright and permission notice stays in [LICENSE](LICENSE).

### Screenshots
There are no screenshots yet. When adding them, use **synthetic demo data only** (no real notes,
accounts, email or names), save them in `docs/assets/screenshots/` as `demo-desktop.png` (3 or 4
desktop notes and one open title box), `demo-manager.png` (the Notes Manager with a group tree) and
`demo-android.png` (the Android list), about 1280 px wide, as PNG, then turn on the table hidden in
this README's source.

<!-- Screenshot table: turn it on once the three files above exist.
| Windows desktop | Notes Manager | Android |
|---|---|---|
| ![](docs/assets/screenshots/demo-desktop.png) | ![](docs/assets/screenshots/demo-manager.png) | ![](docs/assets/screenshots/demo-android.png) |
-->

### Features
- **Desktop notes**: every note is its own window, with color, font, transparency, always on top, roll-up and magnetic snapping.
- **Global hotkeys**: Memoa's own set or an SMemo-style set, every key changeable.
- **Quick Inbox** (1.1): `Ctrl+Alt+I`, type a line, Enter saves it to your chosen Inbox group. It never reads the clipboard.
- **Grid arrangement with Undo** (1.1): Tray → Open windows → Arrange in a grid. Only the notes shown on the screen under the mouse move, and one click puts them back.
- **Title box** (2.0): right-click a note's title bar for the title itself (Enter saves, Esc cancels, safe while typing Korean) and its colors, right under the title bar. Windows' formatting bar no longer has a color button.
- **Top-right roll-up** (2.0.2): rolling up and unrolling both keep the note's top-right corner still, so a note at the right edge stays there and grows to the left; it is moved inside when it would leave the screen (any monitor, any scaling).
- **Title-only rolled notes** (2.0.2): a rolled-up note's title bar shows the title and no buttons or icons.
- **Vivid colors** (2.0.2): the standard and bright palettes are clearly more saturated, like sticky notes (same color names, white and gray kept, text contrast at WCAG AA 4.5:1 or more).
- **Groups inside groups** (2.0): subgroups that fold and unfold, in the Notes Manager and on Android; existing groups, backups and sync stay compatible.
- **Android**: colored cards, a full-screen editor, a home-screen widget and Share → Memoa.
- **Everywhere**: rich text, checklists, tables with sums, pictures, groups, tags, archive, trash, reminders, version history.

### What changed from Waraqa
- Memoa name and branding (the internal ID `com.waraqa.app`, the `waraqa://note/` links and the backup format stay the same, so backups remain compatible).
- Korean UI and Korean work templates, an SMemo-style hotkey preset, Recent notes (`Ctrl+Alt+O`).
- A slimmer title bar with rename and color, Esc to roll up, new note beside the current one, a table button, external links.
- Android white paper and card stripe, tray commands for all open windows.
- AI access (2.0.4): a `127.0.0.1` endpoint for an assistant on this PC (off by default, token required), and a Google Drive `Memoa_AI_Bridge` mirror folder a cloud AI can read (on by default, one checkbox to turn it off, separate from sync).
- Full list: [CHANGELOG.md](CHANGELOG.md). AI access is in [docs/ai-interface.md](docs/ai-interface.md); getting ready to rename the repository is in [docs/memoa-rebrand-checklist.md](docs/memoa-rebrand-checklist.md).

### Install and update
**Windows 10/11**: download `Waraqa_x.y.z_x64-setup.exe` from [Releases](https://github.com/cws2512/waraqa/releases/latest) and run it (SmartScreen: *More info → Run anyway*). To update, run the newer installer; notes and settings are kept. There is no auto-update yet.

**Android 7.0+ (API 24)**: download the `.apk` from Releases, allow installing unknown apps, install. To update, install the newer `.apk` over the old one (it must be signed with the same key), then open the app once.

### Google Drive sync
1. **Settings → Google Drive sync → Sign in**, pick your account and allow access.
2. Sign in with the same account on your other devices.
- Memoa uses only its own hidden app folder (`drive.appdata`) and never sees your other Drive files.
- Where a note sits on each desktop stays on that device.
- Building your own release needs a Google Cloud project and OAuth clients: [docs/google-drive-setup.md](docs/google-drive-setup.md).

### Security and privacy
- No server of ours: notes live on your devices and in your own Drive app folder.
- Sign-in tokens are kept in the OS secure store (Windows Credential Manager, Android Keystore).
- Optional end-to-end encryption (XChaCha20-Poly1305, key from your passphrase with Argon2id): Drive only gets ciphertext. A forgotten passphrase can't be recovered.
- The clipboard is read only when you choose "New note from clipboard". Quick Inbox never reads it.
- No analytics or tracking.
- Please report security issues privately through GitHub (Security → Report a vulnerability), not in public issues.

### Documentation and building from source
- The full user guide: [docs/user-guide.md](docs/user-guide.md).
- Set up a PC once with [Developer setup](docs/developer-setup.md), then in `apps/client` run
  `pnpm install` and `pnpm tauri dev`. Checks before committing: `pnpm test; pnpm lint; pnpm typecheck`.
- Installers: [Build the Windows app](docs/install-desktop.md), [Build the Android app](docs/install-android.md).
- Every doc, in reading order, and how things are built: [docs/index.md](docs/index.md) and [CLAUDE.md](CLAUDE.md).

### License
MIT. The original [aaltatan/waraqa](https://github.com/aaltatan/waraqa) copyright and permission notice is in [LICENSE](LICENSE); Memoa's changes are released under the same terms.
