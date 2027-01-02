import { expect, it } from "vitest";
import license from "../../assets/licenses/LICENSE.txt?raw";
import notices from "../../assets/licenses/THIRD_PARTY_NOTICES.txt?raw";
import rootLicense from "../../../../../LICENSE?raw";
import rootNotices from "../../../../../THIRD_PARTY_NOTICES.txt?raw";

// The app shows copies of the root LICENSE and THIRD_PARTY_NOTICES.txt (Settings → Open-source
// licenses, LicensesSection.tsx); the installer and the Release carry the root files. Keep them equal.
it("bundles the same LICENSE and third-party notices as the repository root (Memoa 2.1.1)", () => {
  expect(license).toBe(rootLicense);

  expect(notices).toBe(rootNotices);

  // The original author's MIT notice and every bundled font's license are in it.
  expect(notices).toContain("Copyright (c) 2026 Abdullah Altatan");

  expect(notices).toContain("SIL OPEN FONT LICENSE Version 1.1");

  expect(notices).toContain("Apache License");

  expect(notices).toContain("Bitstream Vera");
});
