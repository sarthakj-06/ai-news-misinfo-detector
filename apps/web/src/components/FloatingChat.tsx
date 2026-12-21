import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageCircle, X, Send, Loader2, ExternalLink } from 'lucide-react';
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
  }, [messages, open]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setError(null);
    setInput('');
    setMessages((prev) => [...prev, { id: `tmp-${Date.now()}`, role: 'user', content: text }]);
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
      setError(maybe.response?.data?.error?.message ?? (isHi ? 'संदेश भेजने में त्रुटि' : 'Failed to send message'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-[4.75rem] md:bottom-5 right-3 md:right-5 z-40">
      {open ? (
        <div className="w-[calc(100vw-2rem)] sm:w-96 h-[460px] max-h-[80vh] bg-card border border-border rounded-2xl shadow-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-primary text-primary-foreground">
            <div>
              <p className="text-sm font-semibold">{isHi ? 'Verity सहायक' : 'Verity Assistant'}</p>
              <p className="text-[11px] opacity-90">
                {remaining !== null
                  ? isHi
                    ? `आज शेष: ${remaining} संदेश`
                    : `${remaining} messages left today`
                  : isHi
                    ? 'दावे की जांच, मदद और आपकी रिपोर्ट'
                    : 'Help, report finder & fact-check launcher'}
              </p>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="p-1 rounded hover:bg-white/15">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {messages.length === 0 && (
              <div className="text-muted-foreground bg-muted/50 rounded-lg p-3 space-y-1">
                <p className="font-medium text-foreground">{isHi ? 'नमस्ते! मैं कैसे मदद कर सकता हूँ?' : 'Hi! How can I help?'}</p>
                <p>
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
                  className={`max-w-[85%] rounded-xl px-3 py-2 whitespace-pre-wrap leading-relaxed ${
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
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    {isHi ? 'लाइव रिपोर्ट खोलें' : 'Open live fact-check report'}
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {isHi ? 'सोच रहा हूँ...' : 'Thinking...'}
              </div>
            )}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-2 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="underline shrink-0">{isHi ? 'बंद' : 'Dismiss'}</button>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={(e) => void send(e)} className="p-2.5 border-t border-border flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isHi ? 'सवाल या दावा लिखें...' : 'Ask a question or paste a claim...'}
              className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-xs"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="px-3 py-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
              aria-label="Send"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 text-sm font-medium"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden sm:inline">{isHi ? 'सहायक' : 'Assistant'}</span>
        </button>
      )}
    </div>
  );
}
