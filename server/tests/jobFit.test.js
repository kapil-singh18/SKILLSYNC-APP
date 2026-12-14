import { parseEnv } from '../src/config/env.js';
import {
  normalizeAdzunaResult,
  redactAdzunaSecrets,
  stripAdzunaHtml,
  validateHttpsRedirectUrl,
} from '../src/services/jobs/adzunaClient.js';
import { extractJobSkills, scoreJob } from '../src/services/jobs/fit.js';

const CATALOG = [
  { name: 'Java', key: 'java' },
  { name: 'JavaScript', key: 'javascript' },
  { name: 'TypeScript', key: 'typescript' },
  { name: 'Node.js', key: 'nodejs' },
  { name: 'Go', key: 'go' },
  { name: 'MongoDB', key: 'mongodb' },
  { name: 'React', key: 'react' },
  { name: 'C++', key: 'c-plus-plus' },
  { name: 'C#', key: 'c-sharp' },
  { name: '.NET', key: 'net' },
  { name: 'Docker', key: 'docker' },
];

describe('Module 11 deterministic job skill extraction and fit scoring', () => {
  test('extractJobSkills enforces word boundaries and handles special tech punctuation', () => {
    const job = {
      title: 'Senior JavaScript & Node.js Engineer (C++ / .NET / C#)',
      snippet:
        'Work with TypeScript, MongoDB, and Docker in production. Build React interfaces and NodeJS microservices.',
    };

    const skills = extractJobSkills(job, CATALOG);
    const keys = skills.map((s) => s.key);

    expect(keys).toContain('javascript');
    expect(keys).toContain('nodejs');
    expect(keys).toContain('typescript');
    expect(keys).toContain('mongodb');
    expect(keys).toContain('docker');
    expect(keys).toContain('react');
    expect(keys).toContain('c-plus-plus');
    expect(keys).toContain('c-sharp');
    expect(keys).toContain('net');

    // Boundary safety: JavaScript must NOT trigger Java; MongoDB must NOT trigger Go
    expect(keys).not.toContain('java');
    expect(keys).not.toContain('go');

    // Title skills sort ahead of snippet-only skills
    expect(keys.indexOf('javascript')).toBeLessThan(keys.indexOf('docker'));
  });

  test('extractJobSkills caps extracted skills at 20', () => {
    const bigCatalog = Array.from({ length: 30 }, (_, i) => ({
      name: `Skill${i + 1}`,
      key: `skill-${i + 1}`,
    }));
    const job = {
      title: 'Platform Engineer',
      snippet: bigCatalog.map((s) => s.name).join(', '),
    };

    const extracted = extractJobSkills(job, bigCatalog);
    expect(extracted).toHaveLength(20);
  });

  test('scoreJob rewards verified skills (1.0) above profile (0.8) and resume-only (0.6)', () => {
    const job = {
      title: 'Backend Node.js Engineer',
      category: 'IT Jobs',
      snippet: 'Seeking Node.js and MongoDB backend developer.',
    };
    const jobSkills = extractJobSkills(job, CATALOG);

    const verifiedUser = {
      profile: {
        headline: 'Backend Node.js Engineer',
        skills: [
          { name: 'Node.js', key: 'nodejs', level: 'intermediate', verified: true },
          { name: 'MongoDB', key: 'mongodb', level: 'intermediate', verified: true },
        ],
      },
    };
    const profileOnlyUser = {
      profile: {
        headline: 'Backend Node.js Engineer',
        skills: [
          { name: 'Node.js', key: 'nodejs', level: 'intermediate', verified: false },
          { name: 'MongoDB', key: 'mongodb', level: 'intermediate', verified: false },
        ],
      },
    };
    const resumeOnlyUser = {
      profile: {
        headline: 'Backend Node.js Engineer',
        skills: [],
      },
    };
    const resumeAnalysis = {
      experienceLevel: 'mid',
      suggestedRoles: [{ title: 'Backend Node.js Engineer' }],
      detectedSkills: [
        { name: 'Node.js', key: 'nodejs' },
        { name: 'MongoDB', key: 'mongodb' },
      ],
    };

    const verifiedScore = scoreJob(verifiedUser, resumeAnalysis, job, jobSkills);
    const profileScore = scoreJob(profileOnlyUser, resumeAnalysis, job, jobSkills);
    const resumeScore = scoreJob(resumeOnlyUser, resumeAnalysis, job, jobSkills);

    expect(verifiedScore.breakdown.skills).toBe(70);
    expect(profileScore.breakdown.skills).toBe(56);
    expect(resumeScore.breakdown.skills).toBe(42);
    expect(verifiedScore.score).toBeGreaterThan(profileScore.score);
    expect(profileScore.score).toBeGreaterThan(resumeScore.score);
    expect(profileScore.unverifiedMatchedSkills).toHaveLength(2);
    expect(resumeScore.unverifiedMatchedSkills.every((s) => s.inProfile === false)).toBe(
      true,
    );
  });

  test('scoreJob marks confidence low when fewer than 2 skills are recognized', () => {
    const job = {
      title: 'Software Developer',
      category: 'IT Jobs',
      snippet: 'General software engineering responsibilities.',
    };
    const user = {
      profile: {
        headline: 'Software Developer',
        skills: [{ name: 'React', key: 'react', level: 'intermediate', verified: false }],
      },
    };
    const jobSkills = extractJobSkills(job, CATALOG); // 0 skills
    const res = scoreJob(user, null, job, jobSkills);

    expect(res.needsProfile).toBe(false);
    expect(res.confidence).toBe('low');
    expect(Number.isFinite(res.score)).toBe(true);
    expect(res.breakdown.skills).toBe(0);
    expect(res.breakdown.titleRole).toBeGreaterThan(0);
  });

  test('scoreJob returns needsProfile and null score when user has no skills or resume analysis', () => {
    const job = {
      title: 'Full Stack Developer',
      snippet: 'React and TypeScript',
    };
    const jobSkills = extractJobSkills(job, CATALOG);
    const res = scoreJob({ profile: { skills: [] } }, null, job, jobSkills);

    expect(res.score).toBeNull();
    expect(res.needsProfile).toBe(true);
    expect(res.missingSkills.map((s) => s.key)).toEqual(['react', 'typescript']);
  });

  test('Adzuna URL and HTML sanitization helpers enforce https and strip tags safely', () => {
    expect(validateHttpsRedirectUrl('https://www.adzuna.co.uk/jobs/details/123')).toBe(
      'https://www.adzuna.co.uk/jobs/details/123',
    );
    expect(validateHttpsRedirectUrl('http://www.adzuna.co.uk/jobs/details/123')).toBeNull();
    expect(validateHttpsRedirectUrl('javascript:alert(1)')).toBeNull();
    expect(validateHttpsRedirectUrl('data:text/html,hi')).toBeNull();
    expect(validateHttpsRedirectUrl('https://user:pass@example.com/job')).toBeNull();

    expect(stripAdzunaHtml('<strong>React</strong> &amp; Node.js&nbsp;Developer')).toBe(
      'React & Node.js Developer',
    );

    expect(
      normalizeAdzunaResult(
        { id: '1', title: 'Dev', redirect_url: 'http://insecure.example.com' },
        'in',
      ),
    ).toBeNull();

    const valid = normalizeAdzunaResult(
      {
        id: 42,
        title: '<b>Backend Developer</b>',
        description: '<p>Build APIs &amp; microservices</p>',
        redirect_url: 'https://www.adzuna.in/jobs/land/ad/42',
        salary_min: 800000,
        salary_max: 1200000,
        salary_is_predicted: '1',
        company: { display_name: 'Acme Tech' },
        location: { display_name: 'Bengaluru' },
        category: { label: 'IT Jobs' },
      },
      'in',
    );

    expect(valid).toMatchObject({
      externalId: '42',
      country: 'in',
      title: 'Backend Developer',
      snippet: 'Build APIs & microservices',
      currency: '₹',
      salaryMin: 800000,
      salaryMax: 1200000,
      salaryIsPredicted: true,
    });

    expect(
      redactAdzunaSecrets(
        'GET https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=myid&app_key=secretkey',
        'myid',
        'secretkey',
      ),
    ).not.toContain('secretkey');
  });

  test('parseEnv enforces ADZUNA_APP_ID and ADZUNA_APP_KEY in production', () => {
    const baseProd = {
      PORT: '5000',
      NODE_ENV: 'production',
      MONGO_URI: 'mongodb://localhost:27017/skillsync',
      CLIENT_URL: 'https://skillsync.example.com',
      LOG_LEVEL: 'info',
      JWT_SECRET: 'a-very-long-secure-jwt-secret-key-at-least-32-chars',
      EMAIL_PROVIDER: 'brevo',
      BREVO_API_KEY: 'brevo-test-key',
      EMAIL_FROM_ADDRESS: 'noreply@skillsync.app',
      CLOUDINARY_CLOUD_NAME: 'cloud',
      CLOUDINARY_API_KEY: 'ckey',
      CLOUDINARY_API_SECRET: 'csec',
      GEMINI_API_KEY: 'gkey',
    };

    expect(() => parseEnv(baseProd)).toThrow(/ADZUNA_APP_ID/);

    const validProd = parseEnv({
      ...baseProd,
      ADZUNA_APP_ID: 'app-id-123',
      ADZUNA_APP_KEY: 'app-key-456',
    });
    expect(validProd.isAdzunaConfigured).toBe(true);
    expect(validProd.ADZUNA_DEFAULT_COUNTRY).toBe('in');
    expect(validProd.ADZUNA_TIMEOUT_MS).toBe(10000);
  });
});
