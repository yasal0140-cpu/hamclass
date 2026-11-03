"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const class_validator_1 = require("class-validator");
const create_ad_dto_1 = require("../ad/dto/create-ad.dto");
describe('public text validation', () => {
    it.each([
        'شماره تماس ۰۹۱۲۳۴۵۶۷۸۹',
        'واتساپ @math_tutor',
        'پرداخت مستقیم انجام بده',
        'tutor@example.com',
    ])('rejects contact details and off-platform instructions: %s', async (text) => {
        const dto = Object.assign(new create_ad_dto_1.CreateAdDto(), {
            universityId: '4a826e1a-0b59-4c64-a21b-275f70209a14',
            courseTitle: text,
            pricePerHour: 1000,
            deliveryMode: 'online',
        });
        await expect((0, class_validator_1.validate)(dto)).resolves.toEqual(expect.arrayContaining([
            expect.objectContaining({ property: 'courseTitle' }),
        ]));
    });
});
//# sourceMappingURL=public-text.validator.spec.js.map