import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useSearchParams } from 'next/navigation';
import { usePathname } from 'next/navigation';

export default function Home() {
  return (
    <main className="min-h-screen bg-background p-4">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">
          🎓 Student Tutoring Platform
        </h1>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-medium">Welcome</h2>
            <p className="text-muted-foreground">
              Find the right tutor for your course in under a minute.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              href="/search"
              className="group rounded-lg bg-primary text-primary-foreground p-4 hover:opacity-90 transition-opacity"
            >
              <h3 className="text-lg font-medium mb-1">Search Tutors</h3>
              <p className="text-sm text-muted-foreground">
                Browse courses and tutors
              </p>
            </Link>

            <Link
              href="/ad/create"
              className="group rounded-lg bg-secondary text-secondary-foreground p-4 hover:opacity-90 transition-opacity"
            >
              <h3 className="text-lg font-medium mb-1">Post an Ad</h3>
              <p className="text-sm text-muted-foreground">
                Share your expertise
              </p>
            </Link>
          </div>

          <Link
            href="/profile/settings"
            className="inline-flex text-sm text-primary hover:underline"
          >
            Edit profile settings
          </Link>

          <div className="mt-6 pt-6 border-t">
            <h3 className="text-base font-medium">Features</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>Course-first search</li>
              <li>Trust badges and ratings</li>
              <li>Escrow-protected payments</li>
              <li>Digital resource marketplace</li>
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}
