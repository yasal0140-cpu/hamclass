import { containsResourceProhibitedText } from 'shared';

describe('resource prohibited text filter', () => {
  it('blocks resource-specific piracy terms in English and Persian', () => {
    expect(containsResourceProhibitedText('Scanned textbook PDF, high quality')).toBe(true);
    expect(containsResourceProhibitedText('pirated copy of the full book')).toBe(true);
    expect(containsResourceProhibitedText('کتاب اسکن شده با کیفیت بالا')).toBe(true);
    expect(containsResourceProhibitedText('فایل اسکن کتاب درسی')).toBe(true);
    expect(containsResourceProhibitedText('کپی کتاب برای دوستان')).toBe(true);
  });

  it('blocks leaked exam content and answer keys', () => {
    expect(containsResourceProhibitedText('leaked exam questions 1404')).toBe(true);
    expect(containsResourceProhibitedText('آزمون لو رفته ترم پیش')).toBe(true);
    expect(containsResourceProhibitedText('امتحان لورفته')).toBe(true);
    expect(containsResourceProhibitedText('answer key for midterm')).toBe(true);
    expect(containsResourceProhibitedText('پاسخنامه نهایی')).toBe(true);
    expect(containsResourceProhibitedText('کلید آزمون').valueOf()).toBe(true);
    expect(containsResourceProhibitedText('test bank with answers')).toBe(true);
  });

  it('blocks malware/cracked software and personal-data documents', () => {
    expect(containsResourceProhibitedText('cracked full version installer')).toBe(true);
    expect(containsResourceProhibitedText('کرک شده')).toBe(true);
    expect(containsResourceProhibitedText('torrent download link')).toBe(true);
    expect(containsResourceProhibitedText('کد ملی و شناسنامه اسکن‌شده')).toBe(true);
    expect(containsResourceProhibitedText('national id card scan')).toBe(true);
  });

  it('blocks deceptive official-endorsement claims', () => {
    expect(containsResourceProhibitedText('officially university approved notes')).toBe(true);
    expect(containsResourceProhibitedText('مجزوه تأیید شده توسط دانشگاه')).toBe(true);
    expect(containsResourceProhibitedText('رسمی دانشگاه تهران')).toBe(true);
  });

  it('still blocks the base contact-info and off-platform payment terms', () => {
    expect(containsResourceProhibitedText('تماس با من 09121234567')).toBe(true);
    expect(containsResourceProhibitedText('email me at a@b.com')).toBe(true);
    expect(containsResourceProhibitedText('کارت به کارت واریز کنید')).toBe(true);
    expect(containsResourceProhibitedText('my telegram @myhandler')).toBe(true);
  });

  it('allows legitimate original/rights-cleared descriptions', () => {
    expect(containsResourceProhibitedText('جزوه دست‌نویس خودم از درس حسابان ۲')).toBe(false);
    expect(containsResourceProhibitedText('My own hand-written summary of chapter 3')).toBe(false);
    expect(containsResourceProhibitedText('نمودارهای ترسیم‌شده توسط خودم برای مکانیک')).toBe(false);
    expect(containsResourceProhibitedText('original diagrams I drew for the lab report')).toBe(false);
  });
});
