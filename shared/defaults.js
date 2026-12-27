(() => {
  const DEFAULT_RULES = [
    {
      id: 'organization',
      label: 'Company / Dept (ဌာန / အဖွဲ့အစည်း)',
      value: '',
      keywords: 'company name, organization name, company, organization, department, dept, team, school, university, ကုမ္ပဏီ, ကုမ္ပဏီအမည်, ဌာန, အဖွဲ့အစည်း, တက္ကသိုလ်',
      excludes: '',
      mlCategory: 'auto'
    },
    {
      id: 'full_name',
      label: 'Full Name (နာမည် / အမည်)',
      value: '',
      keywords: 'နာမည်, အမည်, full name, your name, applicant name, employee name, student name, name',
      excludes: 'company, organization, department, father, mother, emergency, contact person, manager, supervisor, ကုမ္ပဏီ, ဌာန, အဖ, မိခင်, မိဘ, အရေးပေါ်, မန်နေဂျာ',
      mlCategory: 'auto'
    },
    {
      id: 'phone',
      label: 'Phone Number (ဖုန်း / ဖုန်းနံပါတ်)',
      value: '',
      keywords: 'ဖုန်း, ဖုန်းနံပါတ်, ဆက်သွယ်ရန်ဖုန်း, phone number, phone, mobile, tel, contact number, ph no, viber',
      excludes: 'emergency, အရေးပေါ်',
      mlCategory: 'auto'
    },
    {
      id: 'email',
      label: 'Email (အီးမေးလ်)',
      value: '',
      keywords: 'အီးမေးလ်, မေးလ်, email, e-mail, mail, gmail, work email',
      excludes: '',
      mlCategory: 'auto'
    },
    {
      id: 'nrc_id',
      label: 'NRC / ID (မှတ်ပုံတင် / ဝန်ထမ်းID)',
      value: '',
      keywords: 'မှတ်ပုံတင်, နိုင်ငံသားစိစစ်ရေး, ဝန်ထမ်းနံပါတ်, ကျောင်းသားကတ်, nrc, national id, staff id, employee id, student id, id number',
      excludes: '',
      mlCategory: 'auto'
    },
    {
      id: 'position',
      label: 'Position / Role (ရာထူး / တာဝန်)',
      value: '',
      keywords: 'ရာထူး, တာဝန်, အလုပ်အကိုင်, position, role, job title, designation, occupation',
      excludes: '',
      mlCategory: 'auto'
    },
    {
      id: 'address',
      label: 'Address / City (လိပ်စာ / မြို့နယ်)',
      value: '',
      keywords: 'လိပ်စာ, နေရပ်လိပ်စာ, မြို့နယ်, နေထိုင်ရာ, address, location, city, township, region',
      excludes: 'email, mail, ip',
      mlCategory: 'auto'
    },
    {
      id: 'gender',
      label: 'Gender (ကျား / မ)',
      value: '',
      keywords: 'ကျား/မ, ကျား / မ, ကျား၊မ, လိင်, gender, sex',
      excludes: '',
      mlCategory: 'auto'
    },
    {
      id: 'dob_age',
      label: 'Age / DOB (အသက် / မွေးသက္ကရာဇ်)',
      value: '',
      keywords: 'အသက်, မွေးသက္ကရာဇ်, မွေးနေ့, age, date of birth, dob, birthday',
      excludes: '',
      mlCategory: 'auto'
    }
  ];

  const MYANMAR_SCRIPT_RE = /[\u1000-\u109F]/;

  function inferRuleMlCategory(rule) {
    if (!rule) return null;
    if (rule.mlCategory && rule.mlCategory !== 'auto') {
      return rule.mlCategory === 'none' ? null : rule.mlCategory;
    }

    const id = String(rule.id || '').toLowerCase();
    const text = `${rule.label || ''} ${rule.keywords || ''}`.toLowerCase();
    const val = String(rule.value || '').trim();
    const hasMyanmarVal = MYANMAR_SCRIPT_RE.test(val);

    if (id === 'phone' || /phone|mobile|viber|ဖုန်း/.test(text)) return 'phone';
    if (id === 'email' || /email|e-mail|gmail|အီးမေးလ်|မေးလ်/.test(text)) return 'email';
    if (id === 'nrc_id' || /nrc|national id|staff id|student id|မှတ်ပုံတင်|ဝန်ထမ်းနံပါတ်/.test(text)) return 'nrc_id';
    if (id === 'gender' || /gender|sex|ကျား\/မ|လိင်/.test(text)) return 'gender';
    if (id === 'organization' || /company|organization|department|university|school|ကုမ္ပဏီ|ဌာန|တက္ကသိုလ်/.test(text)) return 'organization';
    if (id === 'position' || /position|role|job title|occupation|ရာထူး|တာဝန်/.test(text)) return 'position';
    if (id === 'address' || /address|township|city|လိပ်စာ|မြို့နယ်/.test(text)) return 'address';

    if (id === 'dob_age' || /date of birth|dob|birthday|မွေးသက္ကရာဇ်|မွေးနေ့|\bage\b|အသက်/.test(text)) {
      if (/\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}/.test(val)) return 'dob';
      if (/^\d{1,3}$/.test(val)) return 'age';
      return /birth|dob|မွေး/.test(text) ? 'dob' : 'age';
    }

    if (/father|အဖေ|ဖခင်|အဘ|အဖ\b/.test(text)) {
      return hasMyanmarVal ? 'father_name_mm' : 'father_name_en';
    }
    if (/mother|အမေ|မိခင်|အမိ/.test(text)) {
      return hasMyanmarVal ? 'mother_name_mm' : 'mother_name_en';
    }
    if (id === 'full_name' || /name|နာမည်|အမည်/.test(text)) {
      return hasMyanmarVal ? 'full_name_mm' : 'full_name_en';
    }

    return null;
  }

  function cloneRules(rules = DEFAULT_RULES) {
    return rules.map((r, idx) => ({
      id: String(r.id || `rule_${idx}`),
      label: String(r.label || ''),
      value: String(r.value || ''),
      keywords: String(r.keywords || ''),
      excludes: String(r.excludes || ''),
      mlCategory: String(r.mlCategory || 'auto')
    }));
  }

  function createDefaultSettings() {
    return {
      version: 2,
      autoFillOnLoad: false,
      overwriteExisting: false,
      useKeywordRules: true,
      useLocalModel: true,
      activeProfileId: 'default',
      profiles: [
        {
          id: 'default',
          name: 'Default Profile',
          rules: cloneRules(DEFAULT_RULES)
        }
      ]
    };
  }

  function normalizeSettings(raw) {
    const fallback = createDefaultSettings();
    if (!raw || typeof raw !== 'object') return fallback;

    if (!Array.isArray(raw.profiles) || raw.profiles.length === 0) {
      const migratedRules = Array.isArray(raw.rules) && raw.rules.length > 0
        ? cloneRules(raw.rules)
        : cloneRules(DEFAULT_RULES);
      return {
        version: 2,
        autoFillOnLoad: Boolean(raw.autoFillOnLoad),
        overwriteExisting: Boolean(raw.overwriteExisting),
        useKeywordRules: raw.useKeywordRules !== false,
        useLocalModel: raw.useLocalModel !== false,
        activeProfileId: 'default',
        profiles: [
          {
            id: 'default',
            name: 'Default Profile',
            rules: migratedRules
          }
        ]
      };
    }

    const profiles = raw.profiles
      .filter((p) => p && typeof p === 'object')
      .map((p, idx) => ({
        id: String(p.id || `profile_${idx + 1}`),
        name: String(p.name || `Profile ${idx + 1}`).trim() || `Profile ${idx + 1}`,
        rules: Array.isArray(p.rules) ? cloneRules(p.rules) : []
      }));

    if (profiles.length === 0) return fallback;

    const activeExists = profiles.some((p) => p.id === raw.activeProfileId);
    return {
      version: 2,
      autoFillOnLoad: Boolean(raw.autoFillOnLoad),
      overwriteExisting: Boolean(raw.overwriteExisting),
      useKeywordRules: raw.useKeywordRules !== false,
      useLocalModel: raw.useLocalModel !== false,
      activeProfileId: activeExists ? raw.activeProfileId : profiles[0].id,
      profiles
    };
  }

  function getActiveProfile(settings) {
    if (settings && Array.isArray(settings.profiles) && settings.profiles.length > 0) {
      return (
        settings.profiles.find((p) => p.id === settings.activeProfileId) ||
        settings.profiles[0]
      );
    }
    const normalized = normalizeSettings(settings);
    return (
      normalized.profiles.find((p) => p.id === normalized.activeProfileId) ||
      normalized.profiles[0]
    );
  }

  globalThis.MS_FORMS_DEFAULTS = {
    DEFAULT_RULES,
    DEFAULT_SETTINGS: createDefaultSettings(),
    inferRuleMlCategory,
    cloneRules,
    createDefaultSettings,
    normalizeSettings,
    getActiveProfile
  };
})();
