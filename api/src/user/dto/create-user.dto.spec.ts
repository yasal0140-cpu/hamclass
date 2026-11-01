import { validate } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

describe('CreateUserDto adult confirmation', () => {
  const validUser = {
    name: 'Student',
    email: 'student@example.com',
    username: 'student1',
    password: 'password123',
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
});
