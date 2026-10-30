import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

export default function CreateAdPage() {
  const { register, handleSubmit, reset } = useForm();
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adSchema = z.object({
    university: z.string().min(1, 'University is required'),
    courseTitle: z.string().min(1, 'Course title is required'),
    pricePerHour: z.coerce.number().positive('Price must be positive'),
    deliveryMode: z.enum(['online', 'in_person', 'both']),
  });

  const onSubmit = async (data: {
    university: string;
    courseTitle: string;
    pricePerHour: number;
    deliveryMode: string;
  }) => {
    try {
      // Validate with Zod
      adSchema.parse(data);
      
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      const response = await fetch(`${apiUrl}/api/ads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          university: data.university,
          courseTitle: data.courseTitle,
          pricePerHour: data.pricePerHour,
          deliveryMode: data.deliveryMode,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create ad');
      }

      setSuccess(true);
      reset();
    } catch (err) {
      setError('Please fill in all fields correctly');
    }
  };

  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-2xl mx-auto">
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
        </nav>

        <section className="mb-8">
          <h1 className="text-2xl font-bold mb-4">Post a Tutoring Ad</h1>
          
          {error && (
            <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-3 rounded mb-4">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-green-100 border-l-4 border-green-500 text-green-700 p-3 rounded mb-4">
              Ad posted successfully!
            </div>
          )}

          <form 
            onSubmit={handleSubmit(onSubmit)} 
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-medium mb-1">
                University Name
              </label>
              <select 
                {...register('university', { required: 'University is required' })} 
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                <option value="">Select university</option>
                <option value="University of Tehran">University of Tehran</option>
                <option value="Amirkabir University of Technology">Amirkabir</option>
                <option value="Sharif University of Technology">Sharif</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Course Title
              </label>
              <input 
                {...register('courseTitle', { required: 'Course title is required' })} 
                type="text" 
                placeholder="e.g., Calculus II, Physics I"
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Price per Hour (toman)
              </label>
              <input 
                {...register('pricePerHour', { 
                  required: 'Price is required',
                  pattern: { value: /^\d+$/, message: 'Must be a positive number' }
                })} 
                type="number" 
                min="1000" 
                placeholder="e.g., 50000"
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
                defaultValue=""
              />
              <p className="text-xs text-muted-foreground mt-1">
                (Integer rials, will display as toman)
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Delivery Mode
              </label>
              <select 
                {...register('deliveryMode', { required: 'Delivery mode is required' })} 
                className="w-full rounded-lg border border-border p-2 focus:ring-2 focus:ring-primary focus:border-transparent"
              >
                <option value="">Select delivery mode</option>
                <option value="online">Online only</option>
                <option value="in_person">In person only</option>
                <option value="both">Both online and in person</option>
              </select>
            </div>

            <button 
              type="submit" 
              className="w-full rounded-lg bg-primary px-4 py-2 text-primary-foreground font-medium hover:opacity-90 transition-opacity"
            >
              Post Ad
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}