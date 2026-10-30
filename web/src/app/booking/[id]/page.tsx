import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

export default function BookingPage() {
  const { data: adData, error } = useSearchParams();
  const adId = adData?.get('id') || '';
  
  const { register, handleSubmit, reset } = useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Schema for booking validation
  const bookingSchema = z.object({
    startTime: z.string().refine((val) => !isNaN(Date.parse(val)), 'Valid start time required'),
    endTime: z.string().refine((val) => !isNaN(Date.parse(val)), 'Valid end time required'),
  });

  useEffect(() => {
    // TODO: Fetch ad data by ID
    // For now, use mock data
    const mockAd = {
      id: adId || '1',
      courseTitle: 'Calculus II',
      pricePerHour: 500000, // 500,000 rials = 50,000 toman
      deliveryMode: 'both',
    };
    
    // Set form defaults from ad data
    if (adId) {
      // Just for demonstration - in real app, would fetch from API
    }
  }, [adId]);

  const onSubmit = async (data: {
    startTime: string;
    endTime: string;
  }) => {
    try {
      bookingSchema.parse(data);
      setLoading(true);
      
      // TODO: Call API to create booking
      // Calculate: priceTotal = pricePerHour * hours
      // commission = Math.round(priceTotal * 0.12)
      // tutorShare = priceTotal - commission
      
      setTimeout(() => {
        setLoading(false);
        setError(null);
        // reset();
      }, 1000);
    } catch (err) {
      setError('Please fill in all fields correctly');
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto">
        <nav className="mb-6">
          <Link 
            href="/" 
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M10 9v6l4 2V9L10 9zM3 5v14c0 1 1 2 2 2h14c1 0 2-1 2-2V5l-2 1-1-2-2-1H5l-1 2-2-1H3Z" />
            </svg>
            Home
          </Link>
          
          <span className="ml-4 text-sm text-muted-foreground">
            / Booking
          </span>
        </nav>

        <section className="mb-8">
          <h1 className="text-2xl font-bold mb-4">
            Book a Class: {adData ? 'Calculus II' : 'Course'}
          </h1>
          
          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4">
              {error}
            </div>
          )}

          <form 
            onSubmit={handleSubmit(onSubmit)} 
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-medium mb-1">
                Start Time
              </label>
              <input 
                {...register('startTime', { required: 'Start time is required' })} 
                type="datetime-local" 
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                End Time
              </label>
              <input 
                {...register('endTime', { required: 'End time is required' })} 
                type="datetime-local" 
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
              <p className="text-xs text-muted-foreground mt-1">
                Duration will be calculated automatically
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Price Details
              </label>
              <div className="grid grid-cols-2 gap-2 text-right">
                <div>
                  <p className="text-sm font-medium">Price per hour</p>
                  <p className="text-2xl font-bold">{Math.round(500000 / 10)} تومان</p>
                </div>
                <div>
                  <p className="text-sm font-medium">12% Commission</p>
                  <p className="text-lg text-muted-foreground">~{Math.round((500000 * 0.12) / 10)} تومان</p>
                </div>
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? 'Booking...' : 'Request Class'}
            </button>
          </form>
        </section>

        <footer className="mt-8 pt-6 border-t text-center text-sm text-muted-foreground">
          <p>
            Cancellation policy: Full refund if canceled ≥24 hours before class start.
          </p>
        </footer>
      </div>
    </main>
  );
}