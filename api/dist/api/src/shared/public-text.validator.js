"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IsAllowedPublicText = IsAllowedPublicText;
const class_validator_1 = require("class-validator");
const shared_1 = require("shared");
function IsAllowedPublicText(validationOptions) {
    return (target, propertyName) => {
        (0, class_validator_1.registerDecorator)({
            name: 'isAllowedPublicText',
            target: target.constructor,
            propertyName,
            options: validationOptions,
            validator: {
                validate(value) {
                    return (typeof value !== 'string' || !(0, shared_1.containsProhibitedPublicText)(value));
                },
                defaultMessage() {
                    return 'Contact details and off-platform payment prompts are not allowed';
                },
            },
        });
    };
}
//# sourceMappingURL=public-text.validator.js.map