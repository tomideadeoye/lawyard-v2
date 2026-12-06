import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { TERMS } from '@/lib/constants';
import { getArticles, getPodcasts } from '@/lib/directory/api';
import BookmarkButton from '@/components/directory/BookmarkButton';
import InquiryForm from './inquiry-form';
import ServiceRequestForm from './ServiceRequestForm';
import { verifyPayment } from '@/app/directory/actions/payments';
import ReviewsSection from '@/components/directory/ReviewsSection';
import ProfileViewTracker from '@/components/directory/ProfileViewTracker';
import JsonLd from '@/components/directory/JsonLd';
import { attorneyLd, breadcrumbLd, faqPageLd } from '@/lib/structured-data';
import { canBeContacted } from '@/lib/directory/publishing';

interface Specialist {
  specialty?: { name: string } | null;
  name?: string;
  years_experience?: number | null;
  overview?: string | null;
}

interface LawyerRow {
  id: string;
  name: string;
  role: string | null;
  location: string | null;
  bio: string | null;
  brief_bio: string | null;
  image_url: string | null;
  rating: number;
  reviews_count: number;
  email: string | null;
  phone: string | null;
  website: string | null;
  education: string[] | null;
  awards: string[] | null;
  volunteer_pro_bono: string[] | null;
  faqs: { question: string; answer: string }[] | null;
  social_links: { platform: string; url: string }[] | null;
  working_hours: { day: string; hours: string }[] | null;
  gallery_images: string[] | null;
  intro_video_url: string | null;
  hide_contact_form: boolean;
  verification_status: string;
  price_range: string | null;
  hide_price: boolean | null;
  address: string | null;
  enrollment_number: string | null;
  gender: string | null;
  age: number | null;
  specialties: Specialist[];
  chambers?: { name: string; location: string | null } | null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();

  const { data: lawyer } = await supabase
    .from('lawyers')
    .select(
      'name, role, location, bio, brief_bio, image_url, verification_status, specialties:lawyer_specialties(specialty:specialties(name))'
    )
    .eq('id', id)
    .maybeSingle();

  if (!lawyer) return { title: 'Lawyer not found | Lawyard Directory' };

  const specialtyNames = ((lawyer.specialties ?? []) as unknown as Array<{
    specialty?: { name?: string } | null;
  }>)
    .map((row) => row.specialty?.name)
    .filter((name): name is string => Boolean(name));

  const role = lawyer.role?.trim() || 'Legal Practitioner';
  const where = lawyer.location?.trim() ? ` in ${lawyer.location.trim()}` : '';
  const title = `${lawyer.name} — ${role}${where} | Lawyard Directory`;

  const summary = (lawyer.brief_bio ?? '').trim() || (lawyer.bio ?? '').trim();
  const areas = specialtyNames.length > 0 ? `Practice areas: ${specialtyNames.slice(0, 4).join(', ')}.` : '';
  const description = clip(
    summary
      ? `${summary} ${areas}`
      : `${lawyer.name} is a ${role.toLowerCase()}${where} listed on Lawyard Directory. ${areas} Contact through Lawyard.`,
    160
  );

  // A profile with nothing on it is a doorway page: reachable and linkable, but
  // not something to put in an index. Same split as firm pages.
  const indexable =
    lawyer.verification_status === 'verified' ||
    (lawyer.bio ?? '').trim().length >= 120 ||
    (lawyer.brief_bio ?? '').trim().length > 0 ||
    specialtyNames.length > 0;

  const image = lawyer.image_url?.startsWith('http') ? lawyer.image_url : undefined;

  return {
    title,
    description,
    alternates: { canonical: `/lawyer/${id}` },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description,
      type: 'profile',
      url: `/lawyer/${id}`,
      ...(image ? { images: [{ url: image, alt: lawyer.name }] } : {}),
    },
  };
}

/** Cut at a word boundary so meta descriptions never end mid-word. */
function clip(text: string, limit: number): string {
  const normalised = text.replace(/\s+/g, ' ').trim();
  if (normalised.length <= limit) return normalised;
  const cut = normalised.slice(0, limit);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\-–—]$/, '')}…`;
}

export default async function ProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ service_request?: string; reference?: string; trxref?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  // Returning from a booking-fee checkout — verify and confirm the request.
  if (sp.service_request === 'completed' && (sp.reference || sp.trxref)) {
    await verifyPayment((sp.reference || sp.trxref)!);
  }

  let clientName = '';
  if (user) {
    const { data: clientProfile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle();
    clientName = clientProfile?.full_name || '';
  }

  const { data: lawyer, error } = await supabase
    .from('lawyers')
    .select(`
      *,
      specialties:lawyer_specialties(
        years_experience,
        overview,
        specialty:specialties(name)
      ),
      chambers(name, location)
    `)
    .eq('id', id)
    .single();

  if (error || !lawyer) notFound();

  const row = lawyer as unknown as LawyerRow;

  // Direct contact is a Premium entitlement (PD-026). A Basic listing stays
  // discoverable but the forms are withheld rather than shown and then refused.
  const { data: ownerProfile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('id', id)
    .maybeSingle();
  const contactable = canBeContacted(ownerProfile?.subscription_tier);

  const practiceAreas = (row.specialties ?? [])
    .map((s: Specialist) => ({
      name: s.specialty?.name || s.name || '',
      years: s.years_experience ?? null,
      overview: s.overview || null,
    }))
    .filter((area) => area.name);

  const [articles, podcasts, reviews] = await Promise.all([
    getArticles({ authorId: id }),
    getPodcasts({ authorId: id }),
    supabase
      .from('reviews')
      .select('id, rating, title, content, created_at, user_id, reviewer:profiles(full_name)')
      .eq('lawyer_id', id)
      .order('created_at', { ascending: false }),
  ]);

  let isBookmarked = false;
  let bookmarkCount = 0;
  try {
    if (user) {
      const { data: bm } = await supabase
        .from('bookmarks')
        .select('id')
        .eq('user_id', user.id)
        .eq('lawyer_id', id)
        .maybeSingle();
      isBookmarked = !!bm;
    }
    const { count } = await supabase
      .from('bookmarks')
      .select('*', { count: 'exact', head: true })
      .eq('lawyer_id', id);
    bookmarkCount = count ?? 0;
  } catch {}

  const init = row.name.charAt(0).toUpperCase();
  const verified = row.verification_status === 'verified';

  // Structured data mirrors what the page shows, including the contact gate:
  // a Basic listing's email and phone never reach the markup.
  const contactVisible = contactable && !row.hide_contact_form;
  const attorney = attorneyLd({
    id,
    name: row.name,
    role: row.role,
    bio: row.brief_bio ?? row.bio,
    imageUrl: row.image_url,
    location: row.location,
    areas: practiceAreas.map((area) => area.name),
    sameAs: (row.social_links ?? []).map((link) => link.url),
    firm: row.chambers,
    contact: contactVisible ? { email: row.email, phone: row.phone } : null,
  });
  const breadcrumb = breadcrumbLd([
    { name: 'Directory', path: '/search' },
    { name: row.name, path: `/lawyer/${id}` },
  ]);
  const faq = faqPageLd(row.faqs, `/lawyer/${id}`);

  const priceLabels: Record<string, string> = {
    cheap: 'Cheap ($)',
    economy: 'Economy ($$)',
    moderate: 'Moderate ($$$)',
    ultra_high: 'Ultra High ($$$$)',
  };

  function SocialIcon({ platform }: { platform: string }) {
    const p = platform.toLowerCase();
    if (p.includes('linkedin')) return <span>in</span>;
    if (p.includes('twitter') || p.includes('x')) return <span>𝕏</span>;
    if (p.includes('instagram')) return <span>📷</span>;
    if (p.includes('facebook')) return <span>f</span>;
    if (p.includes('youtube')) return <span>▶</span>;
    if (p.includes('github')) return <span>&lt;/&gt;</span>;
    return <span>🔗</span>;
  }

  return (
    <>
      <JsonLd data={attorney} />
      <JsonLd data={breadcrumb} />
      <JsonLd data={faq} />
      <ProfileViewTracker lawyerId={id} />
      <div className="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
      <div className="flex items-center gap-3 mb-6 text-sm">
        <Link href="/search" className="text-muted-foreground hover:text-foreground transition-colors font-medium">
          ← Back to Directory
        </Link>
        <span className="text-muted-foreground/30">/</span>
        <span className="text-foreground/80 truncate">{row.name}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">
        {/* Main content */}
        <div className="space-y-8">
          {/* Hero card */}
          <div className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md overflow-hidden">
            <div className="h-40 bg-gradient-to-r from-[#a77c5c]/20 to-primary/10 relative" />
            <div className="px-6 pb-6 -mt-14">
              <div className="flex items-end justify-between mb-4">
                <div className="w-28 h-28 rounded-2xl bg-gradient-to-br from-[#a77c5c] to-[#906b4e] flex items-center justify-center text-5xl font-black text-white shadow-lg border-4 border-card shrink-0 overflow-hidden">
                  {row.image_url && row.image_url.startsWith('http') ? (
                    <img src={row.image_url} alt="" className="w-full h-full object-cover rounded-[10px]" />
                  ) : (
                    <span>{init}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 pb-2">
                  {verified && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[10px] font-bold uppercase tracking-wider">
                      Verified
                    </span>
                  )}
                  <BookmarkButton lawyerId={id} initialBookmarked={isBookmarked} />
                </div>
              </div>

              <div className="space-y-1 mb-4">
                <h1 className="text-3xl font-black tracking-tight">{row.name}</h1>
                <p className="text-base text-muted-foreground/80">{row.role || 'Legal Practitioner'}</p>
                {row.brief_bio && (
                  <p className="text-sm text-muted-foreground/60 mt-2 max-w-xl">{row.brief_bio}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                {row.location && <span>📍 {row.location}</span>}
                {(row.price_range || row.hide_price) && (
                  <span>💰 {row.hide_price ? 'Contact for pricing' : (priceLabels[row.price_range!] || row.price_range)}</span>
                )}
                <span>⭐ {row.reviews_count > 0 ? row.rating : '0.0'} ({row.reviews_count || 0} reviews)</span>
                <span>🔖 {bookmarkCount} saved</span>
              </div>

              {practiceAreas.length > 0 && (
                <div className="flex flex-col gap-2.5 mt-4">
                  {practiceAreas.map((area) => (
                    <div key={area.name} className="rounded-lg border border-border/30 bg-muted/10 px-3 py-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-1 rounded-full bg-[#a77c5c]/10 text-[#a77c5c] text-[10px] font-bold uppercase tracking-wider border border-[#a77c5c]/20">
                          {area.name}
                        </span>
                        {area.years != null && (
                          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                            {area.years} {area.years === 1 ? 'year' : 'years'}
                          </span>
                        )}
                      </div>
                      {area.overview && (
                        <p className="text-xs text-foreground/70 leading-relaxed mt-1.5">{area.overview}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Professional Bio */}
          {row.bio && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-3">Professional Biography</h2>
              <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap">{row.bio}</p>
            </section>
          )}

          {/* Contact info row — email and phone are not published; the inquiry
              form above is the contact channel. */}
          {(row.website || row.address) && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Contact &amp; Location</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                {row.website && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Website</span>
                    <p className="font-medium mt-0.5 truncate">
                      <a href={row.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">{row.website}</a>
                    </p>
                  </div>
                )}
                {row.address && (
                  <div>
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Address</span>
                    <p className="font-medium mt-0.5">{row.address}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Two column: Education + Awards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {row.education && row.education.length > 0 && (
              <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
                <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-3">Education</h2>
                <ul className="space-y-2">
                  {row.education.map((item, i) => (
                    <li key={i} className="text-sm text-foreground/80 flex items-start gap-2">
                      <span className="text-[#a77c5c] mt-0.5 shrink-0">•</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {row.awards && row.awards.length > 0 && (
              <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
                <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-3">Awards & Recognition</h2>
                <ul className="space-y-2">
                  {row.awards.map((item, i) => (
                    <li key={i} className="text-sm text-foreground/80 flex items-start gap-2">
                      <span className="text-[#a77c5c] mt-0.5 shrink-0">🏆</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Volunteer / Pro Bono */}
          {row.volunteer_pro_bono && row.volunteer_pro_bono.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-3">Volunteer & Pro Bono</h2>
              <ul className="space-y-2">
                {row.volunteer_pro_bono.map((item, i) => (
                  <li key={i} className="text-sm text-foreground/80 flex items-start gap-2">
                    <span className="text-[#a77c5c] mt-0.5 shrink-0">🤝</span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* FAQ */}
          {row.faqs && row.faqs.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Frequently Asked Questions</h2>
              <div className="space-y-4">
                {row.faqs.map((faq, i) => (
                  <div key={i} className="pb-4 border-b border-border/20 last:border-0 last:pb-0">
                    <h3 className="text-sm font-semibold text-foreground mb-1">{faq.question}</h3>
                    <p className="text-sm text-muted-foreground/80 leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reviews */}
          <ReviewsSection
            lawyerId={id}
            reviews={reviews.data ?? []}
            isAuthenticated={!!user}
            currentUserId={user?.id ?? null}
          />

          {/* Working Hours */}
          {row.working_hours && row.working_hours.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Working Hours</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                {row.working_hours.map((wh, i) => (
                  <div key={i} className="flex justify-between py-1.5 px-3 rounded-lg bg-muted/20 border border-border/20">
                    <span className="font-medium">{wh.day}</span>
                    <span className="text-muted-foreground">{wh.hours}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Gallery */}
          {row.gallery_images && row.gallery_images.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Gallery</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {row.gallery_images.map((url, i) => (
                  <div key={i} className="rounded-xl overflow-hidden aspect-[4/3] bg-muted/20 border border-border/20">
                    <img src={url} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Intro Video */}
          {row.intro_video_url && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Introductory Video</h2>
              <div className="aspect-video rounded-xl overflow-hidden bg-muted/20">
                {/\.(mp4|webm|mov)(\?.*)?$/i.test(row.intro_video_url) || row.intro_video_url.includes('/intro-videos/') ? (
                  <video src={row.intro_video_url} controls className="w-full h-full" />
                ) : (
                  <iframe
                    src={row.intro_video_url.replace('watch?v=', 'embed/')}
                    className="w-full h-full"
                    allowFullScreen
                  />
                )}
              </div>
            </section>
          )}

          {/* Published Content */}
          {(articles.length > 0 || podcasts.length > 0) && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Published Insights</h2>
              <div className="space-y-4">
                {(articles as { id: string; slug: string; title: string; excerpt: string | null }[]).map((article) => (
                  <Link key={`a-${article.id}`} href={`/knowledge/${article.slug}`} className="block p-4 rounded-xl border border-border/30 bg-muted/10 hover:bg-muted/20 hover:border-[#a77c5c]/30 transition-all">
                    <span className="text-[10px] uppercase font-bold text-[#a77c5c] tracking-wider">Article</span>
                    <h3 className="text-sm font-semibold mt-1">{article.title}</h3>
                    {article.excerpt && <p className="text-xs text-muted-foreground/70 mt-1 line-clamp-2">{article.excerpt}</p>}
                  </Link>
                ))}
                {(podcasts as { id: string; slug: string; title: string; description: string | null; media_type: string }[]).map((podcast) => (
                  <Link key={`p-${podcast.id}`} href={`/knowledge/${podcast.slug}`} className="block p-4 rounded-xl border border-border/30 bg-muted/10 hover:bg-muted/20 hover:border-[#a77c5c]/30 transition-all border-l-4 border-l-[#a77c5c]/40">
                    <span className="text-[10px] uppercase font-bold text-[#a77c5c] tracking-wider">{podcast.media_type.toUpperCase()} Podcast</span>
                    <h3 className="text-sm font-semibold mt-1">{podcast.title}</h3>
                    {podcast.description && <p className="text-xs text-muted-foreground/70 mt-1 line-clamp-2">{podcast.description}</p>}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Social Links */}
          {row.social_links && row.social_links.length > 0 && (
            <section className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
              <h2 className="text-sm uppercase tracking-wider font-bold text-muted-foreground mb-4">Social Links</h2>
              <div className="flex flex-wrap gap-3">
                {row.social_links.map((sl, i) => (
                  <a
                    key={i}
                    href={sl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border/30 bg-muted/10 hover:bg-[#a77c5c]/5 hover:border-[#a77c5c]/30 transition-all text-sm font-medium text-muted-foreground hover:text-foreground"
                  >
                    <SocialIcon platform={sl.platform} />
                    {sl.platform}
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sidebar */}
        <aside className="space-y-6">
          {/* Service Request (C14 + C15) */}
          <div className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
            <h3 className="text-sm font-bold mb-1">Request a Service</h3>
            <p className="text-xs text-muted-foreground/70 mb-4">
              Submit a structured brief — consultation, review, representation, and more.
            </p>
            {!contactable ? (
              <p className="text-xs text-muted-foreground/70 leading-relaxed">
                This lawyer is on the Basic listing. Direct contact is part of Premium, so the
                profile can be found but not messaged.
              </p>
            ) : user ? (
              <ServiceRequestForm
                lawyerId={id}
                defaultName={clientName}
                defaultEmail={user.email || ''}
              />
            ) : (
              <Link
                href="/login"
                className="flex items-center justify-center w-full px-4 py-2.5 rounded-lg bg-accent text-white text-sm font-bold hover:bg-accent/90 transition-colors"
              >
                Sign in to request a service
              </Link>
            )}
          </div>

          {/* Inquiry Form */}
          {contactable && !row.hide_contact_form && (
            <div className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6 sticky top-24">
              <h3 className="text-sm font-bold mb-1">Request Consultation</h3>
              <p className="text-xs text-muted-foreground/70 mb-4">Send a message through Lawyard. The conversation stays here, in one thread.</p>
              <InquiryForm lawyerId={id} />
              <p className="text-[10px] text-muted-foreground/50 mt-4 text-center">By sending, you agree to our Privacy Policy.</p>
            </div>
          )}

          {/* Quick Info Card */}
          <div className="rounded-2xl border border-border/40 bg-card/40 backdrop-blur-md p-6">
            <h3 className="text-sm font-bold mb-3">Quick Info</h3>
            <div className="space-y-3 text-sm">
              {row.gender && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gender</span>
                  <span className="font-medium">{row.gender}</span>
                </div>
              )}
              {row.age && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Age</span>
                  <span className="font-medium">{row.age}</span>
                </div>
              )}
              {row.enrollment_number && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Enrollment No.</span>
                  <span className="font-medium">{row.enrollment_number}</span>
                </div>
              )}
              {(row.price_range || row.hide_price) && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Price Range</span>
                  <span className="font-medium">{row.hide_price ? 'Contact for pricing' : (priceLabels[row.price_range!] || row.price_range)}</span>
                </div>
              )}
              {row.chambers?.name && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{TERMS.firm.plural}</span>
                  <span className="font-medium text-right">{row.chambers.name}</span>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
    </>
  );
}
