export type SettingDefault = {
  key: string;
  value: string;
  label: string;
  finance: boolean;
};

export const DEFAULT_SETTINGS: readonly SettingDefault[] = [
  { key: 'commission_rate', value: '12', label: 'Platform commission (%)', finance: true },
  { key: 'currency_display', value: 'toman', label: 'Displayed currency', finance: false },
  { key: 'price_min', value: '1000', label: 'Minimum ad price (IRR)', finance: true },
  { key: 'price_max', value: '10000000', label: 'Maximum ad price (IRR)', finance: true },
  { key: 'booking_expiry_minutes', value: '2880', label: 'Booking request expiry (minutes)', finance: true },
  { key: 'payment_expiry_minutes', value: '30', label: 'Payment expiry (minutes)', finance: true },
  { key: 'reminder_offsets_minutes', value: '1440,60', label: 'Reminder offsets (minutes)', finance: true },
  { key: 'release_delay_hours', value: '48', label: 'Auto-release delay (hours)', finance: true },
  { key: 'checkout_paused', value: 'false', label: 'Pause new checkouts', finance: false },
];

export const FINANCE_SETTING_KEYS = new Set(
  DEFAULT_SETTINGS.filter((setting) => setting.finance).map(
    (setting) => setting.key,
  ),
);

export const SETTING_KEYS = new Set(
  DEFAULT_SETTINGS.map((setting) => setting.key),
);
