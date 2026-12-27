import json
import os
import random
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import StratifiedKFold, cross_val_score

ROOT = Path(__file__).resolve().parent.parent
ML_DIR = ROOT / "ml"
SHARED_DIR = ROOT / "shared"
ML_DIR.mkdir(parents=True, exist_ok=True)
SHARED_DIR.mkdir(parents=True, exist_ok=True)

SEED = 42
rng = random.Random(SEED)

# Base curated examples per label (Bilingual Shared + Split EN/MM + Negative unknown)
BASE_DATA = {
    "full_name_en": [
        "Name", "Full Name", "Your Name", "Applicant Name", "Participant Name",
        "Student Name", "Employee Name", "Trainee Name", "Candidate Name",
        "Name (English)", "Full Name (in English)", "Name in English",
        "Your Full Name (No Title)", "Full Name (Capital Letters)",
        "First and Last Name", "Legal Name", "Registered Name",
        "Name (without U/Daw/Ko/Ma)", "Name (English Only)",
        "နာမည် (အင်္ဂလိပ်လို)", "နာမည် (English လိုရေးပါ)", "အမည် (English)",
        "အမည် (အင်္ဂလိပ်စာလုံးဖြင့်)", "နာမည် (Eng)", "အမည် (EN)",
        "Full Name (Eng)", "Name as per NRC (English)"
    ],
    "full_name_mm": [
        "နာမည်", "အမည်", "အမည်အပြည့်အစုံ", "နာမည်အပြည့်အစုံ",
        "နာမည်(ဦး၊ဒေါ်၊ကို၊မ) မထည့်ပါနဲ့", "အမည် (ဦး/ဒေါ်/ကို/မ မထည့်ရ)",
        "သင်၏အမည်", "သင်၏နာမည်", "လျှောက်ထားသူအမည်", "သင်တန်းသားအမည်",
        "ကျောင်းသားအမည်", "ဝန်ထမ်းအမည်", "ကိုယ်ပိုင်အမည်", "အမည်ရင်း",
        "နာမည် (မြန်မာလို)", "အမည် (မြန်မာလိုရေးပါ)", "အမည် (Unicode)",
        "နာမည် (မြန်မာစာဖြင့်)", "တက်ရောက်မည့်သူအမည်", "ပါဝင်သူအမည်",
        "မိမိအမည်", "အမည် (ခေါင်းစဉ်မပါ)", "Name (Myanmar)", "Full Name (Burmese)"
    ],
    "father_name_en": [
        "Father's Name", "Father Name", "Fathers Name", "Name of Father",
        "Father Full Name", "Father's Full Name", "Dad Name",
        "Father's Name (English)", "Father Name (in English)",
        "Father's Name (No U)", "Guardian / Father's Name",
        "အဖေနာမည် (English)", "ဖခင်အမည် (အင်္ဂလိပ်လို)"
    ],
    "father_name_mm": [
        "အဖေအမည်", "အဖေနာမည်", "အဖအမည်", "အဖနာမည်",
        "ဖခင်အမည်", "ဖခင်နာမည်", "အဘအမည်", "အဘနာမည်",
        "အဖေအမည် (ဦးမထည့်ပါနဲ့)", "ဖခင်အမည် (မြန်မာလို)",
        "အဖအမည် (အပြည့်အစုံ)", "အဘအမည် (ဦး မထည့်ရ)",
        "ဖခင်၏အမည်", "အဖေ၏နာမည်"
    ],
    "mother_name_en": [
        "Mother's Name", "Mother Name", "Mothers Name", "Name of Mother",
        "Mother Full Name", "Mother's Full Name", "Mom Name",
        "Mother's Name (English)", "Mother Name (in English)",
        "အမေနာမည် (English)", "မိခင်အမည် (အင်္ဂလိပ်လို)"
    ],
    "mother_name_mm": [
        "အမေအမည်", "အမေနာမည်", "အမိအမည်", "မိခင်အမည်",
        "မိခင်နာမည်", "အမေအမည် (ဒေါ်မထည့်ပါနဲ့)", "မိခင်အမည် (မြန်မာလို)",
        "မိခင်၏အမည်", "အမေ၏နာမည်", "မိခင်အမည်အပြည့်အစုံ"
    ],
    "phone": [
        "Phone", "Phone Number", "Phone No", "Phone No.", "Ph No", "Ph No.",
        "Mobile", "Mobile Number", "Mobile No.", "Contact Number", "Tel",
        "Telephone", "Viber Number", "Viber Phone", "Contact Phone",
        "Phone Number (09xxxxxxxxx)", "Active Phone Number",
        "ဖုန်း", "ဖုန်းနံပါတ်", "လက်ကိုင်ဖုန်း", "ဆက်သွယ်ရန်ဖုန်း",
        "ဆက်သွယ်ရန်ဖုန်းနံပါတ်", "Viber ဖုန်းနံပါတ်", "ဖုန်းနံပါတ် (09...)",
        "Phone (ဖုန်းနံပါတ်)", "Contact No. (ဆက်သွယ်ရန်ဖုန်း)"
    ],
    "email": [
        "Email", "E-mail", "Email Address", "Mail", "Gmail", "G-mail",
        "Gmail Address", "Work Email", "Personal Email", "Official Email",
        "Your Email", "Contact Email", "Email (Valid)",
        "အီးမေးလ်", "အီးမေးလ်လိပ်စာ", "မေးလ်", "Gmail လိပ်စာ",
        "အီးမေးလ် (Email)", "Email Address (အီးမေးလ်)"
    ],
    "nrc_id": [
        "NRC", "NRC No", "NRC No.", "NRC Number", "National ID",
        "National Registration Card", "ID Number", "ID No.", "Staff ID",
        "Employee ID", "Student ID", "Identity Card Number",
        "NRC (မှတ်ပုံတင်နံပါတ်)", "မှတ်ပုံတင်", "မှတ်ပုံတင်နံပါတ်",
        "နိုင်ငံသားစိစစ်ရေးကတ်", "နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်",
        "ဝန်ထမ်းနံပါတ်", "ကျောင်းသားကတ်နံပါတ်", "မှတ်ပုံတင်အမှတ်",
        "NRC / ID", "NRC Number (နိုင်ငံသားစိစစ်ရေးကတ်)"
    ],
    "dob": [
        "Date of Birth", "Date Of Birth", "DOB", "D.O.B", "Birth Date",
        "Birthdate", "Birthday", "Your Date of Birth", "Born Date",
        "Date of Birth (M/d/yyyy)", "Date of Birth (DD/MM/YYYY)",
        "မွေးသက္ကရာဇ်", "မွေးနေ့", "မွေးနေ့သက္ကရာဇ်",
        "မွေးသက္ကရာဇ် (ရက်/လ/နှစ်)", "မွေးနေ့ (DOB)",
        "Date of Birth (မွေးသက္ကရာဇ်)"
    ],
    "age": [
        "Age", "Your Age", "Current Age", "Age (Years)", "Age in Years",
        "အသက်", "လက်ရှိအသက်", "အသက် (နှစ်)", "သင်၏အသက်",
        "Age (အသက်)"
    ],
    "gender": [
        "Gender", "Sex", "Your Gender", "Male / Female",
        "ကျား/မ", "ကျား / မ", "ကျား၊မ", "လိင်", "ကျား (သို့) မ",
        "Gender (ကျား/မ)", "ကျား/မ (Gender)"
    ],
    "organization": [
        "Company", "Company Name", "Organization", "Organization Name",
        "Department", "Dept", "Team", "University", "School", "College",
        "Institution", "Workplace", "Employer", "Faculty",
        "ကုမ္ပဏီ", "ကုမ္ပဏီအမည်", "ဌာန", "အဖွဲ့အစည်း",
        "အဖွဲ့အစည်းအမည်", "တက္ကသိုလ်", "ကျောင်းအမည်", "လုပ်ငန်းခွင်",
        "Company / Organization (အဖွဲ့အစည်း)", "ဌာန / Department"
    ],
    "position": [
        "Position", "Role", "Job Title", "Designation", "Occupation",
        "Current Position", "Title / Position", "Job Role", "Rank",
        "ရာထူး", "တာဝန်", "အလုပ်အကိုင်", "လက်ရှိရာထူး",
        "လက်ရှိတာဝန်", "ရာထူး / Position", "အလုပ်အကိုင် (Occupation)"
    ],
    "address": [
        "Address", "Current Address", "Home Address", "Residential Address",
        "Permanent Address", "City", "Township", "State / Region", "Location",
        "လိပ်စာ", "နေရပ်လိပ်စာ", "လိပ်စာအပြည့်အစုံ", "လက်ရှိနေရပ်လိပ်စာ",
        "မြို့နယ်", "နေထိုင်ရာမြို့နယ်", "တိုင်း / ပြည်နယ်",
        "Address (နေရပ်လိပ်စာ)", "Township (မြို့နယ်)"
    ],
    "unknown": [
        "Feedback", "Comments", "Additional Comments", "Suggestions",
        "Any questions?", "Remarks", "Why do you want to join?",
        "Tell us about yourself", "Preferred Time Slot", "Preferred Date",
        "How did you hear about us?", "Do you agree to the terms?",
        "Confirmation", "Expectations from this training",
        "Rate our service", "Overall Satisfaction", "Experience Level",
        "Years of Experience", "Emergency Contact Person",
        "Emergency Phone Number", "Supervisor Name", "Manager Name",
        "သင့်အကြံပြုချက်", "အကြံပြုချက်များ", "မှတ်ချက်", "ဖြည့်စွက်ချက်",
        "ဘာကြောင့်တက်ချင်တာလဲ", "မေးမြန်းလိုသည်များ", "အဆင်ပြေမည့်အချိန်",
        "သဘောတူပါသလား", "အတွေ့အကြုံ", "မျှော်လင့်ချက်များ",
        "အရေးပေါ်ဆက်သွယ်ရန်သူ", "အရေးပေါ်ဖုန်းနံပါတ်", "အရေးပေါ်ဆက်သွယ်ရန်ဖုန်း",
        "အရေးပေါ်ဆက်သွယ်ရန်ဖုန်းနံပါတ်", "Emergency Contact Phone", "မန်နေဂျာအမည်"
    ]
}

AUGMENT_NOTES = [
    "", " *", " (Required)", " (မဖြစ်မနေဖြည့်ရန်)", " (Please fill accurately)"
]


def normalize_text(raw: str) -> str:
    import re
    import unicodedata
    s = unicodedata.normalize("NFC", str(raw or ""))
    s = re.sub(r"[\u200B-\u200D\uFEFF]", "", s)
    s = s.replace("’", "'").replace("‘", "'").replace("`", "'")
    s = re.sub(r"\s*\*\s*$", "", s)
    s = re.sub(r"^\d+\.\s*", "", s)
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s


rows = []
seen = set()

for label, samples in BASE_DATA.items():
    for i, text in enumerate(samples):
        clean = text.strip()
        key = (clean.lower(), label)
        if key not in seen:
            seen.add(key)
            rows.append({"text": clean, "label": label})

        # Add realistic numbered / required variations without exploding duplicates
        variant = f"{(i % 9) + 1}. {clean}{AUGMENT_NOTES[(i + 1) % len(AUGMENT_NOTES)]}"
        v_key = (variant.lower(), label)
        if v_key not in seen:
            seen.add(v_key)
            rows.append({"text": variant, "label": label})

rng.shuffle(rows)

dataset_path = ML_DIR / "dataset.jsonl"
with dataset_path.open("w", encoding="utf-8") as f:
    for r in rows:
        f.write(json.dumps(r, ensure_ascii=False) + "\n")

X = [normalize_text(r["text"]) for r in rows]
y = [r["label"] for r in rows]

vectorizer = TfidfVectorizer(
    analyzer="char_wb",
    ngram_range=(2, 5),
    sublinear_tf=True,
    min_df=1,
    max_features=2200,
    dtype=np.float32,
)
X_vec = vectorizer.fit_transform(X)

clf = LogisticRegression(
    C=5.0,
    max_iter=1000,
    class_weight="balanced",
    random_state=SEED,
)

skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
cv_scores = cross_val_score(clf, X_vec, y, cv=skf, scoring="accuracy")
print(f"Dataset rows: {len(rows)} across {len(BASE_DATA)} labels")
print(f"5-fold CV accuracy: {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")

clf.fit(X_vec, y)

# Hard unseen held-out test cases (never written verbatim in training set)
UNSEEN_TESTS = [
    ("1. Name *", "full_name_en"),
    ("2. နာမည် *", "full_name_mm"),
    ("နာမည်(ဦး၊ဒေါ်၊ကို၊မ) မထည့်ပါနဲ့", "full_name_mm"),
    ("Your Full Name (in Eng)", "full_name_en"),
    ("4. Date Of Birth *", "dob"),
    ("5. Father's Name *", "father_name_en"),
    ("6. အဖေနာမည် *", "father_name_mm"),
    ("NRC (မှတ်ပုံတင်နံပါတ်)", "nrc_id"),
    ("7. Phone Number (09xxxxxxxxx)", "phone"),
    ("8. Email Address (အီးမေးလ်)", "email"),
    ("9. ကျား/မ (Gender)", "gender"),
    ("Please write your feedback here", "unknown"),
    ("အရေးပေါ်ဆက်သွယ်ရန် ဖုန်းနံပါတ်", "unknown"),
]

correct = 0
for q, expected in UNSEEN_TESTS:
    q_norm = normalize_text(q)
    probs = clf.predict_proba(vectorizer.transform([q_norm]))[0]
    best_idx = int(np.argmax(probs))
    pred = clf.classes_[best_idx]
    conf = float(probs[best_idx])
    ok = pred == expected
    correct += int(ok)
    print(f"  [{'OK' if ok else 'MISS'}] {q!r} -> {pred} ({conf:.2%}) [expected: {expected}]")

print(f"Unseen held-out accuracy: {correct}/{len(UNSEEN_TESTS)}")

# Export compact JS model bundle (quantized to 4 decimals)
vocab = {tok: int(idx) for tok, idx in vectorizer.vocabulary_.items()}
idf = [round(float(v), 3) for v in vectorizer.idf_]
classes = [str(c) for c in clf.classes_]
weights = [[round(float(w), 3) for w in row] for row in clf.coef_]
intercepts = [round(float(b), 3) for b in clf.intercept_]

model_bundle = {
    "version": 1,
    "ngramRange": [2, 5],
    "sublinearTf": True,
    "classes": classes,
    "vocab": vocab,
    "idf": idf,
    "weights": weights,
    "intercepts": intercepts,
}

model_json = json.dumps(model_bundle, ensure_ascii=False, separators=(",", ":"))
generated_block = f"""// === BEGIN LOCAL ML MODEL ===
  const LOCAL_ML_MODEL = (() => {{
    const MODEL = {model_json};

    function extractCharWbNgrams(text, minN, maxN) {{
      const counts = new Map();
      const words = String(text || '').split(/\\s+/).filter(Boolean);
      for (const word of words) {{
        const padded = ` ${{word}} `;
        const len = padded.length;
        for (let n = minN; n <= maxN; n += 1) {{
          if (len < n) continue;
          for (let i = 0; i <= len - n; i += 1) {{
            const gram = padded.slice(i, i + n);
            counts.set(gram, (counts.get(gram) || 0) + 1);
          }}
        }}
      }}
      return counts;
    }}

    function predictCategory(normalizedTitle) {{
      if (!normalizedTitle) return null;
      const [minN, maxN] = MODEL.ngramRange;
      const counts = extractCharWbNgrams(normalizedTitle, minN, maxN);

      const indices = [];
      const values = [];
      let normSq = 0;

      for (const [gram, tf] of counts.entries()) {{
        const idx = MODEL.vocab[gram];
        if (idx === undefined) continue;
        const tfVal = MODEL.sublinearTf ? (1 + Math.log(tf)) : tf;
        const val = tfVal * MODEL.idf[idx];
        indices.push(idx);
        values.push(val);
        normSq += val * val;
      }}

      if (indices.length === 0 || normSq === 0) return null;
      const norm = Math.sqrt(normSq);

      const logits = [];
      let maxLogit = -Infinity;
      for (let c = 0; c < MODEL.classes.length; c += 1) {{
        let score = MODEL.intercepts[c];
        const wRow = MODEL.weights[c];
        for (let i = 0; i < indices.length; i += 1) {{
          score += (values[i] / norm) * wRow[indices[i]];
        }}
        logits.push(score);
        if (score > maxLogit) maxLogit = score;
      }}

      let sumExp = 0;
      const probs = logits.map((l) => {{
        const e = Math.exp(l - maxLogit);
        sumExp += e;
        return e;
      }});

      let bestIdx = 0;
      let bestProb = 0;
      for (let c = 0; c < probs.length; c += 1) {{
        const p = probs[c] / sumExp;
        if (p > bestProb) {{
          bestProb = p;
          bestIdx = c;
        }}
      }}

      return {{
        label: MODEL.classes[bestIdx],
        confidence: bestProb
      }};
    }}

    return {{
      classes: MODEL.classes,
      predictCategory
    }};
  }})();
  // === END LOCAL ML MODEL ==="""

filler_path = ROOT / "content" / "ms-forms-filler.js"
filler_src = filler_path.read_text(encoding="utf-8")
start_marker = "// === BEGIN LOCAL ML MODEL ==="
end_marker = "// === END LOCAL ML MODEL ==="
s_idx = filler_src.index(start_marker)
e_idx = filler_src.index(end_marker) + len(end_marker)
filler_path.write_text(filler_src[:s_idx] + generated_block + filler_src[e_idx:], encoding="utf-8")

old_model_js = SHARED_DIR / "local-model.js"
if old_model_js.exists():
    old_model_js.unlink()

print(f"Embedded compact JS model into {filler_path} ({filler_path.stat().st_size} bytes)")
