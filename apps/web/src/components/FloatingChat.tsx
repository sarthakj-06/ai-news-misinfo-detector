import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageCircle, X, Send, Loader2, ExternalLink, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  investigationId?: string | null;
}

export function FloatingChat() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const loadedRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || loadedRef.current) return;
    loadedRef.current = true;
    api
      .get<{ data: ChatMsg[] }>('/assistant/history')
      .then((res) => setMessages(res.data.data))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, busy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const sendMessage = async (text: string, appendUserBubble = true) => {
    if (!text || busy) return;
    setError(null);
    setLastFailedText(null);
    if (appendUserBubble) {
      setInput('');
      setMessages((prev) => [...prev, { id: `tmp-${Date.now()}`, role: 'user', content: text }]);
    }
    setBusy(true);
    try {
      const res = await api.post<{
        data: { id: string; reply: string; investigationId: string | null; remainingToday: number };
      }>('/assistant/chat', {
        message: text,
        language: isHi ? 'hi' : 'en',
      });
      setMessages((prev) => [
        ...prev,
        {
          id: res.data.data.id,
          role: 'assistant',
          content: res.data.data.reply,
          investigationId: res.data.data.investigationId,
        },
      ]);
      setRemaining(res.data.data.remainingToday);
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      setError(
        maybe.response?.data?.error?.message ??
          (isHi ? 'संदेश भेजने में त्रुटि' : 'Failed to send message'),
      );
      setLastFailedText(text);
    } finally {
      setBusy(false);
    }
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input.trim(), true);
  };

  return (
    <>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? 'Verity सहायक' : 'Verity Assistant'}
          className="fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 z-50 w-full sm:w-[24rem] h-[100dvh] sm:h-[32rem] sm:max-h-[80vh] bg-card border-0 sm:border border-border sm:rounded-2xl shadow-elevated flex flex-col overflow-hidden animate-fade-in"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-primary text-primary-foreground shrink-0">
            <div className="min-w-0">
              <p className="text-base sm:text-sm font-semibold truncate">
                {isHi ? 'Verity सहायक' : 'Verity Assistant'}
              </p>
              <p className="text-xs opacity-90 truncate">
                {remaining !== null
                  ? isHi
                    ? `आज शेष: ${remaining} संदेश`
                    : `${remaining} messages left today`
                  : isHi
                    ? 'दावे की जांच, मदद और आपकी रिपोर्ट'
                    : 'Help, report finder & fact-check launcher'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isHi ? 'चैट बंद करें' : 'Close chat'}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-lg hover:bg-white/15 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-base sm:text-sm">
            {messages.length === 0 && (
              <div className="text-muted-foreground bg-muted/50 border border-border rounded-xl p-4 space-y-1.5 text-sm">
                <p className="font-semibold text-foreground">
                  {isHi ? 'नमस्ते! मैं कैसे मदद कर सकता हूँ?' : 'Hi! How can I help?'}
                </p>
                <p className="whitespace-pre-line leading-relaxed">
                  {isHi
                    ? '• साइट या निर्णयों को समझें\n• अपनी पुरानी रिपोर्ट खोजें\n• कोई तथ्य-आधारित दावा लिखें — मैं जांच शुरू कर दूँगा।'
                    : '• Ask how verdicts & evidence strength work\n• Ask to find one of your past reports\n• Paste a factual claim to launch the real fact-check pipeline'}
                </p>
              </div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap leading-relaxed break-words ${
                    m.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-foreground'
                  }`}
                >
                  {m.content}
                </div>
                {m.investigationId && (
                  <Link
                    to={`/app/investigations/${m.investigationId}`}
                    onClick={() => setOpen(false)}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline min-h-[36px]"
                  >
                    {isHi ? 'लाइव रिपोर्ट खोलें' : 'Open live fact-check report'}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                {isHi ? 'सोच रहा हूँ...' : 'Thinking...'}
              </div>
            )}
            {error && (
              <div role="alert" className="tone-contradicted border rounded-xl p-3 text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{error}</span>
                {lastFailedText && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedText, false)}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg border border-current/30 bg-card text-foreground text-xs font-semibold shrink-0 hover:bg-muted"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isHi ? 'पुनः प्रयास' : 'Retry'}
                  </button>
                )}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={send}
            className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-border flex gap-2 bg-card shrink-0"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isHi ? 'सवाल या दावा लिखें...' : 'Ask a question or paste a claim...'}
              aria-label={isHi ? 'संदेश लिखें' : 'Type a message'}
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-input bg-background text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 shrink-0"
              aria-label={isHi ? 'भेजें' : 'Send'}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        <div className="fixed bottom-[4.75rem] md:bottom-5 right-3 md:right-5 z-40">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={isHi ? 'Verity सहायक खोलें' : 'Open Verity Assistant'}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] min-w-[48px] px-4 rounded-full bg-primary text-primary-foreground shadow-elevated hover:opacity-90 transition-opacity text-sm font-semibold"
          >
            <MessageCircle className="w-5 h-5" />
            <span className="hidden sm:inline">{isHi ? 'सहायक' : 'Assistant'}</span>
          </button>
        </div>
      )}
    </>
  );
}
