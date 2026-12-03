import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import Alert from '../components/Alert';
import SecondaryButton from '../components/SecondaryButton';
import { getSolarChannel, saveSolarChannel } from '../services/monitoringService';

// Compact settings panel; existing monitoring cards, charts and layout remain unchanged.
export default function SolarChannelSettings() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [channelId, setChannelId] = useState('');
  const [readKey, setReadKey] = useState('');
  const [deviceName, setDeviceName] = useState('My Solar Panel');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    getSolarChannel(token).then((data) => {
      if (!active) return;
      setConnected(Boolean(data.connected));
      setChannelId(data.channel_id || '');
      setDeviceName(data.device_name || 'My Solar Panel');
    }).catch((error) => { if (active) setMessage(error?.message || 'Unable to load your solar panel connection.'); });
    return () => { active = false; };
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const result = await saveSolarChannel(token, {
        channel_id: channelId.trim(), read_api_key: readKey.trim(), device_name: deviceName.trim() || 'My Solar Panel',
      });
      setConnected(result.connected);
      setReadKey('');
      setMessage('Solar panel connected successfully.');
    } catch (error) {
      setMessage(error.detail || error.message || 'Could not connect this ThingSpeak channel.');
    } finally { setBusy(false); }
  };

  return (
    <section className="mb-4 rounded-xl border border-helio-border bg-helio-panel p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-helio-text">Your Solar Panel Connection</h2>
          <p className="mt-1 text-xs text-helio-muted">Connect your private ThingSpeak channel to view your own readings.</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs ${connected ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
          {connected ? 'Connected' : 'Not connected'}
        </span>
      </div>
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="text-xs text-helio-muted">ThingSpeak Channel ID
          <input required inputMode="numeric" value={channelId} onChange={(e) => setChannelId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-helio-border bg-helio-bg px-3 py-2 text-sm text-helio-text outline-none focus:border-emerald-500" placeholder="e.g. 3595319" />
        </label>
        <label className="text-xs text-helio-muted">Read API Key
          <input required type="password" value={readKey} onChange={(e) => setReadKey(e.target.value)}
            className="mt-1 w-full rounded-lg border border-helio-border bg-helio-bg px-3 py-2 text-sm text-helio-text outline-none focus:border-emerald-500" placeholder="Enter private read key" autoComplete="off" />
        </label>
        <label className="text-xs text-helio-muted">Solar Panel Name
          <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-helio-border bg-helio-bg px-3 py-2 text-sm text-helio-text outline-none focus:border-emerald-500" placeholder="My Solar Panel" />
        </label>
        <div className="md:col-span-3 flex items-center gap-3">
          <SecondaryButton type="submit" disabled={busy}>{busy ? 'Saving…' : connected ? 'Update Connection' : 'Connect Solar Panel'}</SecondaryButton>
          {message && <span className="text-xs text-helio-muted">{message}</span>}
        </div>
      </form>
      <p className="mt-2 text-[11px] text-helio-muted">Your Read API Key is stored server-side and is never returned to the browser. Use a private ThingSpeak channel.</p>
    </section>
  );
}
