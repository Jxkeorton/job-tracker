import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent } from 'react';
import { jobPhotoListSchema, jobPhotoSchema, photoUploadUrlSchema } from '@job-tracker/shared';
import { useAuth } from '../auth/AuthContext';
import { compressImage } from '../lib/image';
import { errorText } from './ui';

export function JobPhotos({ jobId }: { jobId: string }) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const key = ['jobs', jobId, 'photos'];
  const photos = useQuery({
    queryKey: key,
    queryFn: () => api.request(`/jobs/${jobId}/photos`, jobPhotoListSchema),
  });

  /** Resize, ask the API for a signed URL, PUT the file straight to storage, then confirm. */
  const upload = useMutation({
    mutationFn: async (file: File) => {
      setStatus('Preparing photo…');
      const blob = await compressImage(file);
      setStatus('Uploading…');
      const target = await api.request(`/jobs/${jobId}/photos/upload-url`, photoUploadUrlSchema, {
        method: 'POST',
        body: { contentType: 'image/jpeg', size: blob.size },
      });
      const put = await fetch(target.uploadUrl, {
        method: 'PUT',
        headers: target.headers,
        body: blob,
      });
      if (!put.ok) throw new Error('Upload failed. Check your signal and try again.');
      return api.request(`/jobs/${jobId}/photos`, jobPhotoSchema, {
        method: 'POST',
        body: { storageKey: target.storageKey },
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => setError(e.message),
    onSettled: () => setStatus(null),
  });

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setError(null);
    // One at a time: simpler on a weak mobile connection.
    void (async () => {
      for (const file of files) {
        try {
          await upload.mutateAsync(file);
        } catch {
          return; // onError already shows the message
        }
      }
    })();
  }

  return (
    <section aria-labelledby="photos-heading" className="mt-8">
      <h2 id="photos-heading">Photos</h2>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        onChange={onPick}
        className="sr-only"
        aria-label="Choose photos"
        tabIndex={-1}
      />
      <button
        className="btn-primary"
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
      >
        Add photos
      </button>
      {status && (
        <p role="status" className="meta mt-2">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className={`${errorText} mt-2`}>
          {error}
        </p>
      )}
      {photos.isPending && <p>Loading…</p>}
      {photos.isError && <p className={errorText}>{photos.error.message}</p>}
      {photos.data?.items.length === 0 && <p className="meta mt-3">No photos yet.</p>}
      <ul className="mt-4 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 md:grid-cols-4">
        {photos.data?.items.map((p) => (
          <li key={p.id} className="border-line bg-paper border-2">
            <a href={p.url} target="_blank" rel="noreferrer" className="block">
              <img
                src={p.url}
                alt={p.caption ?? `Photo by ${p.uploadedByName}`}
                loading="lazy"
                className="aspect-square w-full object-cover"
              />
            </a>
            <div className="meta p-2 text-sm">
              {p.caption && <div>{p.caption}</div>}
              {p.uploadedByName} · {new Date(p.createdAt).toLocaleDateString()}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
