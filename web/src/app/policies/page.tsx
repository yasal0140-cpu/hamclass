import Link from 'next/link';

const policies = [
  {
    id: 'terms-of-use',
    title: 'Terms of Use',
    paragraphs: [
      'This site is a university course-project demo. Use it respectfully and provide accurate information. Do not use it to arrange real payments or represent the demo as a production service.',
      'Accounts are for people who confirm they are at least 18 years old. You are responsible for activity performed through your account.',
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy',
    paragraphs: [
      'The demo stores account and course-project data in its configured development database. Do not submit passwords used elsewhere, payment details, government identifiers, or other sensitive information.',
      'This short notice is for the class demo and is not a production privacy notice or a promise about production retention or deletion.',
    ],
  },
  {
    id: 'content',
    title: 'Content',
    paragraphs: [
      'Post respectful, relevant tutoring content. Do not post personal contact details, illegal or harmful material, private information, or content you do not have permission to share.',
      'The project administrator may hide demo content that violates these rules.',
    ],
  },
  {
    id: 'refunds-and-disputes',
    title: 'Refunds and disputes',
    paragraphs: [
      'Checkout and payment records in this coursework demo are simulated. No real payment is collected, held, refunded, or paid out.',
      'Any displayed booking or payment state exists only for demonstrating the software workflow and does not create a real financial transaction.',
    ],
  },
  {
    id: 'seller-rules',
    title: 'Seller rules',
    paragraphs: [
      'Only list original or otherwise rights-cleared digital study materials in the demo. Do not list physical goods, copied textbooks, leaked exams, or unauthorized answer keys.',
      'The demo does not process real sales or deliver paid files.',
    ],
  },
  {
    id: 'copyright-takedown',
    title: 'Copyright takedown',
    paragraphs: [
      'If you believe demo content infringes your rights, contact the course project team with the page or listing reference and a short explanation. Do not include sensitive personal information.',
      'The team can hide the referenced demo content while reviewing the report. This coursework process is not a formal legal notice-and-takedown service.',
    ],
  },
];

export default function PoliciesPage() {
  return (
    <main className="min-h-screen bg-background p-4">
      <article className="mx-auto max-w-3xl space-y-8 py-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-bold">Course Project Policies</h1>
          <p>
            Informational rules for this classroom demo only. They are not legal
            advice or legally reviewed policies.
          </p>
          <Link className="text-primary underline" href="/register">
            Create an account
          </Link>
        </header>
        {policies.map((policy) => (
          <section
            aria-labelledby={policy.id}
            className="space-y-2"
            key={policy.id}
          >
            <h2 className="text-xl font-semibold" id={policy.id}>
              {policy.title}
            </h2>
            {policy.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </article>
    </main>
  );
}
