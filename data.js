
(function (root, factory) {
  const api = factory();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  root.PortfolioForgeData = api;
})(globalThis, function () {
  const LISTS = {
    experience: ['role', 'company', 'period', 'desc'],
    education: ['degree', 'school', 'period', 'desc'],
    projects: ['title', 'desc', 'tech', 'category', 'demo', 'repo', 'image', 'featured'],
    certifications: ['title', 'issuer', 'year'],
    achievements: ['title', 'desc'],
    links: ['label', 'url']
  };

  const SECTIONS = [
    'about',
    'skills',
    'experience',
    'education',
    'projects',
    'certifications',
    'achievements',
    'links',
    'contact'
  ];

  const TEXT = [
    'name',
    'role',
    'location',
    'about',
    'skills',
    'email',
    'phone',
    'github',
    'avatar',
    'font'
  ];

  const TEMPLATES = {
    minimal: 'Minimal Professional',
    developer: 'Modern Developer',
    creative: 'Creative Designer',
    corporate: 'Corporate Professional',
    dark: 'Dark Developer',
    editorial: 'Editorial Portfolio'
  };

  function clean(d = {}) {
    d = d || {};

    const s = { version: 2 };

    TEXT.forEach(k => {
      s[k] = String(d[k] ?? '');
    });

    s.about ||= String(d.bio ?? '');

    const old = {
      paper: 'minimal',
      night: 'dark',
      poster: 'creative'
    }[d.theme];

    s.template = TEMPLATES[d.template]
      ? d.template
      : old || 'minimal';

    s.accent = /^#[0-9a-f]{6}$/i.test(d.accent)
      ? d.accent
      : '#2f55d4';

    for (const [k, fields] of Object.entries(LISTS)) {
      s[k] = (Array.isArray(d[k]) ? d[k] : [])
        .filter(Boolean)
        .map(x =>
          Object.fromEntries(
            fields.map(f => [
              f,
              f === 'featured'
                ? !!x[f]
                : String(x[f] ?? (f === 'repo' ? x.link ?? '' : ''))
            ])
          )
        );
    }

    const order = Array.isArray(d.order)
      ? d.order.filter(x => SECTIONS.includes(x))
      : [];

    s.order = [...new Set([...order, ...SECTIONS])];

    s.hidden = Array.isArray(d.hidden)
      ? d.hidden.filter(x => SECTIONS.includes(x))
      : [];

    s.updated = +d.updated || 0;

    return s;
  }

  return {
    clean,
    LISTS,
    SECTIONS,
    TEXT,
    TEMPLATES
  };
});
