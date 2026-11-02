import { registerDecorator, ValidationOptions } from 'class-validator';
import { containsProhibitedPublicText } from 'shared';

export function IsAllowedPublicText(validationOptions?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isAllowedPublicText',
      target: target.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          return (
            typeof value !== 'string' || !containsProhibitedPublicText(value)
          );
        },
        defaultMessage() {
          return 'Contact details and off-platform payment prompts are not allowed';
        },
      },
    });
  };
}
