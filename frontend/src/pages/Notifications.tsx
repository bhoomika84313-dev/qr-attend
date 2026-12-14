import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { fmtDateTime } from "../lib/format";

interface Item {
  id: number;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

function announce() {
  window.dispatchEvent(new Event("qrattend-notifications-changed"));
}

export default function Notifications() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ unread: number; items: Item[] }>("/api/notifications");
      setItems(r.items);
      setUnread(r.unread);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(item: Item) {
    if (item.is_read) return;
    try {
      await api(`/api/notifications/${item.id}/read`, { body: {} });
      await load();
      announce();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function markAll() {
    try {
      await api("/api/notifications/read-all", { body: {} });
      await load();
      announce();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1 className="page-title">Notifications</h1>
        {unread > 0 && <button className="btn btn-outline btn-sm" onClick={markAll}>Mark all as read</button>}
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {items !== null && items.length === 0 && (
        <div className="card center-text empty"><p className="muted">You have no notifications.</p></div>
      )}
      {items?.map((n) => (
        <button type="button" key={n.id} className={n.is_read ? "note" : "note unread"} onClick={() => markRead(n)}>
          <strong>{n.title}</strong>
          <span>{n.message}</span>
          <small>{fmtDateTime(n.created_at)}</small>
        </button>
      ))}
    </div>
  );
}
