import {
  assessResumeLength,
  computeAtsChecks,
  countWords,
  hasContactInfoInText,
  hasEducationHeading,
  hasExperienceOrProjectsHeading,
  hasQuantifiedAchievementsInText,
  hasSkillsSectionHeading,
} from '../src/utils/atsChecks.js';
import { redactResumeText } from '../src/services/resume/analysisService.js';
import {
  hashNormalizedText,
  normalizeResumeText,
} from '../src/services/resume/parserService.js';

describe('Module 10: Deterministic ATS Checks & Resume Text Utilities', () => {
  describe('countWords & assessResumeLength', () => {
    test('counts words accurately and classifies length bands', () => {
      expect(countWords('')).toBe(0);
      expect(countWords('   \n  ')).toBe(0);
      expect(countWords('one two   three\nfour')).toBe(4);

      expect(assessResumeLength(0)).toBe('too_short');
      expect(assessResumeLength(149)).toBe('too_short');
      expect(assessResumeLength(150)).toBe('good');
      expect(assessResumeLength(550)).toBe('good');
      expect(assessResumeLength(1000)).toBe('good');
      expect(assessResumeLength(1001)).toBe('too_long');
    });
  });

  describe('hasContactInfoInText', () => {
    test('detects email, phone, or profile URLs and rejects missing contact info', () => {
      expect(hasContactInfoInText('Contact: jane.doe@example.com')).toBe(true);
      expect(hasContactInfoInText('Phone: (415) 555-0192')).toBe(true);
      expect(hasContactInfoInText('Tel: +1 415-555-0192')).toBe(true);
      expect(hasContactInfoInText('Portfolio: https://janedoe.dev')).toBe(true);
      expect(hasContactInfoInText('github.com/janedoe')).toBe(true);
      expect(
        hasContactInfoInText(
          'Software engineer specializing in React and distributed systems.',
        ),
      ).toBe(false);
    });
  });

  describe('Section heading detectors', () => {
    test('detects skills headings with optional bullets or colons', () => {
      expect(hasSkillsSectionHeading('Technical Skills\nTypeScript, Node.js')).toBe(true);
      expect(hasSkillsSectionHeading('## Skills & Tools:\nReact, Docker')).toBe(true);
      expect(hasSkillsSectionHeading('Core Competencies\nAPI Design')).toBe(true);
      expect(hasSkillsSectionHeading('Used React and Node.js at work.')).toBe(false);
    });

    test('detects education headings', () => {
      expect(hasEducationHeading('Education\nB.S. Computer Science')).toBe(true);
      expect(hasEducationHeading('- Academic Background:\nUniversity of Waterloo')).toBe(true);
      expect(hasEducationHeading('Experience\nBackend Developer')).toBe(false);
    });

    test('detects experience and projects headings', () => {
      expect(hasExperienceOrProjectsHeading('Work Experience\nAcme Corp')).toBe(true);
      expect(hasExperienceOrProjectsHeading('Selected Projects:\nSkillSync')).toBe(true);
      expect(hasExperienceOrProjectsHeading('Internships\nCloud Team')).toBe(true);
      expect(hasExperienceOrProjectsHeading('Education\nMIT')).toBe(false);
    });
  });

  describe('hasQuantifiedAchievementsInText', () => {
    test('matches action verbs paired with metrics in the same clause', () => {
      expect(
        hasQuantifiedAchievementsInText(
          'Reduced API p95 latency by 42% across 12 microservices.',
        ),
      ).toBe(true);
      expect(
        hasQuantifiedAchievementsInText(
          'Built real-time notification pipeline serving 25k+ users.',
        ),
      ).toBe(true);
      expect(
        hasQuantifiedAchievementsInText(
          'Saved $18,000 annually by migrating batch jobs to worker queues.',
        ),
      ).toBe(true);
    });

    test('does not false-positive on graduation years or plain phone numbers', () => {
      expect(
        hasQuantifiedAchievementsInText(
          'B.S. Computer Science, Graduated 2022.\nPhone: 415-555-0192',
        ),
      ).toBe(false);
      expect(
        hasQuantifiedAchievementsInText(
          'Developed internal tools and collaborated across product squads.',
        ),
      ).toBe(false);
    });
  });

  describe('computeAtsChecks integration', () => {
    test('returns all 6 deterministic checks for a complete resume', () => {
      const filler = Array.from({ length: 160 }, (_, idx) => `word${idx}`).join(' ');
      const resumeText = [
        'Alex Chen',
        'alex.chen@example.com | github.com/alexchen',
        '',
        'Work Experience',
        'Improved checkout conversion by 18% and reduced build times by 35%.',
        '',
        'Technical Skills',
        'TypeScript, React, Node.js, PostgreSQL',
        '',
        'Education',
        'B.S. Software Engineering',
        filler,
      ].join('\n');

      expect(computeAtsChecks(resumeText)).toEqual({
        hasContactInfo: true,
        hasSkillsSection: true,
        hasEducation: true,
        hasExperienceOrProjects: true,
        lengthAssessment: 'good',
        hasQuantifiedAchievements: true,
      });
    });

    test('flags missing sections and short length cleanly', () => {
      expect(computeAtsChecks('Minimal text without headings.')).toEqual({
        hasContactInfo: false,
        hasSkillsSection: false,
        hasEducation: false,
        hasExperienceOrProjects: false,
        lengthAssessment: 'too_short',
        hasQuantifiedAchievements: false,
      });
    });
  });

  describe('normalizeResumeText, hashNormalizedText & redactResumeText', () => {
    test('normalizes whitespace while preserving line structure and produces stable SHA-256 hashes', () => {
      const a = normalizeResumeText('  Skills \r\n\r\n\r\n  Node.js   React \t\t ');
      const b = normalizeResumeText('Skills\n\nNode.js React');
      expect(a).toBe('Skills\n\nNode.js React');
      expect(hashNormalizedText(a)).toBe(hashNormalizedText(b));
      expect(hashNormalizedText(a)).toMatch(/^[a-f0-9]{64}$/);
    });

    test('redacts emails, phones, URLs, and street addresses before AI analysis', () => {
      const input = [
        'Candidate Profile',
        'Email: private.person@company.org',
        'Phone: +1 (415) 555-0199 or 415-555-0144',
        'Web: https://portfolio.example.com and linkedin.com/in/private-person',
        '742 Evergreen Terrace, Springfield',
        'Address: P.O. Box 1234',
        'Built Node.js APIs with MongoDB and Docker.',
      ].join('\n');

      const redacted = redactResumeText(input);
      expect(redacted).not.toContain('private.person@company.org');
      expect(redacted).not.toContain('555-0199');
      expect(redacted).not.toContain('555-0144');
      expect(redacted).not.toContain('https://portfolio.example.com');
      expect(redacted).not.toContain('linkedin.com/in/private-person');
      expect(redacted).not.toContain('742 Evergreen Terrace');
      expect(redacted).not.toContain('P.O. Box 1234');
      expect(redacted).toContain('[EMAIL]');
      expect(redacted).toContain('[PHONE]');
      expect(redacted).toContain('[URL]');
      expect(redacted).toContain('[ADDRESS]');
      expect(redacted).toContain('Built Node.js APIs with MongoDB and Docker.');
    });
  });
});
