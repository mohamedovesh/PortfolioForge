
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  clean,
  LISTS,
  SECTIONS,
  TEMPLATES
} = require('../data.js');

test('clean() returns a valid default portfolio', () => {
  const result = clean();

  assert.equal(result.version, 2);
  assert.equal(result.template, 'minimal');
  assert.equal(result.accent, '#2f55d4');
  assert.equal(result.skills, '');
  assert.ok(Array.isArray(result.projects));
});

test('clean() preserves valid portfolio text', () => {
  const result = clean({
    name: 'Test User',
    role: 'Developer',
    about: 'Learning JavaScript'
  });

  assert.equal(result.name, 'Test User');
  assert.equal(result.role, 'Developer');
  assert.equal(result.about, 'Learning JavaScript');
});

test('clean() accepts a valid template', () => {
  const result = clean({ template: 'creative' });

  assert.equal(result.template, 'creative');
});

test('clean() replaces an invalid template', () => {
  const result = clean({ template: 'unknown-template' });

  assert.equal(result.template, 'minimal');
});

test('clean() rejects an invalid accent color', () => {
  const result = clean({ accent: 'not-a-color' });

  assert.equal(result.accent, '#2f55d4');
});

test('clean() filters unknown sections from order', () => {
  const result = clean({
    order: ['about', 'invalid-section', 'skills']
  });

  assert.ok(result.order.includes('about'));
  assert.ok(result.order.includes('skills'));
  assert.ok(!result.order.includes('invalid-section'));
});

test('clean() handles null input safely', () => {
  const result = clean(null);

  assert.equal(result.version, 2);
  assert.equal(result.template, 'minimal');
});

test('clean() migrates old paper theme to minimal', () => {
  assert.equal(clean({ theme: 'paper' }).template, 'minimal');
});

test('clean() migrates old night theme to dark', () => {
  assert.equal(clean({ theme: 'night' }).template, 'dark');
});

test('clean() uses bio when about is empty', () => {
  const result = clean({ bio: 'My biography' });
  assert.equal(result.about, 'My biography');
});

test('clean() removes invalid hidden sections', () => {
  const result = clean({
    hidden: ['about', 'invalid-section']
  });

  assert.deepEqual(result.hidden, ['about']);
});

test('clean() sanitizes project fields', () => {
  const result = clean({
    projects: [{
      title: 'Portfolio App',
      desc: 'A portfolio builder',
      featured: true
    }]
  });

  assert.equal(result.projects[0].title, 'Portfolio App');
  assert.equal(result.projects[0].featured, true);
});


test('clean() removes empty project entries', () => {
  const result = clean({
    projects: [
      null,
      false,
      {
        title: 'Valid Project',
        desc: 'Test project'
      }
    ]
  });

  assert.equal(result.projects.length, 1);
  assert.equal(result.projects[0].title, 'Valid Project');
});

test('clean() removes duplicate section order entries', () => {
  const result = clean({
    order: ['about', 'skills', 'about']
  });

  assert.equal(
    result.order.filter(x => x === 'about').length,
    1
  );
});

test('clean() adds missing sections to the order', () => {
  const result = clean({
    order: ['about']
  });

  for (const section of SECTIONS) {
    assert.ok(result.order.includes(section));
  }
});

test('clean() converts numeric updated values', () => {
  const result = clean({
    updated: '12345'
  });

  assert.equal(result.updated, 12345);
});

test('clean() replaces invalid list data with an empty array', () => {
  const result = clean({
    projects: 'invalid data'
  });

  assert.deepEqual(result.projects, []);
});

test('clean() limits personal text field lengths', () => {
  const result = clean({
    name: 'A'.repeat(150),
    about: 'B'.repeat(6000)
  });

  assert.equal(result.name.length, 100);
  assert.equal(result.about.length, 5000);
});

test('clean() limits legacy bio length', () => {
  const result = clean({
    bio: 'A'.repeat(6000)
  });

  assert.equal(result.about.length, 5000);
});

test('clean() limits the number of projects', () => {
  const result = clean({
    projects: Array.from({ length: 60 }, (_, i) => ({
      title: `Project ${i + 1}`
    }))
  });

  assert.equal(result.projects.length, 50);
});

test('clean() limits the number of experience entries', () => {
  const result = clean({
    experience: Array.from({ length: 40 }, (_, i) => ({
      role: `Role ${i + 1}`
    }))
  });

  assert.equal(result.experience.length, 30);
});

test('clean() limits the number of links', () => {
  const result = clean({
    links: Array.from({ length: 40 }, (_, i) => ({
      label: `Link ${i + 1}`
    }))
  });

  assert.equal(result.links.length, 30);
});
test('clean() preserves a valid email address', () => {
  const result = clean({ email: 'hello@example.com' });
  assert.equal(result.email, 'hello@example.com');
});

test('clean() removes an invalid email address', () => {
  const result = clean({ email: 'invalid-email' });
  assert.equal(result.email, '');
});

test('clean() preserves a valid GitHub username', () => {
  const result = clean({ github: 'octocat' });
  assert.equal(result.github, 'octocat');
});

test('clean() removes an invalid GitHub username', () => {
  const result = clean({ github: 'invalid username!' });
  assert.equal(result.github, '');
});

test('clean() accepts safe project URLs and rejects unsafe ones', () => {
  const result = clean({
    projects: [
      {
        title: 'Safe project',
        demo: 'https://example.com/demo',
        repo: 'javascript:alert(1)'
      }
    ]
  });

  assert.equal(result.projects[0].demo, 'https://example.com/demo');
  assert.equal(result.projects[0].repo, '');
});

test('clean() allows mailto links but rejects unsafe protocols', () => {
  const result = clean({
    links: [
      { label: 'Email', url: 'mailto:hello@example.com' },
      { label: 'Unsafe', url: 'javascript:alert(1)' }
    ]
  });

  assert.equal(result.links[0].url, 'mailto:hello@example.com');
  assert.equal(result.links[1].url, '');
});