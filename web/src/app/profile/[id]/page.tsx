import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function ProfilePage({ params }: { params: { id: string } }) {
  const [user, setUser] = useState<any>(null);
  const [ads, setAds] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const fetchProfile = async () => {
      try {
        const [userRes, adsRes, reviewsRes] = await Promise.all([
          fetch(`${apiUrl}/api/users/${params.id}`),
          fetch(`${apiUrl}/api/ads/my?userId=${params.id}`),
          fetch(`${apiUrl}/api/reviews/my/${params.id}`),
        ]);

        if (userRes.ok) setUser(await userRes.json());
        if (adsRes.ok) setAds(await adsRes.json());
        if (reviewsRes.ok) setReviews(await reviewsRes.json());
      } catch (err) {
        setError('Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [params.id]);

  if (loading) {
    return (
      <main className="min-h-screen bg-background p-4 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </main>
    );
  }

  if (error || !user) {
    return (
      <main className="min-h-screen bg-background p-4">
        <div className="max-w-md mx-auto text-center">
          <h1 className="text-2xl font-bold">{error || 'Profile not found'}</h1>
          <Link href="/" className="text-primary hover:underline">Back to Home</Link>
        </div>
      </main>
    );
  }

  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : 'N/A';

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto">
        <nav className="mb-6">
          <Link href="/" className="text-muted-foreground hover:text-primary">
            ← Back to Home
          </Link>
        </nav>

        <section className="mb-8">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="flex-shrink-0">
              <div className="w-24 h-24 rounded-full bg-primary-100 flex items-center justify-center text-primary font-bold text-4xl mb-4">
                {user.name?.charAt(0) || 'U'}
              </div>
              <h1 className="text-2xl font-bold">{user.name}</h1>
              <p className="text-muted-foreground">@{user.username}</p>
              {user.university && (
                <p className="text-sm text-muted-foreground">{user.university}</p>
              )}
              {user.major && (
                <p className="text-sm text-muted-foreground">{user.major}</p>
              )}
            </div>

            <div className="flex-1">
              {user.biography && (
                <div className="mb-4">
                  <h3 className="text-sm font-medium mb-2">About</h3>
                  <p className="text-muted-foreground">{user.biography}</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-lg font-bold">{avgRating}</p>
                  <p className="text-xs text-muted-foreground">Avg Rating</p>
                </div>
                <div>
                  <p className="text-lg font-bold">{reviews.length}</p>
                  <p className="text-xs text-muted-foreground">Reviews</p>
                </div>
                <div>
                  <p className="text-lg font-bold">{ads.length}</p>
                  <p className="text-xs text-muted-foreground">Active Ads</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {ads.length > 0 && (
          <section className="mb-8">
            <h2 className="text-xl font-bold mb-4">My Ads</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ads.map((ad) => (
                <div key={ad.id} className="rounded-lg border p-4">
                  <h3 className="text-lg font-medium">{ad.courseTitle}</h3>
                  <p className="text-sm text-muted-foreground">{ad.university}</p>
                  <p className="text-lg font-bold mt-2">
                    {Math.round(ad.pricePerHour / 10)} تومان / hour
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {ad.deliveryMode.replace('_', ' ')}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {reviews.length > 0 && (
          <section>
            <h2 className="text-xl font-bold mb-4">Reviews</h2>
            <div className="space-y-4">
              {reviews.map((review) => (
                <div key={review.id} className="rounded-lg border p-4">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium">Learner</span>
                    <div className="text-yellow-500">
                      {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                    </div>
                  </div>
                  {review.comment && <p className="text-sm">{review.comment}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}