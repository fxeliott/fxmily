import Link from 'next/link';

import { btnVariants } from '@/components/ui/btn';
import {
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_FIN,
  DETAIL_DES_TEXTES_TITRE,
  TESTER_CONSENT,
} from '@/lib/legal/preavis-formation';
import { accesAccord } from '@/lib/pedagogie/acces-formation';

import { donnerAccord } from './actions';

/**
 * The consent screen of a test account (P6 c, B3): the one page of the formation its own gate opens, to the test
 * account the rule closes with the mark `accord`, and to no one else (`accesAccord()`). « D'accord, j'entre » writes his
 * consent ; « Pas maintenant » is a plain link back to the home page and writes nothing. Under the text, the detail of
 * what changes in the legal pages, from the one source of the legal texts. Its words are the ones the owner approved
 * (`TESTER_CONSENT`).
 */
export default async function PageAccord() {
  await accesAccord();
  const t = TESTER_CONSENT;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p>{t.body}</p>
      <div className="flex flex-wrap items-center gap-3">
        <form action={donnerAccord}>
          <button type="submit" className={btnVariants({ kind: 'primary', size: 'm' })}>
            {t.accept}
          </button>
        </form>
        <Link href="/dashboard" className={btnVariants({ kind: 'ghost', size: 'm' })}>
          {t.later}
        </Link>
      </div>
      <section aria-labelledby="detail-des-textes" className="flex flex-col gap-4 text-sm">
        <h2 id="detail-des-textes" className="text-lg font-semibold">
          {DETAIL_DES_TEXTES_TITRE}
        </h2>
        {DETAIL_DES_TEXTES.map((page) => (
          <section key={page.title} className="flex flex-col gap-2">
            <h3 className="font-semibold">{page.title}</h3>
            {page.sections.map((s) => (
              <div key={s.title} className="flex flex-col gap-1">
                <h4 className="font-medium">{s.title}</h4>
                {s.text ? <p>{s.text}</p> : null}
                {s.blocks?.map((b) => (
                  <div key={b.lead}>
                    <p>
                      <strong>{b.lead}</strong> {b.text}
                    </p>
                    {b.items ? (
                      <ul className="list-disc pl-5">
                        {b.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    ) : null}
                    {b.after ? <p>{b.after}</p> : null}
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))}
        <p>{DETAIL_DES_TEXTES_FIN}</p>
      </section>
    </main>
  );
}
