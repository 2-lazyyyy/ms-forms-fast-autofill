# MS Forms Fast Autofill (MM / EN)

100% local, instant Manifest V3 browser extension for filling dynamic Burmese & English Microsoft Forms fields using customizable keyword rules + an embedded offline local ML model fallback. Never auto-submits.

## Features
- **Bilingual MM / EN Matching:** Ignores parenthetical notes like `(ဦး၊ဒေါ်၊ကို၊မ)` and handles apostrophes (`Father's Name` / `Father Name`), plus `M/d/yyyy` date formatting.
- **Embedded Local ML Model (No VPN / 100% Offline):** `char_wb` TF-IDF + Logistic Regression model bundled inside `content/ms-forms-filler.js` for zero-keyword fallback.
- **Keywords ON / OFF Toggle:** Switch to `Keywords: OFF (ML Only)` anytime to test pure ML matching.
- **Multi-Profile & JSON Backup:** Create separate profiles (`+ New`, `Rename`, `Delete`) and `Export` / `Import` JSON backups.
- **Manual Review & Submit:** Highlights filled fields and lets you review before clicking Submit.

## Install from Release ZIP (Chrome / Microsoft Edge)
1. Download `ms-forms-autofill-extension.zip` from the **Releases** page.
2. Extract / Unzip the file into a folder.
3. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
4. Enable **Developer mode**.
5. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
6. Pin the extension, enter your answers in **Rules**, open any Microsoft Form, and press `Alt + Shift + F` or click **Fill Now**.
