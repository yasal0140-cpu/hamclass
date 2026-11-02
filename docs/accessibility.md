# Accessibility manual checks

Automated checks cover shared UI primitives and critical form-label patterns;
they do not replace testing with a browser, screen reader, or assistive device.

## Keyboard

1. Open `/register`, `/login`, `/search`, `/ad/<id>`, and `/booking?id=<id>`.
2. Use Tab and Shift+Tab only. Confirm focus is visible and follows visual
   reading order; use Enter/Space to activate links, buttons, checkboxes, and
   selects.
3. Submit each form with invalid and valid values. Confirm errors are announced
   and associated with the relevant field. Check the dialog focus if one is
   presented.
4. On `/login?returnTo=%2Fbooking%3Fid%3Ddemo`, sign in with a local demo
   account and confirm the same-origin target is restored. Try an external
   `returnTo` URL and confirm it is rejected.

## Zoom and reflow

1. At 200% and 400% browser zoom, inspect registration, login, search results,
   ad details, booking, and the simulated payment summary.
2. Confirm content reflows without page-level horizontal scrolling, buttons
   remain operable, and labels/errors are not clipped. A data table may scroll
   within its own labeled region.

## Screen reader

1. With NVDA, VoiceOver, or another screen reader, navigate by headings,
   landmarks, links, form controls, and status messages.
2. Confirm each input has a meaningful name, validation errors and loading
   status are announced, and decorative directional icons are ignored.
3. Check mixed Persian/Latin text and digits, table headers, and dialog title.
4. Confirm the page language and direction are Persian (`fa`, RTL).

These manual checks have not been performed as part of this coursework task.
