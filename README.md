<img src="apps/client/src-tauri/icons/128x128.png" alt="" width="64" align="right">

# Memoa

**한국어 · [English](./README.en.md)**

Windows 바탕화면에 떠 있는 포스트잇 메모를, 내 Google Drive를 통해 Android 휴대폰과 동기화합니다.
따로 운영하는 서버가 없고, 로그인 없이도·오프라인에서도 모두 동작하며, 한국어·영어·아랍어를 지원합니다.

> Memoa는 [Waraqa](https://github.com/aaltatan/waraqa)(MIT 라이선스)를 바탕으로 독립적으로 관리되는 오픈소스 포크입니다.
> 원작의 MIT 저작권·허가 고지는 [LICENSE](LICENSE)에 그대로 유지합니다.
>
> Memoa는 독립적으로 관리되는 Waraqa 기반 오픈소스 포크이며, SMY Soft의 S메모를 포함한 다른 메모 제품의 공식 버전이나 제휴·후원 제품이 아닙니다.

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

## 3분 온보딩

1. **로컬 우선: 설치하고 바로 메모하기.** 첫 실행에서 로그인을 요구하지 않습니다. 메모는 먼저 내 기기에 저장되고, 로그인하지 않아도 모든 기능을 쓸 수 있습니다.
2. **Google Drive 동기화 (선택).** 다른 기기와 메모를 맞추고 싶을 때 **설정 → Google Drive 동기화 → 로그인**. 같은 Google 계정으로 다른 기기에서도 로그인하면 메모가 오갑니다.
3. **AI 연동 (선택, 기본 꺼짐).** 원할 때만 설정에서 켜고 동의합니다.
   - **미러 = 읽기**: 외부 AI 도구가 읽을 수 있는 메모 평문 사본을 내 Drive에 둡니다.
   - **요청 시트 = 쓰기**: 외부 AI 도구가 편집을 요청하고, **내가 요청마다 승인한 뒤에만** 메모에 적용됩니다.

## 주요 기능
- **바탕화면 메모**: 메모마다 독립된 창. 색·글꼴·투명도, 항상 위, 제목줄만 남기고 접기, 화면 가장자리·다른 메모에 자석처럼 붙기.
- **전역 단축키**: Memoa 기본 세트 또는 빠른 포스트잇 작업용 세트(빠른 메모·접기·창 격자 정렬 등) 중 선택, 키는 모두 바꿀 수 있음.
- **빠른 Inbox** (1.1): `Ctrl+Alt+I` → 한 줄 입력 → Enter로 지정한 Inbox 그룹에 바로 저장. 클립보드는 읽지 않습니다.
- **창 격자 정렬 + 되돌리기** (1.1): 트레이 → 열린 창 → 격자 정렬. 지금 보이는 메모만, 마우스가 있는 모니터에서 정렬하고, 한 번에 원래 자리로 되돌릴 수 있습니다.
- **제목 우클릭 상자** (2.0): 제목줄을 우클릭하면 바로 아래에 제목 입력칸(Enter 저장 · Esc 취소, 한글 조합 중에도 안전)과 색상 팔레트가 열립니다. 하단 서식 막대의 색상 버튼은 Windows에서 빠졌습니다.
- **우상귀 기준 접기·펼치기** (2.0.2): 접을 때와 펼칠 때 모두 메모의 오른쪽 위 모서리가 그대로 있어, 오른쪽 끝의 메모는 오른쪽 끝에 붙은 채 왼쪽으로 넓어집니다. 화면을 벗어나면 안쪽으로 보정합니다(모니터 여러 대·배율 지원).
- **접힌 메모는 제목만** (2.0.2): 접힌 제목줄에는 버튼·아이콘 없이 제목만 보입니다.
- **고채도 메모 색** (2.0.2): 기본·선명 팔레트의 유채색을 포스트잇처럼 선명하게(색 이름은 그대로, 흰색·회색 유지, 글자 대비 WCAG AA 4.5:1 이상).
- **그룹 안의 그룹** (2.0): 하위 그룹을 만들고 접기·펼치기(Notes Manager, Android). 기존 그룹·백업·동기화와 호환.
- **Android**: 색 카드 목록, 전체 화면 편집기, 홈 화면 위젯, 다른 앱에서 공유 → Memoa.
- **어디서나**: 서식 있는 글, 체크리스트, 표(합계), 그림, 그룹·태그·보관·휴지통, 미리 알림, 버전 기록, 한국어 업무 템플릿.

## 원작(Waraqa)에서 바뀐 점
- 이름·표시를 Memoa로 변경(앱 내부 식별자 `com.waraqa.app`, 링크 `waraqa://note/`, 백업 형식은 원작과 호환되도록 그대로).
- 한국어 UI와 한국어 업무 템플릿, 빠른 포스트잇 작업용 단축키 프리셋, 최근 메모(`Ctrl+Alt+O`).
- 더 얇은 메모 제목줄, 제목줄에서 이름·색 바꾸기, Esc로 접기, 옆에 새 메모 만들기, 표 버튼, 바깥 링크 열기.
- Android 흰 종이 배경과 카드 색 띠, 트레이의 열린 창 일괄 제어.
- AI 연동(선택): 이 PC의 AI 도구용 `127.0.0.1` 연결(기본 꺼짐, 토큰 필요), 외부 AI 도구가 읽는 Google Drive `Memoa_AI_Bridge` 폴더 미러링과 편집 요청 시트(2.1.1부터 **둘 다 기본 꺼짐**, 켤 때 동의, 편집은 승인 후 적용, 동기화와 별개).
- 자세한 내역은 [CHANGELOG.md](CHANGELOG.md). AI 연동은 [docs/ai-interface.md](docs/ai-interface.md)와 [docs/ai-request-sheet.md](docs/ai-request-sheet.md), 저장소 이름 변경 준비는 [docs/memoa-rebrand-checklist.md](docs/memoa-rebrand-checklist.md).

## 설치와 업데이트
설치 파일은 [Releases](https://github.com/cws2512/waraqa/releases/latest)에 있습니다. 함께 올린 `SHA256SUMS.txt`로 내려받은 파일이 맞는지 확인할 수 있습니다.

**Windows 10/11**
1. `Memoa-2.1.1-Windows.exe`(버전에 따라 숫자가 바뀜)를 받습니다.
2. 실행해 설치합니다. 코드 서명이 없는 오픈소스 앱이라 **SmartScreen 경고**("Windows의 PC 보호")가 뜰 수 있습니다. **추가 정보 → 실행**을 누르면 됩니다. 설치 중에 MIT 라이선스가 표시됩니다.
3. 파일 확인(선택): PowerShell에서 `Get-FileHash .\Memoa-2.1.1-Windows.exe -Algorithm SHA256`의 값이 `SHA256SUMS.txt`와 같은지 봅니다.
4. **업데이트**: 새 버전 설치 파일을 그대로 실행하면 메모와 설정은 유지됩니다. 자동 업데이트는 아직 없습니다.

**Android 7.0 이상 (API 24)**
1. `Memoa-2.1.1-Android.apk`를 휴대폰으로 받습니다.
2. 처음에는 파일을 여는 앱(브라우저나 파일 앱)에 **"알 수 없는 앱 설치"를 허용**해야 합니다. Play 프로텍트 경고가 뜰 수 있습니다.
3. **업데이트**: 새 `.apk`를 기존 앱 위에 설치합니다(같은 서명 키로 만든 파일만 덮어쓰기 됩니다. 지우고 다시 설치하면 이 기기에만 보관한 메모가 지워집니다). 업데이트 후 앱을 한 번 열어 주세요.

> ⚠️ **2.1.1로 업데이트한 뒤**: AI 미러와 AI 편집 요청 시트는 이제 기본으로 꺼져 있습니다. 전에 쓰던 기능이라도, 직접 켠 적이 없는 기기에서는 꺼집니다. 계속 쓰려면 **설정 → Google Drive 동기화**에서 직접 켜고 동의해 주세요.

## Google Drive 동기화 설정
1. 앱에서 **설정 → Google Drive 동기화 → 로그인**.
2. 브라우저(Windows) 또는 Google 로그인 화면(Android)에서 계정을 고르고 허용합니다.
3. 같은 Google 계정으로 다른 기기에서도 로그인하면 메모가 오갑니다.
- 동기화는 Drive의 **앱 전용 숨김 폴더**(`drive.appdata`)만 씁니다. 선택 기능인 AI 미러를 켜면 Memoa가 직접 만든 `Memoa_AI_Bridge` 폴더와 그 안의 파일만 추가로 다룹니다(`drive.file`). 내 Drive의 다른 파일은 보거나 바꾸지 않으며, Drive 전체 권한은 요청하지 않습니다.
- 메모 위치·크기처럼 **기기마다 다른 창 상태는 동기화하지 않습니다**.
- 직접 빌드해 배포하는 경우 Google Cloud 프로젝트와 OAuth 클라이언트가 필요합니다: [docs/google-drive-setup.md](docs/google-drive-setup.md).

## AI 연동 (선택, 기본 꺼짐)
- **모두 기본 꺼짐**이고, 켤 때 무엇을 어디에 저장하는지 알려 주는 동의 화면에서 **동의하고 켜기**를 눌러야 켜집니다.
- **미러(읽기)**: 메모의 **평문 사본**(`notes.json`)을 내 Drive의 `Memoa_AI_Bridge` 폴더에 둡니다. 내가 허용한 외부 AI 도구가 읽을 수 있습니다. **종단 간 암호화(E2EE)를 켜 두어도 이 사본은 암호화되지 않습니다.** 끄면 업로드가 바로 멈추지만, 이미 만든 파일은 설정의 버튼이나 Drive에서 직접 지워야 합니다.
- **요청 시트(쓰기)**: 외부 AI 도구가 `Memoa_AI_Requests` 시트에 편집 요청을 적으면, 설정의 **승인 대기** 목록에 변경 전→후 미리보기와 함께 나타나고 **[적용]을 눌러야만** 메모가 바뀝니다. '승인 없이 자동 적용'을 직접 켤 수도 있지만, 그때도 휴지통 이동과 본문 전체 교체는 승인을 기다립니다. 7일 동안 결정하지 않은 요청은 만료됩니다.
- **이 PC의 AI 인터페이스**(Windows): `127.0.0.1`에서만, 토큰이 있어야 동작합니다.

## 보안과 개인정보
- 우리 서버는 없습니다. 메모는 내 기기와 **내 Google Drive**에만 있습니다. 자세한 내용은 [개인정보 처리방침](docs/privacy.md).
- 로그인 토큰은 OS 보안 저장소(Windows 자격 증명 관리자, Android Keystore)에 보관합니다.
- 선택 사항인 종단 간 암호화(XChaCha20-Poly1305, 암호에서 Argon2id로 키 생성)를 켜면 동기화 폴더에는 암호문만 올라갑니다(AI 미러 사본은 예외). 암호를 잊으면 복구할 수 없습니다.
- 클립보드는 "클립보드에서 새 메모"를 누른 순간에만 읽습니다. 빠른 Inbox는 클립보드를 읽지 않습니다.
- 광고·분석·추적 코드는 없습니다.
- **보안 문제**는 공개 Issues가 아니라 GitHub의 비공개 보안 신고(**Security 탭 → Report a vulnerability**)로 알려 주세요: [SECURITY.md](SECURITY.md).
- **일반 버그·문의**는 [GitHub Issues](https://github.com/cws2512/waraqa/issues)에 남겨 주세요. 실제 메모·계정 정보·토큰은 올리지 마세요.

## 문서와 직접 빌드
- 사용법 전체: [docs/user-guide.md](docs/user-guide.md) (영문)
- 개발 환경과 빌드: [docs/developer-setup.md](docs/developer-setup.md), [docs/install-desktop.md](docs/install-desktop.md), [docs/install-android.md](docs/install-android.md)
- 릴리스 만드는 법: [docs/development-workflow.md](docs/development-workflow.md#releases)
- 제품 명세와 규칙: [CLAUDE.md](CLAUDE.md)

## 라이선스
MIT. 원작 [aaltatan/waraqa](https://github.com/aaltatan/waraqa)의 저작권·허가 고지는 [LICENSE](LICENSE)에 있습니다. Memoa의 변경분도 같은 MIT 조건으로 배포합니다.
함께 들어 있는 글꼴(JetBrains Mono, MesloLGM Nerd Font)의 라이선스 전문은 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)에 있고, 앱의 **설정 → 오픈소스 라이선스**에서도 볼 수 있습니다.
