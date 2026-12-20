import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Bookmark, ChevronDown, LayoutDashboard, LogOut, Menu, Search, Settings,
  Shield, ShoppingBag, Store, User, X, MessageSquare, Package, Leaf,
} from 'lucide-react';
import { Logo } from './Brand';
import { LanguageMenu } from './LanguageMenu';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { api } from '../lib/api';
import { Avatar } from './ui';

type NavItem = { label: string; to: string; wideOnly?: boolean; children?: { label: string; to: string; note?: string }[] };

export function Header() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [suggest, setSuggest] = useState<{ concepts: { key: string; label: string; matched: string; href: string | null }[]; listings: { publicId: string; title: string }[]; suggestions: { term: string; label: string }[] } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const navRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const nav: NavItem[] = [
    { label: t('nav.home'), to: '/' },
    {
      label: t('nav.marketplace'), to: '/marketplace',
      children: [
        { label: t('market.materials'), to: '/marketplace', note: 'Plastics, paper, metals, glass, textiles' },
        { label: t('market.products'), to: '/marketplace?kind=product', note: 'Furniture, construction, packaging' },
        { label: 'Plastics', to: '/marketplace?category=plastics' },
        { label: 'Paper & cardboard', to: '/marketplace?category=paper' },
        { label: 'Metals', to: '/marketplace?category=metals' },
        { label: 'Textiles', to: '/marketplace?category=textiles' },
        { label: 'Electronic waste', to: '/marketplace?category=e-waste' },
        { label: t('actions.sell'), to: '/sell', note: 'Publish material or a product' },
      ],
    },
    {
      label: t('nav.fashion'), to: '/fashion',
      children: [
        { label: 'Shop circular fashion', to: '/fashion' },
        { label: 'Designers', to: '/designers' },
        { label: 'Collections', to: '/collections' },
        { label: 'Textile exchange', to: '/marketplace?category=textiles', note: 'Offcuts, deadstock and recovered fibre' },
        { label: 'Sell a piece', to: '/sell?kind=fashion' },
      ],
    },
    {
      label: t('nav.business'), to: '/business',
      children: [
        { label: 'Business tools', to: '/business', note: 'Inventory, sales, purchasing, analytics' },
        { label: 'Business dashboard', to: '/account/business', note: 'Open your workspace' },
        { label: 'Verification', to: '/business#verification', note: 'How the badge is earned' },
        { label: 'Business directory', to: '/businesses' },
      ],
    },
    {
      label: t('nav.intelligence'), to: '/intelligence',
      children: [
        { label: 'Market overview', to: '/intelligence' },
        { label: 'Trends', to: '/intelligence?tab=trends' },
        { label: 'Reports', to: '/intelligence?tab=reports' },
        { label: 'Data sources', to: '/intelligence?tab=sources' },
      ],
    },
    {
      label: t('nav.transform'), to: '/transform', wideOnly: true,
      children: [
        { label: 'Scan a material', to: '/transform', note: 'Photograph waste, see what it can become' },
        { label: 'Transform Academy', to: '/transform/academy', note: 'Guided projects with sources' },
        { label: 'My projects', to: '/transform/academy?tab=mine', note: 'Progress and finished products' },
      ],
    },
    { label: t('nav.reels'), to: '/reels' },
    {
      label: t('nav.more'), to: '/more',
      children: [
        { label: t('nav.transform'), to: '/transform', note: 'Scan waste, learn what it can become' },
        { label: t('nav.ai'), to: '/ai', note: 'Identify materials and draft listings' },
        { label: t('nav.global'), to: '/global', note: 'Cross-border buyers and suppliers' },
        { label: t('nav.logistics'), to: '/logistics', note: 'Collection and delivery' },
        { label: t('nav.impact'), to: '/impact', note: 'Records, method and limits' },
        { label: t('nav.how'), to: '/how-it-works' },
        { label: t('nav.help'), to: '/help' },
        { label: t('nav.about'), to: '/about' },
      ],
    },
  ];

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
    setAccountOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!user) { setUnread(0); return; }
    let cancelled = false;
    api<{ unread: number }>('/notifications')
      .then((res) => { if (!cancelled) setUnread(res.unread); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user, location.pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenMenu(null);
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpenMenu(null); setAccountOpen(false); setMobileOpen(false); setSearchOpen(false); }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    searchRef.current?.focus();
    if (user) {
      api<{ history: { query: string }[] }>('/search/history')
        .then((res) => setRecent(res.history.map((h) => h.query)))
        .catch(() => setRecent([]));
    } else {
      setRecent([]);
    }
  }, [searchOpen, user]);

  // Suggestions arrive only after typing pauses, so the box does not fire a
  // request per keystroke.
  useEffect(() => {
    const term = query.trim();
    if (!searchOpen || term.length < 2) { setSuggest(null); return undefined; }
    const timer = setTimeout(() => {
      api<typeof suggest>(`/search/suggest?q=${encodeURIComponent(term)}`)
        .then((res) => setSuggest(res))
        .catch(() => setSuggest(null));
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setSearchOpen(false);
    setSuggest(null);
  };

  const openSearch = (term: string) => {
    setQuery(term);
    navigate(`/search?q=${encodeURIComponent(term)}`);
    setSearchOpen(false);
    setSuggest(null);
  };

  const signOut = async () => {
    await logout();
    navigate('/');
  };

  const active = (to: string) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to.split('?')[0]));

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-2 focus:z-[60] focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-sm">
        Skip to content
      </a>
      <div className="bg-[#1b2420] text-white/60 print:hidden">
        <div className="container-page flex h-9 items-center justify-between gap-4 text-[11.5px]">
          <p className="flex items-center gap-1.5 truncate">
            <Leaf size={12} className="shrink-0 text-lime" />
            <span className="truncate">{t('top.tagline')}</span>
          </p>
          <nav className="flex shrink-0 items-center gap-4" aria-label="Utility">
            <Link to="/help" className="hidden hover:text-white sm:block">{t('nav.help')}</Link>
            <Link to="/about" className="hidden hover:text-white sm:block">{t('nav.about')}</Link>
            <Link to="/contact" className="hidden hover:text-white sm:block">{t('nav.contact')}</Link>
            <LanguageMenu dark />
          </nav>
        </div>
      </div>

      <div className={`sticky top-0 z-50 border-b bg-white transition-shadow print:hidden ${scrolled ? 'border-line shadow-[0_6px_20px_-16px_rgba(12,42,32,0.5)]' : 'border-transparent'}`}>
        <div className="container-page flex h-[72px] items-center justify-between gap-4">
          <Logo responsive />

          <div ref={navRef} className="hidden items-center gap-0.5 lg:flex">
            {nav.map((item) => (
              <div key={item.label} className={item.wideOnly ? 'relative hidden xl:block' : 'relative'}>
                {item.children ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(openMenu === item.label ? null : item.label)}
                      onMouseEnter={() => setOpenMenu(item.label)}
                      aria-expanded={openMenu === item.label}
                      aria-haspopup="true"
                      className={`flex items-center gap-1 px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                        active(item.to) ? 'text-forest-900' : 'text-ink-2 hover:text-forest-800'
                      }`}
                    >
                      {item.label}
                      <ChevronDown size={13} className={`mt-0.5 text-muted transition-transform ${openMenu === item.label ? 'rotate-180' : ''}`} />
                      {active(item.to) && <span className="absolute inset-x-2.5 -bottom-[18px] h-[2px] bg-brand-600" />}
                    </button>
                    {openMenu === item.label && (
                      <div
                        onMouseLeave={() => setOpenMenu(null)}
                        className="absolute start-0 top-full z-50 mt-[18px] w-[300px] rounded-lg border border-line bg-white py-1.5 shadow-[0_24px_50px_-24px_rgba(12,42,32,0.45)]"
                      >
                        {item.children.map((child) => (
                          <Link
                            key={child.label + child.to}
                            to={child.to}
                            className="block px-3.5 py-2 hover:bg-cream"
                          >
                            <span className="block text-[12.5px] font-medium text-ink">{child.label}</span>
                            {child.note && <span className="mt-0.5 block text-[11px] leading-snug text-muted">{child.note}</span>}
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <NavLink
                    to={item.to}
                    className={({ isActive }) => `relative flex items-center px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                      isActive ? 'text-forest-900' : 'text-ink-2 hover:text-forest-800'
                    }`}
                  >
                    {item.label}
                    {active(item.to) && <span className="absolute inset-x-2.5 -bottom-[18px] h-[2px] bg-brand-600" />}
                  </NavLink>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setSearchOpen((v) => !v)} className="rounded-md p-2 text-ink-2 hover:bg-sand hover:text-ink" aria-label="Search" aria-expanded={searchOpen}>
              <Search size={18} />
            </button>
            <Link to="/account/saved" className="hidden rounded-md p-2 text-ink-2 hover:bg-sand hover:text-ink sm:block" aria-label="Saved items">
              <Bookmark size={18} />
            </Link>
            {user && (
              <Link to="/notifications" className="relative rounded-md p-2 text-ink-2 hover:bg-sand hover:text-ink" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
                <Bell size={18} />
                {unread > 0 && (
                  <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
            )}

            {user ? (
              <div className="relative ms-1" ref={accountRef}>
                <button
                  type="button"
                  onClick={() => setAccountOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-line py-1 pe-2 ps-1 hover:border-line-2"
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                >
                  <Avatar name={user.name} color={user.avatarColor} size={28} />
                  <span className="hidden max-w-[92px] truncate text-[12px] font-semibold sm:block">{user.name.split(' ')[0]}</span>
                  <ChevronDown size={12} className="text-muted" />
                </button>
                {accountOpen && (
                  <div className="absolute end-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-[0_24px_50px_-24px_rgba(12,42,32,0.45)]" role="menu">
                    <div className="border-b border-line px-3.5 py-2.5">
                      <p className="truncate text-[12.5px] font-semibold">{user.name}</p>
                      <p className="truncate text-[11px] text-muted">{user.email}</p>
                    </div>
                    <Link to="/dashboard" className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><LayoutDashboard size={14} /> {t('acct.dashboard')}</Link>
                    <Link to="/account/listings" className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><Package size={14} /> {t('acct.myListings')}</Link>
                    <Link to="/messages" className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><MessageSquare size={14} /> {t('acct.messages')}</Link>
                    {user.business && (
                      <Link to={`/business/${user.business.id}`} className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><Store size={14} /> {t('nav.business')}</Link>
                    )}
                    {user.role === 'admin' && (
                      <Link to="/admin" className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><Shield size={14} /> {t('nav.admin')}</Link>
                    )}
                    <Link to="/account/settings" className="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] hover:bg-cream" role="menuitem"><Settings size={14} /> {t('acct.settings')}</Link>
                    <button type="button" onClick={signOut} className="flex w-full items-center gap-2.5 border-t border-line px-3.5 py-2 text-start text-[12.5px] text-ink-2 hover:bg-cream" role="menuitem">
                      <LogOut size={14} /> {t('actions.signOut')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/signin" className="btn btn-primary btn-pill ms-1 h-9 px-3 text-[12.5px] min-[420px]:px-4" aria-label={t('actions.signIn')}>
                <User size={14} /> <span className="hidden min-[420px]:inline">{t('actions.signIn')}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-ink-2 hover:bg-sand lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-line bg-white">
            <form onSubmit={submitSearch} className="container-page flex items-center gap-2 py-3" role="search">
              <Search size={17} className="text-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { setSearchOpen(false); setSuggest(null); } }}
                placeholder={t('search.placeholder')}
                className="h-10 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#98a29b]"
                aria-label={t('search.title')}
                autoComplete="off"
                aria-expanded={!!suggest}
              />
              <button type="submit" className="btn btn-primary btn-sm">{t('actions.search')}</button>
              <button type="button" onClick={() => { setSearchOpen(false); setSuggest(null); }} className="rounded p-2 text-muted hover:bg-sand" aria-label={t('actions.close')}>
                <X size={16} />
              </button>
            </form>

            {(suggest || (!query.trim() && recent.length > 0)) && (
              <div className="container-page pb-3">
                <div className="max-w-2xl rounded-lg border border-line bg-white shadow-sm">
                  {suggest && suggest.concepts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
                      {suggest.concepts.map((concept) => (
                        <button
                          key={concept.key}
                          type="button"
                          onClick={() => (concept.href ? navigate(concept.href) : openSearch(concept.label))}
                          className="rounded-full bg-forest-50 px-2.5 py-1 text-[11.5px] font-medium text-forest-800 hover:bg-forest-100"
                        >
                          {concept.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {suggest && suggest.listings.length > 0 && (
                    <ul>
                      {suggest.listings.map((listing) => (
                        <li key={listing.publicId}>
                          <button
                            type="button"
                            onClick={() => { navigate(`/listings/${listing.publicId}`); setSearchOpen(false); }}
                            className="block w-full truncate px-3 py-2 text-start text-[12.5px] text-ink-2 hover:bg-cream"
                          >
                            {listing.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {suggest && suggest.listings.length === 0 && suggest.suggestions.length > 0 && (
                    <p className="px-3 py-2 text-[12px] text-muted">
                      {t('search.didYouMean')}{' '}
                      {suggest.suggestions.map((item, i) => (
                        <span key={item.term}>
                          {i > 0 && ', '}
                          <button type="button" onClick={() => openSearch(item.term)} className="font-semibold text-forest-800 hover:underline">
                            {item.label.toLowerCase()}
                          </button>
                        </span>
                      ))}
                    </p>
                  )}
                  {!query.trim() && recent.length > 0 && (
                    <div className="px-3 py-2">
                      <p className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">{t('search.recent')}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {recent.slice(0, 5).map((term) => (
                          <button key={term} type="button" onClick={() => openSearch(term)} className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink-2 hover:border-forest-300 hover:text-forest-800">
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[70] bg-white lg:hidden">
          <div className="flex h-[64px] items-center justify-between border-b border-line px-5">
            <Logo compact />
            <button type="button" onClick={() => setMobileOpen(false)} className="rounded p-2 text-ink-2 hover:bg-sand" aria-label="Close menu">
              <X size={20} />
            </button>
          </div>
          <div className="h-[calc(100vh-64px)] overflow-y-auto px-5 pb-24 pt-2">
            {nav.map((item) => (
              <div key={item.label} className="border-b border-line py-1">
                <Link to={item.to} className="flex items-center justify-between py-3 text-[15px] font-semibold text-ink">
                  {item.label}
                </Link>
                {item.children && (
                  <div className="pb-2 ps-1">
                    {item.children.map((child) => (
                      <Link key={child.label + child.to} to={child.to} className="block py-2 text-[13px] text-ink-2">
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="mt-5 flex items-center justify-between">
              <LanguageMenu align="start" />
              {!user && (
                <div className="flex gap-2">
                  <Link to="/signin" className="btn btn-outline btn-sm">{t('actions.signIn')}</Link>
                  <Link to="/register" className="btn btn-primary btn-sm">{t('actions.register')}</Link>
                </div>
              )}
            </div>
            {user && (
              <div className="mt-5 grid gap-2">
                <Link to="/dashboard" className="btn btn-dark btn-sm justify-start"><ShoppingBag size={14} /> {t('acct.dashboard')}</Link>
                <button type="button" onClick={signOut} className="btn btn-outline btn-sm justify-start"><LogOut size={14} /> {t('actions.signOut')}</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
