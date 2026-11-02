import { validate } from 'class-validator';
import { CreateAdDto } from '../ad/dto/create-ad.dto';

describe('public text validation', () => {
  it.each([
    'شماره تماس ۰۹۱۲۳۴۵۶۷۸۹',
    'واتساپ @math_tutor',
    'پرداخت مستقیم انجام بده',
    'tutor@example.com',
  ])(
    'rejects contact details and off-platform instructions: %s',
    async (text) => {
      const dto = Object.assign(new CreateAdDto(), {
        universityId: '4a826e1a-0b59-4c64-a21b-275f70209a14',
        courseTitle: text,
        pricePerHour: 1000,
        deliveryMode: 'online',
      });

      await expect(validate(dto)).resolves.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ property: 'courseTitle' }),
        ]),
      );
    },
  );
});
