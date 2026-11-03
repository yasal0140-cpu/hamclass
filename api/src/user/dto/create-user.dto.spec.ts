import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

describe('CreateUserDto adult confirmation', () => {
  const validUser = {
    name: 'Student',
    email: 'student@example.com',
    username: 'student1',
    password: 'StrongPassword123!',
    termsAccepted: true,
    privacyAccepted: true,
  };

  it('requires explicit confirmation that the user is at least 18', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      ...validUser,
      adultConfirmed: false,
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toContain('adultConfirmed');
  });

  it('accepts registration when adult confirmation is true', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      ...validUser,
      adultConfirmed: true,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('requires both policy acceptances and a strong password', async () => {
    const dto = Object.assign(new CreateUserDto(), {
      ...validUser,
      adultConfirmed: true,
      privacyAccepted: false,
      password: 'weak',
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['privacyAccepted', 'password']),
    );
  });
});
