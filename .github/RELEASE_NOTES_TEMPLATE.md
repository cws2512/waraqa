<!-- Draft text for the GitHub Release, filled in by .github/workflows/release.yml ({{VERSION}} = the tag without "v"). Review it before publishing the draft by hand. -->

# Memoa {{VERSION}}

[한국어](#한국어) · [English](#english)

## 한국어

Memoa는 독립적으로 관리되는 Waraqa 기반 오픈소스 포크(MIT)이며, SMY Soft의 S메모를 포함한 다른 메모 제품의 공식 버전이나 제휴·후원 제품이 아닙니다.

자세한 변경 내용은 [CHANGELOG.md](https://github.com/cws2512/waraqa/blob/v{{VERSION}}/CHANGELOG.md)를 보세요.

> ⚠️ AI 미러와 AI 편집 요청 시트는 이제 **기본으로 꺼져 있습니다**. 업데이트한 뒤에도 쓰려면 설정 → Google Drive 동기화에서 직접 켜고 동의해 주세요. 요청 시트의 편집은 기본적으로 요청마다 승인한 뒤에만 적용됩니다.

### 설치

- **Windows**: `Memoa-{{VERSION}}-Windows.exe`를 내려받아 실행합니다. 코드 서명이 없는 오픈소스 앱이라 **Microsoft Defender SmartScreen 경고**("Windows의 PC 보호")가 뜰 수 있습니다. **추가 정보 → 실행**을 누르면 설치가 계속됩니다. 설치 중에 MIT 라이선스가 표시됩니다.
- **Android**: `Memoa-{{VERSION}}-Android.apk`를 휴대폰에서 내려받아 엽니다. 처음에는 "알 수 없는 앱 설치"를 그 앱(브라우저나 파일 앱)에 허용해야 하고, Play 프로텍트 경고가 뜰 수 있습니다. 이미 설치된 Memoa 위에 그대로 업데이트됩니다(지우고 다시 설치하지 마세요. 이 기기에만 보관한 메모가 지워집니다).
- 로그인하지 않아도 바로 쓸 수 있습니다. Google Drive 동기화와 AI 연동은 원할 때 설정에서 켭니다.

### 내려받은 파일 확인 (SHA-256)

함께 올린 `SHA256SUMS.txt`의 값과 같은지 확인하세요. Windows PowerShell:

```powershell
Get-FileHash .\Memoa-{{VERSION}}-Windows.exe -Algorithm SHA256
```

Linux/macOS: 파일들과 같은 폴더에서 `sha256sum -c SHA256SUMS.txt` (macOS는 `shasum -a 256 -c SHA256SUMS.txt`).

### 라이선스

MIT 라이선스(`LICENSE.txt`, 원작 저작권 고지 포함)와 포함된 글꼴의 라이선스(`THIRD_PARTY_NOTICES.txt`)를 함께 올립니다. 앱의 설정 → 오픈소스 라이선스에서도 볼 수 있습니다. 보안 문제는 공개 Issues가 아니라 저장소의 Security 탭 → Report a vulnerability로 알려 주세요([SECURITY.md](https://github.com/cws2512/waraqa/blob/v{{VERSION}}/SECURITY.md)).

## English

Memoa is an independently maintained open-source fork of Waraqa (MIT). It is not an official version of, or affiliated with or endorsed by, any other notes product, including SMY Soft's S Memo.

See [CHANGELOG.md](https://github.com/cws2512/waraqa/blob/v{{VERSION}}/CHANGELOG.md) for what changed.

> ⚠️ The AI mirror and the AI edit request sheet are now **off by default**. To keep using them after updating, turn them on yourself in Settings → Google Drive sync and agree to what they do. Edits from the request sheet are applied only after you approve each one, by default.

### Install

- **Windows**: download and run `Memoa-{{VERSION}}-Windows.exe`. The app isn't code-signed, so **Microsoft Defender SmartScreen** may warn ("Windows protected your PC"). Click **More info → Run anyway** to go on. The installer shows the MIT license.
- **Android**: download `Memoa-{{VERSION}}-Android.apk` on the phone and open it. The first time, allow "Install unknown apps" for the app you open it with (browser or Files), and Play Protect may warn. It updates an installed Memoa in place (don't uninstall first: that deletes notes kept on this device only).
- It works right away without signing in. Google Drive sync and the AI features are optional, in Settings.

### Check the download (SHA-256)

Compare with `SHA256SUMS.txt`, attached here. In Windows PowerShell:

```powershell
Get-FileHash .\Memoa-{{VERSION}}-Windows.exe -Algorithm SHA256
```

Linux/macOS, in the folder with the files: `sha256sum -c SHA256SUMS.txt` (macOS: `shasum -a 256 -c SHA256SUMS.txt`).

### Licenses

The MIT license (`LICENSE.txt`, with the original author's notice) and the bundled fonts' licenses (`THIRD_PARTY_NOTICES.txt`) are attached, and shown in the app under Settings → Open-source licenses. Report security problems privately through the repository's Security tab → Report a vulnerability, not in public issues ([SECURITY.md](https://github.com/cws2512/waraqa/blob/v{{VERSION}}/SECURITY.md)).
