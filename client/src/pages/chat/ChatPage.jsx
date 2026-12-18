import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { api, toQuery } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ErrorNote, LoadMoreButton } from '../../components/ui.jsx';
import { errorText, formatWhen } from '../../format.js';
import { BOOKING_STATUS } from '../../labels.js';

export default function ChatPage() {
  const { chatId } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const tutorId = params.get('tutorId');
  const { user } = useAuth();
  const [chats, setChats] = useState([]);
  const [chatCursor, setChatCursor] = useState(null);
  const [pickedId, setPickedId] = useState(null);
  const activeId = chatId ? Number(chatId) : pickedId;
  const [messages, setMessages] = useState([]);
  const [messageCursor, setMessageCursor] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let live = true;
    api('/chats?limit=20')
      .then((data) => {
        if (!live) return;
        const rows = data.items || [];
        setChats(rows);
        setChatCursor(data.next_cursor);
        if (!chatId && tutorId) {
          const match = rows.find((chat) => String(chat.peer_id) === String(tutorId));
          if (match) setPickedId(match.id);
        }
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [chatId, tutorId]);

  useEffect(() => {
    if (!activeId) return undefined;
    let live = true;
    api(`/chats/${activeId}/messages?limit=30`)
      .then((data) => {
        if (!live) return;
        setMessages(data.items || []);
        setMessageCursor(data.next_cursor);
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [activeId]);

  const active = chats.find((chat) => chat.id === activeId) || null;
  const closed = active && (active.booking_status === 'REJECTED' || active.booking_status === 'CANCELLED');
  const base = location.pathname.startsWith('/tutor') ? '/tutor' : '/student';

  async function showMoreChats() {
    setLoadingMore(true);
    try {
      const data = await api(`/chats${toQuery({ cursor: chatCursor, limit: 20 })}`);
      setChats((current) => [...current, ...(data.items || [])]);
      setChatCursor(data.next_cursor);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function showOlder() {
    setLoadingMore(true);
    try {
      const data = await api(`/chats/${activeId}/messages${toQuery({ cursor: messageCursor, limit: 30 })}`);
      setMessages((current) => [...(data.items || []), ...current]);
      setMessageCursor(data.next_cursor);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const value = text.trim();
    if (!value || !activeId) return;
    setPending(true);
    setError('');
    try {
      const message = await api(`/chats/${activeId}/messages`, {
        method: 'POST',
        body: { text: value },
      });
      setMessages((current) => [...current, message]);
      setText('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="chat-layout">
      <aside className="card stack">
        <h2>Диалоги</h2>
        {chats.length === 0 ? <p className="muted">Переписка появится после заявки на занятие.</p> : null}
        <ul className="plain-list">
          {chats.map((chat) => (
            <li key={chat.id}>
              <Link className={chat.id === activeId ? 'active-chat' : ''} to={`${base}/chat/${chat.id}`}>
                {chat.peer_name}
                <span className="muted"> · {BOOKING_STATUS[chat.booking_status] || chat.booking_status}</span>
              </Link>
            </li>
          ))}
        </ul>
        <LoadMoreButton visible={Boolean(chatCursor)} pending={loadingMore} onClick={showMoreChats} />
        {tutorId && !chats.some((chat) => String(chat.peer_id) === String(tutorId)) ? (
          <p className="muted">С этим преподавателем чата ещё нет. Он открывается вместе с заявкой.</p>
        ) : null}
      </aside>
      <div className="card stack">
        {!activeId ? <p>Выберите диалог.</p> : (
          <>
            <h2>{active?.peer_name || 'Переписка'}</h2>
            {active ? <p className="muted">Заявка: {BOOKING_STATUS[active.booking_status]}</p> : null}
            <LoadMoreButton visible={Boolean(messageCursor)} pending={loadingMore} onClick={showOlder} />
            <ul className="messages">
              {messages.map((message) => (
                <li key={message.id} className={message.sender_id === user?.id ? 'mine' : ''}>
                  <p>{message.text}</p>
                  <time dateTime={message.created_at}>{formatWhen(message.created_at)}</time>
                </li>
              ))}
            </ul>
            {closed ? <p>Чат закрыт: заявка отклонена или отменена.</p> : (
              <form className="stack" onSubmit={send}>
                <label>
                  Сообщение
                  <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} maxLength={4000} />
                </label>
                <button type="submit" className="button primary" disabled={pending || !text.trim()}>Отправить</button>
              </form>
            )}
          </>
        )}
        <ErrorNote>{error}</ErrorNote>
      </div>
    </section>
  );
}
