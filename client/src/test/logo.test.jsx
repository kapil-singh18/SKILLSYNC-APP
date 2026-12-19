import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Logo } from '../components/layout/Logo';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_ROOT = path.resolve(__dirname, '../..');

describe('SkillSync Logo & Brand Assets', () => {
  it('renders inline, stacked, and mark variants with accessible role and label', () => {
    const { rerender } = render(<Logo variant="inline" size="md" />);
    let el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-variant')).toBe('inline');
    expect(el.textContent).toContain('SkillSync');

    rerender(<Logo variant="stacked" size="lg" />);
    el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-variant')).toBe('stacked');
    expect(el.textContent).toContain('SkillSync');

    rerender(<Logo variant="mark" size="sm" />);
    el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-variant')).toBe('mark');
    expect(el.textContent).toBe('');
  });

  it('automatically switches to the simplified 5-arc mark below 32px', () => {
    const { rerender, container } = render(<Logo variant="mark" size="sm" />);
    let el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-simplified')).toBe('true');
    expect(container.querySelectorAll('svg path').length).toBe(5);

    rerender(<Logo variant="mark" size="md" />);
    el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-simplified')).toBe('false');
    expect(container.querySelectorAll('svg path').length).toBe(10);

    rerender(<Logo variant="inline" markSize={20} />);
    el = screen.getByRole('img', { name: 'SkillSync' });
    expect(el.getAttribute('data-logo-simplified')).toBe('true');
  });

  it('uses no gradients or external image/href references inside the SVG mark', () => {
    const { container } = render(<Logo variant="inline" size="lg" />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg.querySelector('linearGradient')).toBeNull();
    expect(svg.querySelector('radialGradient')).toBeNull();
    expect(svg.querySelector('image')).toBeNull();
    expect(svg.querySelector('[href]')).toBeNull();
    expect(svg.querySelector('[xlink\\:href]')).toBeNull();
  });

  it('keeps Logo.jsx free of raw hex colors and aligns favicon/theme-color with tokens.css', () => {
    const tokensCss = fs.readFileSync(
      path.join(CLIENT_ROOT, 'src/styles/tokens.css'),
      'utf8',
    );
    const logoSrc = fs.readFileSync(
      path.join(CLIENT_ROOT, 'src/components/layout/Logo.jsx'),
      'utf8',
    );
    expect(/#[0-9a-fA-F]{3,8}\b/.test(logoSrc)).toBe(false);

    const tokenHexes = new Set(
      (tokensCss.match(/#[0-9a-fA-F]{3,8}\b/g) || []).map((h) => h.toLowerCase()),
    );

    const faviconSvg = fs.readFileSync(
      path.join(CLIENT_ROOT, 'public/favicon.svg'),
      'utf8',
    );
    const faviconHexes = (faviconSvg.match(/#[0-9a-fA-F]{3,8}\b/g) || []).map((h) =>
      h.toLowerCase(),
    );
    expect(faviconHexes.length).toBeGreaterThan(0);
    for (const hex of faviconHexes) {
      expect(tokenHexes.has(hex)).toBe(true);
    }

    const indexHtml = fs.readFileSync(
      path.join(CLIENT_ROOT, 'index.html'),
      'utf8',
    );
    const themeColorMatches = [
      ...indexHtml.matchAll(/name="theme-color"\s+content="(#[0-9a-fA-F]{3,8})"/g),
    ].map((m) => m[1].toLowerCase());
    expect(themeColorMatches.length).toBeGreaterThanOrEqual(2);
    for (const hex of themeColorMatches) {
      expect(tokenHexes.has(hex)).toBe(true);
    }
  });
});
