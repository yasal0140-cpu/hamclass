import fa from '../locales/fa';

export type ApiFailure = {
  status: number;
  code?: string;
  message: string;
  fieldErrors: Record<string, string>;
  rawMessages: string[];
  email?: string;
};

type ApiErrorBody = {
  statusCode?: number;
  message?: string | string[];
  error?: string;
  code?: string;
  email?: string;
};

const FIELD_LABELS: Record<string, string> = {
  universityId: fa.university,
  courseTitle: fa.adTitle,
  description: 'توضیحات',
  topics: fa.topics,
  city: 'شهر',
  availabilityText: 'ظرفیت زمانی',
  level: 'سطح',
  pricePerHour: fa.pricePerHour,
  deliveryMode: fa.delivery,
  name: fa.fullName,
  email: fa.email,
  username: fa.username,
  password: fa.password,
  major: fa.major,
  biography: fa.biography,
  adultConfirmed: fa.confirmAdult,
  termsAccepted: 'پذیرش شرایط استفاده',
  privacyAccepted: 'پذیرش اطلاعیه حریم خصوصی',
  targetType: fa.reportTargetType,
  targetId: 'شناسه مورد گزارش‌شده',
  category: fa.reportCategory,
  explanation: fa.reportExplanation,
  adId: 'شناسه آگهی',
  startTime: fa.startTime,
  endTime: fa.endTime,
  rating: fa.ratingLabel,
  comment: fa.reviewComment,
  bookingId: 'شناسه درخواست کلاس',
  tutorId: 'شناسه مدرس',
  title: fa.resourceTitle,
  course: fa.resourceCourseLabel,
  type: fa.resourceType,
  price: fa.resourcePrice,
  stock: fa.resourceStock,
  rightsAttested: 'تأیید حقوق محتوا',
  idempotencyKey: 'کلید یکتای سفارش',
  resourceId: 'شناسه منبع',
  resourceOrderId: 'شناسه سفارش منبع',
  providerRef: 'مرجع پرداخت',
  trackingCode: 'کد پیگیری واریز',
  refundAmount: 'مبلغ بازپرداخت',
  ttlMinutes: 'مدت اعتبار لینک دانلود',
  fileId: 'شناسه فایل',
  reason: fa.resourceReasonLabel,
  resolutionNote: 'توضیح رسیدگی',
};

const EXACT_MESSAGES: Record<string, string> = {
  'Invalid credentials': fa.loginFailed,
  'You do not have permission for this action':
    'شما مجوز انجام این اقدام را ندارید.',
  'Recent password confirmation required for this action':
    'برای این اقدام باید گذرواژه خود را دوباره تأیید کنید.',
  'Only the tutor can decline a booking request':
    'فقط مدرس می‌تواند درخواست کلاس را رد کند.',
  'Only the tutor can accept a booking request':
    'فقط مدرس می‌تواند درخواست کلاس را بپذیرد.',
  'Actor is not a booking participant': 'شما در این درخواست کلاس نقش ندارید.',
  'Counter-proposal details are missing': 'جزئیات پیشنهاد متقابل کامل نیست.',
  'Booking state changed unexpectedly':
    'وضعیت درخواست کلاس به‌طور غیرمنتظره تغییر کرد.',
  'You are not a participant in this booking':
    'شما در این درخواست کلاس نقش ندارید.',
  'You can only view your own bookings':
    'فقط می‌توانید درخواست‌های کلاس خودتان را ببینید.',
  'You can only view your own inbox':
    'فقط می‌توانید صندوق درخواست‌های خودتان را ببینید.',
  'Only the learner can review this booking':
    'فقط زبان‌آموز می‌تواند برای این کلاس نظر ثبت کند.',
  'Review must name the booking tutor':
    'نظر باید برای مدرس همین درخواست کلاس ثبت شود.',
  'Disputed bookings cannot be reviewed':
    'برای درخواست‌های دارای اختلاف امکان ثبت نظر وجود ندارد.',
  'Can only review completed bookings':
    'فقط برای کلاس‌های تکمیل‌شده می‌توان نظر ثبت کرد.',
  'Already reviewed this booking': 'برای این کلاس قبلاً نظر ثبت کرده‌اید.',
  'Review not found': 'نظر پیدا نشد.',
  'Only the review author can edit it':
    'فقط نویسنده نظر می‌تواند آن را ویرایش کند.',
  'This review can no longer be edited': 'این نظر دیگر قابل ویرایش نیست.',
  'The seven-day review edit window has passed':
    'مهلت هفت‌روزه ویرایش نظر گذشته است.',
  'Rating must be an integer from 1 to 5':
    'امتیاز باید عدد صحیحی بین ۱ تا ۵ باشد.',
  'New payments are temporarily paused by the platform':
    'پرداخت‌های جدید موقتاً توسط سامانه متوقف شده است.',
  'Payment already processed': 'این پرداخت قبلاً پردازش شده است.',
  'Payment is no longer pending': 'این پرداخت دیگر در انتظار نیست.',
  'Only the learner can submit payment':
    'فقط زبان‌آموز می‌تواند پرداخت این درخواست را ثبت کند.',
  'Booking payment is already submitted':
    'اطلاع واریز این درخواست قبلاً ثبت شده است.',
  'Booking is not awaiting payment':
    'این درخواست کلاس در وضعیت پرداخت‌نشده مناسب نیست.',
  'Another payment is already pending for this booking':
    'برای این درخواست کلاس پرداخت دیگری در انتظار است.',
  'Invalid payment amount split':
    'تقسیم مبلغ پرداخت بین مدرس و سامانه معتبر نیست.',
  'Tracking code is too long': 'کد پیگیری واریز بیش از حد طولانی است.',
  'Payment state changed during submission':
    'وضعیت پرداخت هنگام ثبت تغییر کرد؛ دوباره تلاش کنید.',
  'Only finance can confirm manual card payments':
    'فقط کارشناس مالی می‌تواند پرداخت کارت به کارت را تأیید کند.',
  'Only manual card payments can be confirmed here':
    'این مسیر فقط برای تأیید پرداخت‌های کارت به کارت است.',
  'Only pending manual card payments can be confirmed':
    'فقط پرداخت‌های کارت به کارت در انتظار قابل تأیید هستند.',
  'Booking is not awaiting payment confirmation':
    'این درخواست کلاس در انتظار تأیید پرداخت نیست.',
  'Only finance can reject manual card payments':
    'فقط کارشناس مالی می‌تواند پرداخت کارت به کارت را رد کند.',
  'Rejection reason is too long': 'دلیل رد بیش از حد طولانی است.',
  'Only manual card payments can be rejected here':
    'این مسیر فقط برای رد پرداخت‌های کارت به کارت است.',
  'Only pending manual card payments can be rejected':
    'فقط پرداخت‌های کارت به کارت در انتظار قابل رد هستند.',
  'Payment amounts are calculated server-side and do not match':
    'مبلغ پرداخت با مقدار محاسبه‌شده در سرور مطابقت ندارد.',
  'Provider reference does not match this payment':
    'مرجع پرداخت با این پرداخت مطابقت ندارد.',
  'This payment can only be confirmed by its provider webhook':
    'این پرداخت فقط از طریق درگاه قابل تأیید است.',
  'Payment is not associated with a class booking':
    'این پرداخت به درخواست کلاس متصل نیست.',
  'Only the learner can start payment':
    'فقط زبان‌آموز می‌تواند پرداخت را شروع کند.',
  'Only the payment owner can confirm it':
    'فقط صاحب پرداخت می‌تواند آن را تأیید کند.',
  'Booking state changed during payment':
    'وضعیت درخواست کلاس هنگام پرداخت تغییر کرد.',
  'Booking set is not available': 'این درخواست کلاس در دسترس نیست.',
  'You already have a booking for this ad': fa.alreadyBooked,
  'You cannot book your own ad': fa.cannotBookOwnAd,
  'Only the learner can start payment for this booking':
    'فقط زبان‌آموز می‌تواند برای این درخواست پرداخت را شروع کند.',
  'Only the learner can pay for this booking':
    'فقط زبان‌آموز می‌تواند هزینه این درخواست را پرداخت کند.',
  'Only the tutor can counter-propose':
    'فقط مدرس می‌تواند پیشنهاد متقابل ثبت کند.',
  'Only the learner can accept the counter-proposal':
    'فقط زبان‌آموز می‌تواند پیشنهاد متقابل را بپذیرد.',
  'Only participants can decline the counter-proposal':
    'فقط طرف‌های درخواست کلاس می‌توانند پیشنهاد متقابل را رد کنند.',
  'No active counter-proposal to accept':
    'پیشنهاد متقابل فعالی برای پذیرش وجود ندارد.',
  'No active counter-proposal to decline':
    'پیشنهاد متقابل فعالی برای رد وجود ندارد.',
  'Ad not found or not available for booking':
    'آگهی پیدا نشد یا برای رزرو در دسترس نیست.',
  'Learner not found': 'زبان‌آموز پیدا نشد.',
  'Only the learner can confirm completion':
    'فقط زبان‌آموز می‌تواند تکمیل کلاس را تأیید کند.',
  'Only the tutor can set the session link':
    'فقط مدرس می‌تواند لینک جلسه را ثبت کند.',
  'Booking is no longer pending':
    'این درخواست کلاس دیگر در وضعیت در انتظار نیست.',
  'Tutor already has a booking during the proposed time':
    'مدرس در زمان پیشنهادی کلاس دیگری دارد.',
  'Tutor no longer has availability for the proposed time':
    'مدرس در زمان پیشنهادی دیگر ظرفیت ندارد.',
  'Email not verified': fa.emailNotVerified,
  'Email verification is required': fa.emailNotVerified,
  'Account is not active': fa.accountSuspended,
  'Account is suspended': fa.accountSuspended,
  'Age confirmation is required': fa.ageConfirmationRequired,
  'Too many login attempts': fa.tooManyAttempts,
  'Too many requests. Please try again later.': fa.tooManyAttempts,
  'Only JPEG, PNG, and WebP images are allowed': fa.avatarInvalidType,
  'Avatar file must be smaller than 2 MB': fa.avatarTooLarge,
  'Unable to detect image type': fa.avatarInvalidImage,
  'File type does not match the actual image content': fa.avatarInvalidImage,
  'Invalid image file': fa.avatarInvalidImage,
  'No avatar file provided': fa.avatarMissing,
  'Validation failed (uuid is expected)': 'شناسه درخواست معتبر نیست.',
  'Invalid verification token': fa.verifyInvalidToken,
  'Verification token already used': fa.verifyUsedToken,
  'Verification token expired': fa.verifyExpiredToken,
  'Verification token is no longer valid': fa.verifyExpiredToken,
  'Password confirmation failed': fa.passwordConfirmationFailed,
  'Contact details and off-platform payment prompts are not allowed':
    fa.publicTextBlocked,
  'An approved university is required': fa.approvedUniversityRequired,
  'Choose an approved university': fa.approvedUniversityRequired,
  'Username is unavailable': fa.usernameUnavailable,
  'Username already taken': 'این نام کاربری قبلاً انتخاب شده است.',
  'Username must contain only letters, numbers, underscores, dots, and hyphens':
    'نام کاربری فقط می‌تواند شامل حروف، اعداد، زیرخط، نقطه و خط تیره باشد.',
  'Username must contain only letters, numbers, and underscores':
    'نام کاربری فقط می‌تواند شامل حروف، اعداد و زیرخط باشد.',
  'Name must not be blank': 'نام نمی‌تواند خالی باشد.',
  'Major must not be blank': 'رشته تحصیلی نمی‌تواند فقط فاصله باشد.',
  'University is not active': 'دانشگاه انتخاب‌شده فعال نیست.',
  'You must confirm that you are at least 18': fa.confirmAdult,
  'Terms and Privacy acceptance is required': fa.acceptTermsRequired,
  'Password must be 12 characters with upper, lower, number, and symbol':
    fa.passwordTooShort,
  'City is required for in-person or both delivery modes':
    fa.cityRequiredInPerson,
  'A valid start and end time are required': fa.dateInvalid,
  'End time must be after start time': fa.endAfterStart,
  'Start time must be in the future': fa.startFuture,
  'Tutor already has a booking during this time': fa.tutorBusy,
  'Booking not found': 'درخواست کلاس پیدا نشد.',
  'Ad not found': fa.adNotFound,
  'Reported ad not found': fa.reportTargetNotFound,
  'Reported review not found': fa.reportTargetNotFound,
  'Reported user not found': fa.reportTargetNotFound,
  'Reported resource not found': fa.reportTargetNotFound,
  'Listing is sold out': fa.resourceSoldOut,
  'Buying your own listing is not allowed': fa.cannotBuyOwn,
  'Listing is not available for purchase': fa.resourceUnavailable,
  'Listing is no longer available': fa.resourceUnavailable,
  'Resource not found': 'منبع پیدا نشد.',
  'Only the buyer can start payment': 'فقط خریدار می‌تواند پرداخت را شروع کند.',
  'Only the learner can confirm payment':
    'فقط زبان‌آموز می‌تواند پرداخت را تأیید کند.',
  'Provider reference is required': 'مرجع پرداخت الزامی است.',
  'Payment not found': 'پرداخت پیدا نشد.',
  'Only held payments can be refunded':
    'فقط پرداخت‌های در انتظار آزادسازی قابل بازپرداخت هستند.',
  'Only paid resource orders can be refunded':
    'فقط سفارش‌های پرداخت‌شده قابل بازپرداخت هستند.',
  'This order has not been paid yet': 'این سفارش هنوز پرداخت نشده است.',
  'Only the buyer can download this order':
    'فقط خریدار می‌تواند این سفارش را دانلود کند.',
  'No downloadable files are available': 'فایلی برای دانلود موجود نیست.',
  'A moderation reason is required': 'دلیل مدیریتی الزامی است.',
  'A rejection reason is required': 'دلیل رد الزامی است.',
  'A merge reason is required': 'دلیل ادغام الزامی است.',
  'University not found': 'دانشگاه پیدا نشد.',
  'University already exists': 'این دانشگاه از قبل وجود دارد.',
  'University name or alias already exists':
    'نام دانشگاه یا نام جایگزین از قبل وجود دارد.',
  'Target university is not active': 'دانشگاه مقصد فعال نیست.',
  'Cannot merge a university into itself':
    'امکان ادغام دانشگاه در خودش وجود ندارد.',
  'University suggestion not found': 'پیشنهاد دانشگاه پیدا نشد.',
  'University suggestion is not pending':
    'این پیشنهاد دیگر در انتظار بررسی نیست.',
  'Report not found': 'گزارش پیدا نشد.',
  'Only open reports can be resolved': 'فقط گزارش‌های باز قابل بررسی هستند.',
  'Only open reports can be dismissed': 'فقط گزارش‌های باز قابل رد هستند.',
};

function translateExact(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (/[\u0600-\u06FF]/.test(text)) return text;
  if (EXACT_MESSAGES[text]) return EXACT_MESSAGES[text];
  if (/^Hourly price must be between/i.test(text)) return fa.priceRange;
  if (/^Avatar must be at least/i.test(text)) return fa.avatarTooSmall;
  if (/^Avatar must be at most/i.test(text)) return fa.avatarTooLargeDimensions;
  if (/^Title must be between/i.test(text)) {
    return 'عنوان منبع باید بین ۵ تا ۱۵۰ نویسه باشد.';
  }
  if (/^Course must be between/i.test(text)) {
    return 'نام درس باید بین ۲ تا ۱۲۰ نویسه باشد.';
  }
  if (/^Description must be at most/i.test(text)) {
    return 'توضیحات منبع نباید بیش از ۳۰۰۰ نویسه باشد.';
  }
  if (/^Stock must be/i.test(text)) {
    return 'تعداد موجود باید عدد صحیح نامنفی باشد.';
  }
  if (/^Price must be between/i.test(text)) return fa.priceRange;
  if (/^An idempotency key is required/i.test(text)) {
    return 'کلید یکتای سفارش الزامی است.';
  }
  if (/^Listing cannot be edited/i.test(text)) {
    return 'این منبع در وضعیت فعلی قابل ویرایش نیست.';
  }
  if (/^Forbidden booking transition/i.test(text)) {
    return 'این تغییر وضعیت برای درخواست کلاس مجاز نیست.';
  }
  if (/^Cannot [a-z-]+ an ad in/i.test(text)) {
    return 'این تغییر وضعیت برای آگهی مجاز نیست.';
  }
  if (/^You are not allowed to [a-z-]+ ads/i.test(text)) {
    return 'شما مجوز انجام این اقدام روی آگهی را ندارید.';
  }
  if (/^Cannot [a-z-]+ a resource/i.test(text)) {
    return 'این تغییر وضعیت برای منبع مجاز نیست.';
  }
  return null;
}

function parseFieldMessage(raw: string): {
  field?: string;
  message: string;
} | null {
  if (/^property [A-Za-z0-9_]+ should not exist$/.test(raw.trim())) {
    return { message: fa.invalidRequest };
  }
  const field = raw.trim().split(/\s+/)[0];
  if (!field || !(field in FIELD_LABELS)) return null;
  const label = FIELD_LABELS[field];
  let detail: string = fa.invalidField;
  if (/should not be empty|must be defined/i.test(raw)) {
    detail = fa.fieldRequired;
  } else if (/must be a UUID/i.test(raw)) {
    detail = 'باید شناسه معتبر باشد.';
  } else if (/must be an integer number/i.test(raw)) {
    detail = 'باید عدد صحیح باشد.';
  } else if (/must be a number/i.test(raw)) {
    detail = 'باید عدد باشد.';
  } else if (/must not be less than/i.test(raw)) {
    detail = 'کمتر از حد مجاز است.';
  } else if (/must not be greater than/i.test(raw)) {
    detail = 'بیش از حد مجاز است.';
  } else if (/must be longer than or equal to/i.test(raw)) {
    detail = 'کوتاه‌تر از حد مجاز است.';
  } else if (/must be shorter than or equal to/i.test(raw)) {
    detail = 'طولانی‌تر از حد مجاز است.';
  } else if (/must be one of the following values/i.test(raw)) {
    detail = 'مقدار مجاز انتخاب کنید.';
  } else if (/must be a boolean/i.test(raw)) {
    detail = 'باید درست یا نادرست باشد.';
  } else if (/must be an email/i.test(raw)) {
    detail = fa.invalidEmail;
  } else if (/must match/i.test(raw)) {
    detail = 'قالب مقدار صحیح نیست.';
  }
  return { field, message: `${label}: ${detail}` };
}

export async function parseApiError(
  response: Response,
  fallback: string,
): Promise<ApiFailure> {
  let body: ApiErrorBody | null = null;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = null;
  }

  const rawMessages: string[] = Array.isArray(body?.message)
    ? body.message.filter((item): item is string => typeof item === 'string')
    : typeof body?.message === 'string'
      ? [body.message]
      : [];

  const fieldErrors: Record<string, string> = {};
  const translated: string[] = [];
  for (const raw of rawMessages) {
    const exact = translateExact(raw);
    if (exact) {
      translated.push(exact);
      continue;
    }
    const parsedField = parseFieldMessage(raw);
    if (parsedField?.field) {
      fieldErrors[parsedField.field] = parsedField.message;
      translated.push(parsedField.message);
      continue;
    }
    if (parsedField) translated.push(parsedField.message);
  }

  const allText = rawMessages.join(' ');
  let message: string =
    translated[0] ||
    (response.status === 429
      ? fa.tooManyAttempts
      : response.status >= 500
        ? fa.serverError
        : fallback);

  if (
    body?.code === 'EMAIL_NOT_VERIFIED' ||
    /email not verified|email verification is required/i.test(allText)
  ) {
    message = fa.emailNotVerified;
  } else if (
    body?.code === 'ACCOUNT_SUSPENDED' ||
    /account is (not active|suspended)/i.test(allText)
  ) {
    message = fa.accountSuspended;
  }

  return {
    status: response.status,
    code: typeof body?.code === 'string' ? body.code : undefined,
    message,
    fieldErrors,
    rawMessages,
    email: typeof body?.email === 'string' ? body.email : undefined,
  };
}
