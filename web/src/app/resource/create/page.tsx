'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import fa from '@/locales/fa';

export default function CreateResourcePage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [type, setType] = useState('notes');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [stock, setStock] = useState('');
  const [rightsAttested, setRightsAttested] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [files, setFiles] = useState<{ fileName: string; status: string; scanReason?: string | null }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const createListing = async () => {
    if (!rightsAttested) {
      setError(fa.resourceRightsRequired);
      return;
    }
    setError(null);
    const response = await fetch(`${apiUrl}/api/v1/resources/listings`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        course,
        type,
        price: price ? parseInt(price, 10) * 10 : undefined, // toman → IRR minor units
        description: description || undefined,
        stock: stock.trim() ? parseInt(stock, 10) : undefined,
        rightsAttested,
      }),
    });
    if (response.status === 401) {
      router.push(`/login?returnTo=${encodeURIComponent('/resource/create')}`);
      return;
    }
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.message?.[0] ?? problem?.message ?? fa.loadingError);
    }
    return (await response.json()) as { id: string };
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setMessage(null);
      const created = await createListing();
      setListingId(created.id);
      setMessage(fa.resourceCreateSuccess);
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    }
  };

  const uploadFile = async (file: File) => {
    if (!listingId) return;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(
        `${apiUrl}/api/v1/resources/listings/${listingId}/files`,
        {
          method: 'POST',
          credentials: 'include',
          body,
        },
      );
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.message?.[0] ?? problem?.message ?? fa.loadingError);
      }
      const uploaded = (await response.json()) as {
        fileName: string;
        status: string;
        scanReason?: string | null;
      };
      setFiles((current) => [...current, uploaded]);
      setMessage(
        uploaded.status === 'clean'
          ? fa.resourceUploadSuccess
          : `${uploaded.fileName}: ${fa.stateStatus[uploaded.status as 'rejected'] ?? uploaded.status}`,
      );
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    if (!listingId) return;
    setPublishing(true);
    setError(null);
    try {
      const response = await fetch(
        `${apiUrl}/api/v1/resources/listings/${listingId}/publish`,
        { method: 'POST', credentials: 'include' },
      );
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.message?.[0] ?? problem?.message ?? fa.loadingError);
      }
      router.push('/dashboard/my-resources');
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error ? requestError.message : fa.loadingError,
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <main className="min-h-screen bg-background p-4" id="main-content">
      <div className="mx-auto max-w-2xl">
        <nav className="mb-4">
          <Link href="/dashboard/my-resources" className="text-sm text-muted-foreground hover:text-primary">
            {fa.resourceMyResources}
          </Link>
        </nav>
        <h1 className="text-2xl font-bold mb-6">{fa.resourceCreate}</h1>

        <form onSubmit={onSubmit}>
          <Card className="p-6 space-y-4">
            <Input
              label={fa.resourceTitle}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={fa.resourceTitlePlaceholder}
              required
              minLength={5}
              maxLength={150}
            />
            <Input
              label={fa.resourceCourseLabel}
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              required
            />
            <Select
              label={fa.resourceType}
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <option value="notes">{fa.resourceTypeNotes}</option>
              <option value="summary">{fa.resourceTypeSummary}</option>
              <option value="slides">{fa.resourceTypeSlides}</option>
              <option value="other">{fa.resourceTypeOther}</option>
            </Select>
            <Input
              label={fa.resourcePrice}
              type="number"
              min={100}
              max={1000000}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
            />
            <Input
              label={fa.resourceStock}
              type="number"
              min={0}
              value={stock}
              onChange={(event) => setStock(event.target.value)}
            />
            <Textarea
              label={fa.resourceDescription}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={3000}
            />
            <Checkbox
              checked={rightsAttested}
              onChange={(event) => setRightsAttested(event.target.checked)}
              label={fa.resourceRightsAttest}
            />
            {!listingId && (
              <Button type="submit" className="w-full">
                {fa.resourceCreate}
              </Button>
            )}
            {message && <p className="text-xs text-emerald-700">{message}</p>}
            {error && <p className="text-xs text-coral-dark">{error}</p>}
          </Card>
        </form>

        {listingId && (
          <Card className="p-6 mt-6 space-y-4">
            <h2 className="font-semibold">{fa.resourceFiles}</h2>
            {files.length > 0 && (
              <ul className="text-sm space-y-1">
                {files.map((file, index) => (
                  <li key={index}>
                    {file.fileName} — {fa.stateStatus[file.status as 'clean'] ?? file.status}
                  </li>
                ))}
              </ul>
            )}
            <label className="block">
              <span className="sr-only">{fa.resourceUpload}</span>
              <input
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadFile(file);
                  event.target.value = '';
                }}
                disabled={uploading}
                className="block w-full text-sm"
              />
            </label>
            {uploading && (
              <p className="text-xs text-muted-foreground">{fa.loading}</p>
            )}
            <Button onClick={publish} isLoading={publishing} className="w-full">
              {fa.resourcePublish}
            </Button>
          </Card>
        )}
      </div>
    </main>
  );
}
