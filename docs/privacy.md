---
title: Privacy policy
---

# 개인정보 처리방침 · Privacy policy

[한국어](#한국어) · [English](#english)

*최종 업데이트 / Last updated: 2027-01-02 (Memoa 2.1.1)*

---

## 한국어

Memoa는 Windows와 Android용 무료 오픈소스 메모 앱입니다([Waraqa](https://github.com/aaltatan/waraqa) 기반 포크, MIT). 이 문서는 Memoa가 여러분의 데이터를 어떻게 다루는지 설명합니다.

### 로컬 우선

- 메모·그룹·태그·미리 알림·설정은 **각 기기의 데이터베이스**에 저장됩니다.
- **로그인하지 않아도** 모든 기능을 로컬에서 쓸 수 있고, 첫 실행에서 로그인을 요구하지 않습니다. 로그인하지 않으면 메모는 기기를 떠나지 않습니다.
- Memoa에는 **자체 서버·자체 계정·광고·분석·추적 코드가 없습니다.**
- 사용자가 직접 고른 경우에만 외부로 나가는 동작이 있습니다: 메모 메뉴의 "이메일로 보내기"(메일 앱), "WhatsApp으로 보내기", "웹에서 검색"(Google 검색)은 고른 순간 기본 브라우저나 앱을 열 뿐이고, 메모의 링크는 누를 때만 열립니다.

### Google 로그인 (선택)

설정 → Google Drive 동기화에서 로그인하면 Memoa는 Google에 다음 권한을 요청합니다.

- **`drive.appdata`**: 내 Google Drive의 숨김 앱 폴더. 기기 간 동기화에 쓰며, Memoa는 이 폴더 말고 Drive의 다른 파일을 볼 수 없습니다.
- **`drive.file`**: Memoa가 직접 만든 파일·폴더만. 선택 기능인 AI 미러 폴더 `Memoa_AI_Bridge`와 그 안의 요청 시트 `Memoa_AI_Requests`에만 씁니다. 기존 파일이나 Drive 전체는 볼 수 없습니다.
- **`openid`, `email`**: 설정에 어느 계정으로 로그인했는지 표시하기 위한 계정 확인용.

**Drive 전체 범위는 요청하지 않습니다.** 로그인 토큰은 OS 보안 저장소(Windows 자격 증명 관리자, Android Keystore)에만 보관하며 파일이나 로그에 남기지 않습니다. 메모는 기기에서 내 Google Drive로 바로 가며, 개발자나 다른 누구에게도 보내지 않습니다. 설정에서 종단 간 암호화(E2EE)를 켜면 동기화 폴더에는 Google도 읽을 수 없는 암호문만 저장됩니다.

### AI 연동 (선택, 기본 꺼짐)

- **AI 미러**: 설정에서 사용자가 동의하고 켰을 때만, 메모의 **평문 사본** `notes.json`을 내 Drive의 `Memoa_AI_Bridge` 폴더에 저장합니다. 사용자가 허용한 외부 AI 도구가 이 사본을 읽을 수 있습니다. **E2EE를 켜 두어도 미러 사본에는 암호화가 적용되지 않습니다.**
- **요청 시트**: 사용자가 켰을 때만, `Memoa_AI_Requests` 시트에 적힌 외부 AI의 편집 요청을 읽습니다. 시트에는 편집 요청, 처리 결과, 처리 시각, 기기 식별값(기기 이름과 짧은 기기 ID)이 기록됩니다. **쓰기는 사용자가 요청마다 승인한 뒤에 적용됩니다**('승인 없이 자동 적용'을 직접 켠 경우는 예외이며, 그때도 휴지통 이동과 본문 전체 교체는 승인을 기다립니다).
- **이 PC의 AI 인터페이스**(Windows): 사용자가 켰을 때만 `127.0.0.1`에서만 열리며 토큰이 필요합니다.
- 외부 AI 서비스가 데이터를 어떻게 처리하는지는 그 서비스의 정책이 정합니다. Memoa는 메모를 임의로 외부에 전송하거나 모델 학습·광고에 이용하지 않습니다.
- AI 연동을 끄면 즉시 업로드·처리를 멈춥니다.

### 보관과 제공

데이터는 여러분의 기기와 본인 Google Drive에만 있습니다. 개발자 서버가 수집하는 데이터는 없습니다. 외부 AI 도구로 전달되는 범위는 사용자가 켠 기능과 그 서비스의 정책에 따릅니다.

### 삭제와 철회

- **로그아웃**(설정 → Google Drive 동기화): 이 기기의 추가 동기화를 멈출 뿐, 기존 데이터를 지우지는 않습니다.
- **미러·요청 시트 끄기**: 업로드와 처리를 즉시 멈춥니다. 이미 만든 사본은 남으므로 설정의 **Drive에서 미러 폴더 지우기** 버튼이나 Google Drive에서 직접 지우세요.
- **숨김 앱 데이터(`drive.appdata`) 삭제**: [Google Drive](https://drive.google.com) → 설정 → **앱 관리** → Memoa(또는 Waraqa) → **숨겨진 앱 데이터 삭제**.
- **연결 해제**: [Google 계정의 연결된 앱](https://myaccount.google.com/connections)에서 Memoa의 접근 권한을 삭제합니다.
- **앱 삭제**: 그 기기의 로컬 데이터만 지웁니다.
- 동기화가 계속 켜진 다른 기기가 있으면, 지운 데이터가 그 기기에서 다시 올라올 수 있습니다.

### Google API 사용

Memoa가 Google API에서 받은 정보의 사용과 전송은 제한적 사용(Limited Use) 요건을 포함한 [Google API 서비스 사용자 데이터 정책](https://developers.google.com/terms/api-services-user-data-policy)을 따릅니다.

### 문의

- 일반 문의·버그: [GitHub Issues](https://github.com/cws2512/waraqa/issues) (공개 게시판입니다. 실제 메모·계정 정보·토큰은 올리지 마세요).
- 보안 문제: [SECURITY.md](https://github.com/cws2512/waraqa/blob/main/SECURITY.md)의 비공개 신고 방법을 이용해 주세요.

---

## English

Memoa is a free, open-source notes app for Windows and Android (a fork of
[Waraqa](https://github.com/aaltatan/waraqa), MIT). This page explains what happens to your data.

### Local first

- Notes, groups, tags, reminders and settings are stored in a **database on each of your devices**.
- **Everything works locally without signing in**, and the first start doesn't ask you to sign in.
  Without signing in, your notes never leave the device.
- Memoa has **no server of its own, no accounts of its own, no ads, no analytics and no tracking**.
- Things leave the device only when you choose them: the note menu's "Send by email" (your mail
  app), "Send to WhatsApp" and "Search the web" (Google search) open your browser or app at that
  moment, and links in notes open only when you click them.

### Google sign-in (optional)

If you sign in under Settings → Google Drive sync, Memoa asks Google for:

- **`drive.appdata`**: a hidden app folder in your own Google Drive, used to sync between your
  devices. Memoa can't see any other file in your Drive.
- **`drive.file`**: only files and folders Memoa made itself. It's used only for the optional AI
  mirror folder `Memoa_AI_Bridge` and its request sheet `Memoa_AI_Requests`. Memoa can't see your
  other files or your whole Drive.
- **`openid` and `email`**: to show in Settings which account is signed in.

**Memoa never asks for access to your whole Drive.** The sign-in token is kept only in your
device's secure storage (Windows Credential Manager, Android Keystore), never in a file or a log.
Your notes go directly from your device to your Google Drive and are never sent to the developer or
anyone else. If you turn on end-to-end encryption (E2EE) in Settings, the sync folder holds only
encrypted data that Google can't read either.

### AI features (optional, off by default)

- **AI mirror:** only after you agree and turn it on in Settings, Memoa saves a **plain-text copy**
  of your notes, `notes.json`, in the `Memoa_AI_Bridge` folder of your Drive, where outside AI
  tools you allow can read it. **This copy is not encrypted, even with E2EE on.**
- **Request sheet:** only when you turn it on, Memoa reads edit requests that outside AI tools write
  in the `Memoa_AI_Requests` sheet. The sheet records the requests, their results, the time they
  were handled and a device identifier (the device's name and a short device id). **Changes are
  applied only after you approve each request** (unless you turn on "Apply without approval"
  yourself; moving a note to the trash and replacing a note's whole text still wait for approval).
- **AI assistant on this PC** (Windows): only when you turn it on, on `127.0.0.1` only, with a token.
- How an outside AI service handles data is up to that service's own policy. Memoa doesn't send
  your notes anywhere on its own, and doesn't use them for model training or ads.
- Turning the AI features off stops uploads and processing at once.

### Where your data is kept

Only on your devices and in your own Google Drive. The developer collects nothing. What reaches an
outside AI tool depends on the features you turned on and on that service's policy.

### Removing your data and access

- **Sign out** (Settings → Google Drive sync) stops further syncing on that device; it doesn't
  delete anything.
- **Turning off the mirror or the request sheet** stops them at once. Copies already made stay:
  remove them with **Remove the folder from Drive** in Settings, or in Google Drive yourself.
- **The hidden app data (`drive.appdata`):** [Google Drive](https://drive.google.com) → Settings →
  **Manage apps** → Memoa (or Waraqa) → **Delete hidden app data**.
- **Remove Memoa's access:** [your Google Account's connections](https://myaccount.google.com/connections).
- **Uninstalling** the app deletes only the data stored on that device.
- Another device that still syncs can upload deleted data again.

### Google API use

Memoa's use and transfer of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements.

### Contact

- Questions and bugs: [GitHub Issues](https://github.com/cws2512/waraqa/issues) (public: don't post
  real notes, account details or tokens).
- Security problems: report them privately as described in
  [SECURITY.md](https://github.com/cws2512/waraqa/blob/main/SECURITY.md).
