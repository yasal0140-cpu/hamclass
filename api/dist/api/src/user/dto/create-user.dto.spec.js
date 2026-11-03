"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const class_validator_1 = require("class-validator");
const create_user_dto_1 = require("./create-user.dto");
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
        const dto = Object.assign(new create_user_dto_1.CreateUserDto(), {
            ...validUser,
            adultConfirmed: false,
        });
        const errors = await (0, class_validator_1.validate)(dto);
        expect(errors.map((error) => error.property)).toContain('adultConfirmed');
    });
    it('accepts registration when adult confirmation is true', async () => {
        const dto = Object.assign(new create_user_dto_1.CreateUserDto(), {
            ...validUser,
            adultConfirmed: true,
        });
        await expect((0, class_validator_1.validate)(dto)).resolves.toHaveLength(0);
    });
    it('requires both policy acceptances and a strong password', async () => {
        const dto = Object.assign(new create_user_dto_1.CreateUserDto(), {
            ...validUser,
            adultConfirmed: true,
            privacyAccepted: false,
            password: 'weak',
        });
        const errors = await (0, class_validator_1.validate)(dto);
        expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(['privacyAccepted', 'password']));
    });
});
//# sourceMappingURL=create-user.dto.spec.js.map