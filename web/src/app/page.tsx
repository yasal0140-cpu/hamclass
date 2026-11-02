import Link from 'next/link';
import fa from '../locales/fa';

export default function Home() {
  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-6 text-3xl font-bold">{fa.appName}</h1>
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-medium">{fa.welcome}</h2>
            <p className="text-muted-foreground">{fa.homeIntro}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Link
              href="/search"
              className="rounded-lg bg-primary p-4 text-primary-foreground hover:opacity-90"
            >
              <h3 className="mb-1 text-lg font-medium">{fa.search}</h3>
              <p className="text-sm">{fa.browseTutors}</p>
            </Link>
            <Link
              href="/ad/create"
              className="rounded-lg bg-secondary p-4 text-secondary-foreground hover:opacity-90"
            >
              <h3 className="mb-1 text-lg font-medium">{fa.postAd}</h3>
              <p className="text-sm">{fa.shareExpertise}</p>
            </Link>
          </div>
          <Link
            href="/profile/settings"
            className="inline-flex text-sm text-primary hover:underline"
          >
            {fa.editProfile}
          </Link>
          <section className="mt-6 border-t pt-6">
            <h2 className="text-base font-medium">{fa.features}</h2>
            <ul className="list-inside list-disc space-y-2 text-sm text-muted-foreground">
              <li>{fa.featureSearch}</li>
              <li>{fa.featureRatings}</li>
              <li>{fa.featureDemoPayment}</li>
              <li>{fa.featureMaterials}</li>
            </ul>
          </section>
        </section>
      </div>
    </main>
  );
}
