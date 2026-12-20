import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';
import { useAuth } from '../lib/auth';
import { LoadingBlock } from './ui';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }
  if (admin && user.role !== 'admin') {
    return (
      <div className="container-page py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Administrator access required</h1>
        <p className="mt-2 text-[13.5px] text-muted">This area is restricted to SUKURA administrators.</p>
        <Link to="/" className="btn btn-outline mt-6">Return to the homepage</Link>
      </div>
    );
  }
  return <>{children}</>;
}

export function PageSection({ children, className = '', tone = 'cream' }: { children: ReactNode; className?: string; tone?: 'cream' | 'white' | 'sand' | 'forest' }) {
  const tones = { cream: 'bg-cream', white: 'bg-white', sand: 'bg-sand', forest: 'bg-forest-900 text-white' };
  return <section className={`${tones[tone]} ${className}`}>{children}</section>;
}
