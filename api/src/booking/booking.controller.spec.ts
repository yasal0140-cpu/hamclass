import { BadRequestException } from '@nestjs/common';
import BookingController from './booking.controller';

describe('BookingController', () => {
  const service = {
    expireOldBookings: jest.fn().mockResolvedValue({ checked: 0, released: 0 }),
    declineBooking: jest.fn().mockResolvedValue({ id: 'booking-1', status: 'declined' }),
  };
  const controller = new BookingController(service as never);

  it('delegates tutor decline for the authenticated actor', async () => {
    await controller.decline('booking-1', { user: { id: 'tutor-1' } });
    expect(service.declineBooking).toHaveBeenCalledWith('booking-1', 'tutor-1');
  });

  beforeEach(() => jest.clearAllMocks());

  it('uses the 48-hour default', async () => {
    await controller.expireOldBookings(undefined);
    expect(service.expireOldBookings).toHaveBeenCalledWith(48);
  });

  it.each(['0', '-1', 'abc', '1abc', '1.5', '2161'])(
    'rejects an invalid hours value (%s)',
    async (hours) => {
      await expect(controller.expireOldBookings(hours)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(service.expireOldBookings).not.toHaveBeenCalled();
    },
  );
});
