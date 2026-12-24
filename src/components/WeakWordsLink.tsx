import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { getWeakWords } from '../data/history';

export function WeakWordsLink({ lang }: { lang: string }) {
  const words = useLiveQuery(async () => getWeakWords(lang), [lang]);
  return (
    <Link className="row-link" to={`/languages/${lang}/weak`}>
      <strong>常錯單字</strong>
      <span className="muted">{words && `${words.length} 個`}</span>
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}
