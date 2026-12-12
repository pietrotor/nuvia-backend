import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
} from './password.constraints';

describe('password constraints', () => {
  it('accepts the policy used by password forms', () => {
    const password = 'NuevaClave9';

    expect(password.length).toBeGreaterThanOrEqual(PASSWORD_MIN_LENGTH);
    expect(password.length).toBeLessThanOrEqual(PASSWORD_MAX_LENGTH);
    expect(PASSWORD_PATTERN.test(password)).toBe(true);
  });

  it('does not treat whitespace as a symbol', () => {
    expect(PASSWORD_PATTERN.test('NuevaClave ')).toBe(false);
  });
});
