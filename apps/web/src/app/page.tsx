import Link from 'next/link';
import { Activity, ArrowRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { PORTALS } from '@/config/portals';

const stories = [
  {
    src: '/home/consult.jpg',
    alt: 'A clinician in a white coat checking a message between patients',
    title: 'A doctor who already knows the morning',
    body: 'The consult list, the last note, and the lab that came back overnight are on one chart before the patient sits down.',
  },
  {
    src: '/home/nursing.jpg',
    alt: 'A clinician in a white coat standing in daylight',
    title: 'A ward that speaks up',
    body: 'When a nurse marks a bed critical, the doctor sees it on the same record. Nobody copies a number onto a second sheet.',
  },
  {
    src: '/home/lab.jpg',
    alt: 'A scientist working between rows of laboratory analysers',
    title: 'Results that travel',
    body: 'A sample is received, then reported. The number shows up for the doctor and for the person it belongs to.',
  },
  {
    src: '/home/pharmacy.jpg',
    alt: 'Capsules spilled from a medicine bottle',
    title: 'A prescription that reaches the counter',
    body: 'What was written in clinic is what the pharmacy dispenses. Stock falls, the bill opens, and the patient can see it is ready.',
  },
];

const day = [
  { step: '01', title: 'Front desk', body: 'Someone arrives, picks a clinic, and leaves with a ticket. The doctor’s list grows at the same moment.' },
  { step: '02', title: 'Consult', body: 'The doctor calls them in, writes a diagnosis, and sends a test or a medicine without leaving the chart.' },
  { step: '03', title: 'The rest of the hospital', body: 'Lab, pharmacy, nursing, and billing each see only their part, and each update lands back on the chart.' },
  { step: '04', title: 'The person goes home', body: 'They open their own portal and find the visit, the result, the medicine, and what is still to pay.' },
];

export default function HomePage() {
  return (
    <main className="flex-1 bg-background">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Activity className="size-5" aria-hidden />
          </span>
          Nanak Flow
        </Link>
        <Link href="/login" className={buttonVariants()}>
          Sign in
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 pb-16 lg:grid-cols-2 lg:pb-24">
        <div>
          <p className="text-sm font-medium text-info">One hospital, one record</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Care that stays with the person, from the front desk to the pharmacy.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">
            Nanak Flow is how a hospital keeps a patient’s day in one place. Reception, doctors, nurses, the lab, the pharmacy, and billing all write to the same chart, and the patient can read what is theirs.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/reception" className={buttonVariants({ size: 'lg' })}>
              Open the front desk
              <ArrowRight aria-hidden />
            </Link>
            <Link href="/doctor" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
              Sit with a doctor
            </Link>
          </div>
        </div>
        <figure className="overflow-hidden rounded-3xl shadow-sm ring-1 ring-foreground/10">
          <img
            src="/home/ward.jpg"
            alt="A bright hospital reception desk with a curved counter and a quiet lobby"
            className="aspect-[16/10] w-full object-cover"
          />
          <figcaption className="bg-card px-4 py-3 text-sm text-muted-foreground">
            The day starts here. A ticket at this desk is already a visit on the doctor’s list.
          </figcaption>
        </figure>
      </section>

      <section className="border-y border-border bg-card/60">
        <div className="mx-auto w-full max-w-6xl px-6 py-16">
          <h2 className="text-2xl font-semibold tracking-tight">What we do</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            The work is ordinary and human: a conversation, a dressing, a sample, a bag of medicine. The record is what keeps those moments from getting lost.
          </p>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2">
            {stories.map((story) => (
              <li key={story.title} className="overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-foreground/5">
                <img src={story.src} alt={story.alt} className="aspect-[16/9] w-full object-cover" />
                <div className="p-5">
                  <h3 className="text-lg font-semibold">{story.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{story.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 py-16">
        <h2 className="text-2xl font-semibold tracking-tight">A morning, followed through</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {day.map((item) => (
            <li key={item.step} className="rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/5">
              <p className="text-sm font-semibold text-info">{item.step}</p>
              <h3 className="mt-2 font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-6xl px-6 pb-20">
        <h2 className="text-2xl font-semibold tracking-tight">The portals</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Each desk has its own tools. They share the clinic, so a change on one is waiting on the next.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PORTALS.map(({ id, label, description, href, icon: Icon }) => (
            <li key={id}>
              <Link
                href={href}
                className="flex h-full flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-foreground/5 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Icon className="size-5 text-primary" aria-hidden />
                <span className="font-semibold">{label}</span>
                <span className="text-sm text-muted-foreground">{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
