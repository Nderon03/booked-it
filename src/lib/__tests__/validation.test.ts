import { emailProblem, friendlyAuthError, passwordProblem, passwordStrength, usernameProblem } from '../validation';

describe('sign-up rules', () => {
  it('usernames match the database rule', () => {
    expect(usernameProblem('ab')).toMatch(/3/);
    expect(usernameProblem('has space')).toMatch(/Letters/);
    expect(usernameProblem('a'.repeat(21))).toMatch(/20/);
    expect(usernameProblem('the_champ_99')).toBeNull();
  });
  it('emails and passwords', () => {
    expect(emailProblem('me@example.com')).toBeNull();
    expect(emailProblem('me@example')).not.toBeNull();
    expect(passwordProblem('short1')).toMatch(/8/);
    expect(passwordProblem('longpassword')).toMatch(/number/);
    expect(passwordProblem('longpass1')).toBeNull();
    expect(passwordStrength('Longer-Pass1')).toBe(4);
  });
  it('auth errors read like English', () => {
    expect(friendlyAuthError({ message: 'Invalid login credentials' })).toMatch(/don’t match/);
    expect(friendlyAuthError({ message: 'User already registered' })).toMatch(/Sign in instead/);
    expect(friendlyAuthError({ message: 'Email not confirmed' })).toMatch(/Confirm your email/);
  });
});
