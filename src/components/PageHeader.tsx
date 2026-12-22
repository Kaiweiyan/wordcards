import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface Props {
  title: ReactNode;
  back: string;
  children?: ReactNode;
}

export function PageHeader({ title, back, children }: Props) {
  return (
    <header className="page-header">
      <Link className="icon-btn" to={back} aria-label="返回">
        <ArrowLeft aria-hidden="true" />
      </Link>
      <h1>{title}</h1>
      {children}
    </header>
  );
}
