import { Link } from 'react-router-dom';
import { Leaf, Mail, MapPin } from 'lucide-react';
import { Logo } from './Brand';
import { LanguageMenu } from './LanguageMenu';
import { useI18n } from '../lib/i18n';

const groups = [
  {
    title: 'footer.marketplace',
    links: [
      ['footer.materials', '/marketplace'], ['footer.recycledProducts', '/marketplace?kind=product'],
      ['footer.fashion', '/fashion'], ['footer.designers', '/designers'], ['footer.sell', '/sell'],
    ],
  },
  {
    title: 'footer.platform',
    links: [
      ['footer.ai', '/ai'], ['footer.intelligence', '/intelligence'], ['footer.reels', '/reels'],
      ['footer.logistics', '/logistics'], ['footer.impact', '/impact'], ['footer.global', '/global'],
    ],
  },
  {
    title: 'footer.company',
    links: [
      ['footer.about', '/about'], ['footer.howItWorks', '/how-it-works'], ['footer.businessDir', '/businesses'],
      ['footer.contact', '/contact'], ['footer.credits', '/credits'],
    ],
  },
  {
    title: 'footer.support',
    links: [
      ['footer.help', '/help'], ['footer.verification', '/business#verification'],
      ['footer.safety', '/help#safety'], ['footer.terms', '/legal/terms'], ['footer.privacy', '/legal/privacy'],
    ],
  },
];

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="bg-forest-950 text-white/70 print:hidden">
      <div className="container-page py-14">
        <div className="grid gap-10 lg:grid-cols-[1.35fr_repeat(4,minmax(0,1fr))]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-white/55">
              {t('footer.tagline')}
            </p>
            <div className="mt-5 space-y-2 text-[12px] text-white/50">
              <p className="flex items-center gap-2"><MapPin size={13} /> Kigali, Rwanda</p>
              <p className="flex items-center gap-2"><Mail size={13} /> support@sukura.rw</p>
            </div>
            <div className="mt-5">
              <LanguageMenu dark align="start" />
            </div>
          </div>
          {groups.map((group) => (
            <div key={group.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">{t(group.title)}</h3>
              <ul className="mt-3.5 space-y-2.5">
                {group.links.map(([label, to]) => (
                  <li key={label}>
                    <Link to={to} className="text-[12.5px] text-white/65 transition-colors hover:text-white">{t(label)}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-white/10 pt-6 text-[11.5px] text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} SUKURA. {t('footer.rights')}</p>
          <p className="flex items-center gap-1.5">
            <Leaf size={12} className="text-lime" />
            {t('footer.pilot')}
          </p>
          <div className="flex gap-4">
            <Link to="/legal/terms" className="hover:text-white">{t('common.details')}</Link>
            <Link to="/legal/privacy" className="hover:text-white">{t('footer.privacy')}</Link>
            <Link to="/legal/cookies" className="hover:text-white">{t('footer.cookies')}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
