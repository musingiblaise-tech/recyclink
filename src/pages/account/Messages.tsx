import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Send } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { money, timeAgo } from '../../lib/format';
import { AccountShell } from '../../components/AccountShell';
import { Avatar, EmptyState, LoadingBlock, Spinner } from '../../components/ui';

type Conversation = {
  publicId: string; subject: string; unread: number; lastMessage: string | null; lastAt: string;
  other: { name: string; publicId: string }; listing: { title: string; publicId: string; image: string | null } | null;
};
type Thread = {
  conversation: {
    publicId: string; subject: string;
    other: { name: string; publicId: string; avatarColor: string } | null;
    listing: { publicId: string; title: string; price: number | null; currency: string; image: string | null } | null;
    messages: { id: number; body: string; createdAt: string; senderId: number; sender: { name: string; avatarColor: string } }[];
  };
};

export default function Messages() {
  const { publicId } = useParams();
  const { user } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [list, setList] = useState<Conversation[] | null>(null);
  const [thread, setThread] = useState<Thread['conversation'] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  useEffect(() => {
    api<{ conversations: Conversation[] }>('/conversations')
      .then((res) => {
        setList(res.conversations);
        if (!publicId && res.conversations[0]) navigate(`/messages/${res.conversations[0].publicId}`, { replace: true });
      })
      .catch(() => setList([]));
  }, []);

  const loadThread = (id: string, silent = false) => {
    if (!silent) setThread(null);
    api<Thread>(`/conversations/${id}`)
      .then((res) => setThread(res.conversation))
      .catch(() => { if (!silent) setThread(null); });
  };
  useEffect(() => { if (publicId) loadThread(publicId); }, [publicId]);

  // Poll while the tab is visible so replies from the other side appear without
  // a reload. Silent refreshes keep the thread on screen instead of blanking it.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      api<{ conversations: Conversation[] }>('/conversations')
        .then((res) => setList(res.conversations))
        .catch(() => {});
      if (!publicId) return;
      api<Thread>(`/conversations/${publicId}`)
        .then((res) => setThread((prev) => (prev && prev.messages.length === res.conversation.messages.length ? prev : res.conversation)))
        .catch(() => {});
    };
    const id = window.setInterval(refresh, 7000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, [publicId]);

  // Follow new messages only when the reader is already at the bottom.
  useEffect(() => {
    const box = boxRef.current;
    if (box && atBottom.current) box.scrollTop = box.scrollHeight;
  }, [thread?.messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !publicId) return;
    setSending(true);
    try {
      await api(`/conversations/${publicId}/messages`, { method: 'POST', body: { body: text.trim() } });
      setText('');
      loadThread(publicId, true);
      api<{ conversations: Conversation[] }>('/conversations').then((res) => setList(res.conversations)).catch(() => {});
    } catch (err: any) { push(err.message, 'error'); } finally { setSending(false); }
  };

  return (
    <AccountShell title="Messages" sub="Every conversation keeps its listing reference, so the material being discussed is always visible.">
      {!list ? <LoadingBlock /> : list.length === 0 ? (
        <div className="rounded-[7px] border border-line bg-white">
          <EmptyState title="No conversations yet" body="Contact a seller from any listing, or reply to an enquiry on your own listing." action={<Link to="/marketplace" className="btn btn-outline btn-sm mt-1">Find a listing</Link>} />
        </div>
      ) : (
        <div className="grid overflow-hidden rounded-[7px] border border-line bg-white lg:grid-cols-[300px_1fr]">
          <div className={`border-line lg:border-e ${publicId ? 'hidden lg:block' : ''}`}>
            <div className="border-b border-line px-3.5 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">{list.length} conversations</p>
            </div>
            <ul className="max-h-[560px] overflow-y-auto">
              {list.map((c) => (
                <li key={c.publicId}>
                  <Link to={`/messages/${c.publicId}`} className={`block border-b border-line px-3.5 py-3 hover:bg-cream ${publicId === c.publicId ? 'bg-brand-50/60' : ''}`}>
                    <div className="flex items-center gap-2">
                      <Avatar name={c.other?.name} size={26} />
                      <p className="min-w-0 flex-1 truncate text-[12px] font-semibold">{c.other?.name || 'SUKURA user'}</p>
                      <span className="shrink-0 text-[9.5px] text-muted">{timeAgo(c.lastAt)}</span>
                    </div>
                    <p className="mt-1 truncate text-[10.5px] text-muted">{c.listing?.title || c.subject}</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-[11px] text-ink-2">{c.lastMessage || 'No messages yet'}</p>
                      {c.unread > 0 && <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">{c.unread}</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={publicId ? 'flex min-h-[520px] flex-col' : 'hidden lg:flex lg:min-h-[520px] lg:flex-col'}>
            {!thread ? <LoadingBlock /> : (
              <>
                <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                  <Link to="/messages" className="rounded p-1 text-muted lg:hidden" aria-label="Back to conversations"><ArrowLeft size={16} className="flip-x" /></Link>
                  <Avatar name={thread.other?.name} color={thread.other?.avatarColor} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold">{thread.other?.name}</p>
                    <p className="truncate text-[10px] text-muted">{thread.subject}</p>
                  </div>
                  {thread.listing && (
                    <Link to={`/listings/${thread.listing.publicId}`} className="hidden items-center gap-2 rounded-[4px] border border-line px-2 py-1 hover:bg-cream sm:flex">
                      {thread.listing.image && <img src={thread.listing.image} alt="" className="h-7 w-8 rounded object-cover" />}
                      <span className="max-w-[160px] truncate text-[10.5px]">{thread.listing.title}</span>
                      <span className="text-[10px] font-semibold text-brand-700">{thread.listing.price != null ? money(thread.listing.price, thread.listing.currency) : ''}</span>
                    </Link>
                  )}
                </div>

                <div
                  ref={boxRef}
                  onScroll={(e) => {
                    const box = e.currentTarget;
                    atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
                  }}
                  className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
                  style={{ maxHeight: 460 }}
                >
                  {thread.messages.map((m) => {
                    const mine = m.senderId === user?.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] rounded-[8px] px-3 py-2 text-[12px] leading-relaxed ${mine ? 'bg-forest-900 text-white' : 'border border-line bg-cream text-ink-2'}`}>
                          <p className="whitespace-pre-line">{m.body}</p>
                          <p className={`mt-1 text-[9px] ${mine ? 'text-white/40' : 'text-muted'}`}>{timeAgo(m.createdAt)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={send} className="flex items-center gap-2 border-t border-line px-3 py-2.5">
                  <label htmlFor="message-input" className="sr-only">Message</label>
                  <input id="message-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" className="input h-9" />
                  <button type="submit" className="btn btn-primary h-9 px-3.5" disabled={sending || !text.trim()} aria-label="Send message">
                    {sending ? <Spinner size={13} /> : <Send size={15} />}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </AccountShell>
  );
}
