import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import 'jest-axe/extend-expect';
import {
  AccessibleDataTable,
  AccessibleDialog,
  BidiText,
  DirectionalIcon,
  TruncatedText,
} from './AccessibilityPrimitives';

describe('accessible RTL primitives', () => {
  it('keeps bidi text isolated and Persian/Latin digits legible', () => {
    render(<BidiText>شماره ۱۲۳ و کد 456</BidiText>);
    expect(screen.getByText(/شماره/)).toHaveAttribute('dir', 'auto');
    expect(screen.getByText(/شماره/)).toHaveTextContent('۱۲۳');
    expect(screen.getByText(/شماره/)).toHaveTextContent('456');
  });

  it('provides an RTL-aware directional icon without a spoken name', () => {
    const { container } = render(<DirectionalIcon>←</DirectionalIcon>);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstChild).toHaveClass('directional-icon');
  });

  it('labels responsive tables and uses column headers', () => {
    render(
      <AccessibleDataTable
        caption="وضعیت درخواست‌ها"
        headers={['درس', 'وضعیت']}
        rows={[['ریاضی', 'در انتظار']]}
      />,
    );
    expect(
      screen.getByRole('table', { name: 'وضعیت درخواست‌ها' }),
    ).toBeVisible();
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
  });

  it('names a modal dialog, truncates long text accessibly, and keeps focus order', () => {
    render(
      <>
        <button>باز کردن</button>
        <AccessibleDialog title="تأیید درخواست">
          <button>تأیید</button>
          <button>انصراف</button>
        </AccessibleDialog>
        <TruncatedText>متن بلند برای نمایش کوتاه و دسترسی کامل</TruncatedText>
      </>,
    );

    expect(screen.getByRole('dialog', { name: 'تأیید درخواست' })).toBeVisible();
    expect(screen.getByRole('dialog')).toHaveFocus();
    expect(screen.getByText(/متن بلند/)).toHaveAttribute(
      'title',
      'متن بلند برای نمایش کوتاه و دسترسی کامل',
    );
    const tabbable = screen.getAllByRole('button');
    expect(tabbable.map((element) => element.textContent)).toEqual([
      'باز کردن',
      'تأیید',
      'انصراف',
    ]);
  });

  it('has no basic axe violations', async () => {
    const { container } = render(
      <main>
        <h1>نتیجه جست‌وجو</h1>
        <label htmlFor="course">نام درس</label>
        <input id="course" />
        <button>جست‌وجو</button>
      </main>,
    );
    expect((await axe(container)).violations).toHaveLength(0);
  });
});
