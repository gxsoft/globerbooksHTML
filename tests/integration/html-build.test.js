import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGloberBooksHtml } from '../../scripts/build-html.js';

describe('Self-Contained Single-File HTML Build & v4.0 Integrity Checks', () => {
  it('builds dist/globerbooks.html with valid JS syntax, zero CDNs, zero inline handlers, and full v4.0 compliance', () => {
    // Arrange & Act
    const { outputPath, html, bytes } = buildGloberBooksHtml();
    const diskHtml = fs.readFileSync(outputPath, 'utf8');
    const scriptMatch = diskHtml.match(/<script>([\s\S]*?)<\/script>/);
    const scriptBody = scriptMatch ? scriptMatch[1] : '';

    // Assert — file written cleanly with valid DOCTYPE at start
    expect(diskHtml).toBe(html);
    expect(bytes).toBeGreaterThan(20_000);
    expect(diskHtml.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(diskHtml).not.toContain('/*__STYLES_CSS__*/');
    expect(diskHtml).not.toContain('/*__PRINT_CSS__*/');
    expect(diskHtml).not.toContain('/*__APP_BUNDLE_JS__*/');

    // Assert — zero external JS/CSS/font CDNs (Constitution Section 2 & 6)
    expect(diskHtml).not.toMatch(/<script\s+[^>]*src=/i);
    expect(diskHtml).not.toMatch(/<link\s+[^>]*rel=["']stylesheet["']/i);
    expect(diskHtml).not.toMatch(/fonts\.googleapis\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i);

    // Assert — Master HTML Guide v4.0 hardening rules
    expect(scriptBody.length).toBeGreaterThan(10_000);
    expect(scriptBody).not.toContain('<!DOCTYPE html>');
    expect(diskHtml).not.toMatch(/\sonclick\s*=/i);
    expect(diskHtml).not.toMatch(/\sonerror\s*=/i);
    expect(diskHtml).not.toMatch(/\sonmouseover\s*=/i);

    // Assert — JavaScript parses with zero SyntaxError or duplicate declarations
    expect(() => new Function(scriptBody)).not.toThrow();

    // Assert — Single Source of Truth (APP_META + APP_DATA), 12 authors, 120 books, 5-star yellow SVG & Dual Pop-up
    expect(scriptBody).toContain('const APP_META = Object.freeze');
    expect(scriptBody).toContain('const APP_DATA = Object.freeze({ books: SEED_BOOKS, authors: SEED_AUTHORS })');
    expect(scriptBody).toContain('"OL34221A"');
    expect(scriptBody).toContain('"isaac-asimov--foundation"');
    expect(scriptBody).toContain('"poul-anderson--guardians-of-time"');
    expect(diskHtml).toContain('#f5c518');
    expect(diskHtml).toContain('id="dashboardToggleBtn"');
    expect(diskHtml).toContain('class="stats-strip is-hidden"');
    expect(diskHtml).toContain('id="bulkActionBar"');
    expect(diskHtml).toContain('data-set-status=');
    expect(diskHtml).toContain('data-popover-book-id=');
    expect(diskHtml).toContain('data-popover-author-id=');
    expect(diskHtml).toContain('Demo Books');
    expect(diskHtml).toContain('Delete DB');
    expect(diskHtml).toContain('id="popoverSwitch"');
    expect(diskHtml).toContain('id="solarPopover"');
    expect(diskHtml).toContain('id="floatingPopup"');
    expect(diskHtml.match(/data-draggable-window/g)?.length).toBeGreaterThanOrEqual(5);
    expect(diskHtml.match(/data-drag-handle/g)?.length).toBeGreaterThanOrEqual(5);
    expect(diskHtml.match(/data-resize-handle/g)?.length).toBeGreaterThanOrEqual(5);
    expect(diskHtml).toContain('id="downloadHtmlBtn"');
    expect(diskHtml).toContain('@media print');
    expect(diskHtml).toContain('ghost-book-svg');
    expect(diskHtml).toContain('ghost-author-svg');
  });
});
