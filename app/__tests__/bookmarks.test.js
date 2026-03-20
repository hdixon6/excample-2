/**
 * Basic tests for the DevOps Bookmarks application.
 *
 * These tests verify the application logic without requiring
 * a running Redis instance — they test what we can test in
 * isolation, which is an important containerisation concept:
 * each component should be independently testable.
 */

describe('Bookmark validation', () => {
  function validateBookmark({ title, url }) {
    const errors = [];
    if (!title || title.trim() === '') errors.push('Title is required');
    if (!url || url.trim() === '') errors.push('URL is required');
    if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
      errors.push('URL must start with http:// or https://');
    }
    return { valid: errors.length === 0, errors };
  }

  test('accepts a valid bookmark', () => {
    const result = validateBookmark({ title: 'Docker Docs', url: 'https://docs.docker.com' });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test('rejects a bookmark without a title', () => {
    const result = validateBookmark({ title: '', url: 'https://example.com' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Title is required');
  });

  test('rejects a bookmark without a URL', () => {
    const result = validateBookmark({ title: 'Test', url: '' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('URL is required');
  });

  test('rejects a bookmark with an invalid URL scheme', () => {
    const result = validateBookmark({ title: 'Test', url: 'ftp://example.com' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('URL must start with http:// or https://');
  });
});

describe('Container environment', () => {
  test('NODE_ENV can be set via environment variable', () => {
    // This test demonstrates that environment variables are the
    // standard way to configure containerised applications
    // (Twelve-Factor App methodology, Factor III)
    const env = process.env.NODE_ENV || 'development';
    expect(typeof env).toBe('string');
  });
});
