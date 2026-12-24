import Link from 'next/link';

import { LigneEnScene } from '@/components/pedagogie/ligne-en-scene';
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
    <main className="fx-page">
      <LigneEnScene vue="entree">
        <section
          className="fx-ligne-vue fx-ligne-accord"
          data-ligne-vue=""
          aria-labelledby="accord-titre"
        >
          <div className="fx-ligne-fil" data-ligne-fil="" />
          <div className="fx-ligne-mots" data-ligne-mots="">
            <div className="fx-ligne-tete">
              <h1 id="accord-titre" className="fx-ligne-titre">
                {t.title}
              </h1>
            </div>
            <div className="fx-ligne-corps">
              <p className="fx-ligne-dit">{t.body}</p>
              <div className="fx-ligne-gestes">
                <form action={donnerAccord}>
                  <button type="submit" className="fx-btn">
                    {t.accept}
                  </button>
                </form>
                <Link href="/dashboard" className="fx-ligne-second">
                  {t.later}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </LigneEnScene>
      <section aria-labelledby="detail-des-textes" className="fx-ligne-textes">
        <h2 id="detail-des-textes" className="fx-h2">
          {DETAIL_DES_TEXTES_TITRE}
        </h2>
        {DETAIL_DES_TEXTES.map((page) => (
          <section key={page.title}>
            <h3>{page.title}</h3>
            {page.sections.map((s) => (
              <div key={s.title}>
                <h4>{s.title}</h4>
                {s.text ? <p>{s.text}</p> : null}
                {s.blocks?.map((b) => (
                  <div key={b.lead}>
                    <p>
                      <strong>{b.lead}</strong> {b.text}
                    </p>
                    {b.items ? (
                      <ul>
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
