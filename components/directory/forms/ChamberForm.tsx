'use client';

import { useState } from 'react';
import { TERMS } from '@/lib/constants';
import { registerChamber } from '@/app/directory/actions/register-chamber';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import FormStep from './FormStep';
import ImageUpload from './listing/ImageUpload';

const STEPS = [
  { label: 'Identity', description: 'Name & focus' },
  { label: 'Details', description: 'Location & media' },
]

export default function ChamberForm() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const location = formData.get('location') as string;
    const focus = formData.get('focus') as string;

    try {
      // The firm, its owner and the owner's admin row are created together on
      // the server — the browser cannot be trusted to set the owner, and the
      // follow-up writes are refused by row-level security without it.
      const result = await registerChamber({ name, location, focus, image_url: imageUrl });
      if (result?.error) {
        setError(result.error);
        return;
      }

      setSuccess(true);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="text-center py-10 space-y-4">
        <div className="text-5xl">🏛️</div>
        <h3 className="text-xl font-bold tracking-tight">Firm registered</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">
          Your {TERMS.firm.lower} has been created as a draft. Add a description, a practice area and a
          contact so it can be published in the directory.
        </p>
        <Button onClick={() => window.location.href = '/dashboard/chamber'} className="mt-4">
          Complete your firm profile
        </Button>
      </div>
    );
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      <FormStep steps={STEPS} submitLabel={`Register ${TERMS.firm.singular}`} loading={loading}>
        {(s) => (
          <>
            {s === 0 && (
              <>
                <Field>
                  <FieldLabel htmlFor="name" className="text-xs uppercase tracking-wider text-accent font-bold">{TERMS.firm.singular} Name</FieldLabel>
                  <Input name="name" id="name" placeholder="e.g. Aluko & Oyebode" required />
                </Field>

                <Field>
                  <FieldLabel htmlFor="focus" className="text-xs uppercase tracking-wider text-accent font-bold">Primary Practice Focus</FieldLabel>
                  <Input name="focus" id="focus" placeholder="e.g. Corporate Finance & Dispute Resolution" required />
                </Field>
              </>
            )}

            {s === 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <Field>
                  <FieldLabel htmlFor="location" className="text-xs uppercase tracking-wider text-accent font-bold">Headquarters Location</FieldLabel>
                  <Input name="location" id="location" placeholder="e.g. Lagos, Nigeria" required />
                </Field>
                <div>
                  <ImageUpload
                    label={`${TERMS.firm.singular} Logo`}
                    value={imageUrl}
                    onChange={setImageUrl}
                  />
                </div>
              </div>
            )}

            {error && <p className="text-sm text-destructive font-medium">{error}</p>}
          </>
        )}
      </FormStep>
    </form>
  );
}
