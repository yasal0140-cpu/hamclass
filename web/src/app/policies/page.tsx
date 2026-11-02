import Link from 'next/link';
import fa from '../../locales/fa';

const policies = [
  { id: 'terms', title: fa.termsTitle, body: fa.termsCopy },
  { id: 'privacy', title: fa.privacyTitle, body: fa.privacyCopy },
  { id: 'content', title: fa.contentTitle, body: fa.contentCopy },
  { id: 'payments', title: fa.paymentTitle, body: fa.paymentCopy },
  { id: 'seller', title: fa.sellerTitle, body: fa.sellerCopy },
  { id: 'rights', title: fa.rightsTitle, body: fa.rightsCopy },
];

export default function PoliciesPage() {
  return (
    <main className="min-h-screen bg-background p-4">
      <article className="mx-auto max-w-3xl space-y-8 py-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-bold">{fa.policyTitle}</h1>
          <p>{fa.policyNotice}</p>
          <Link className="text-primary underline" href="/register">
            {fa.createAccount}
          </Link>
        </header>
        {policies.map(({ id, title, body }) => (
          <section aria-labelledby={id} className="space-y-2" key={id}>
            <h2 className="text-xl font-semibold" id={id}>
              {title}
            </h2>
            <p>{body}</p>
          </section>
        ))}
        <section className="space-y-2" aria-label={fa.materialRights}>
          <p>{fa.commission}</p>
          <p>{fa.paymentVerification}</p>
          <p>{fa.release}</p>
          <p>{fa.cancellation}</p>
          <p>{fa.dispute}</p>
          <p>{fa.reportHelp}</p>
          <p>{fa.materialRights}</p>
          <p>{fa.informationalOnly}</p>
        </section>
      </article>
    </main>
  );
}
