import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { Link } from 'react-router-dom';
import { FONT_SIZE_PRESETS, applyFontSize, cacheFontSize } from '../fontSize.js';
import CloudSyncCard from '../components/CloudSyncCard.jsx';
import StorageCard from '../components/StorageCard.jsx';
import MessagingCard from '../components/MessagingCard.jsx';

import { useAuth } from '../context/AuthContext.jsx';
import { isAdmin } from '../utils/permissions.js';

const PAGE_KEYS = ['penalty_late_amount', 'penalty_absent_amount', 'penalty_currency', 'session_timeout_minutes', 'ui_font_size'];

export default function Settings() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const canEditFontSize = admin || user?.role === 'secretary' || user?.role === 'treasurer';
  const [values, setValues] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getSettings()
      .then((d) => {
        setValues(d.settings);
        if (d.settings.ui_font_size) {
          applyFontSize(d.settings.ui_font_size);
          cacheFontSize(d.settings.ui_font_size);
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  function set(key, value) {
    setValues((v) => ({ ...v, [key]: value }));
    setSaved(false);
  }

  async function handleFontSize(size) {
    applyFontSize(size);
    cacheFontSize(size);
    setValues((v) => ({ ...v, ui_font_size: size }));
    try {
      await api.updateSettings({ ui_font_size: size });
    } catch (err) {
      console.error('Font size update failed:', err);
      setError(err.message);
      applyFontSize(values.ui_font_size || '14');
      setValues((v) => ({ ...v, ui_font_size: values.ui_font_size || '14' }));
    }
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      // Only the fields this page edits; the Email & SMS card saves its own.
      // Secretary and treasurer can only change the font size.
      const keys = admin ? PAGE_KEYS : ['ui_font_size'];
      const own = Object.fromEntries(keys.map((k) => [k, values[k]]).filter(([, v]) => v !== undefined));
      const { settings } = await api.updateSettings(own);
      setValues(settings);
      if (settings.ui_font_size) {
        applyFontSize(settings.ui_font_size);
        cacheFontSize(settings.ui_font_size);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!values) return <div style={{ padding: 24 }}>{error || 'Loading…'}</div>;

  const currentSize = values.ui_font_size || '14';

  return (
    <div style={{ padding: 24, maxWidth: 700, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <h1 style={{ margin: 0 }}>Settings</h1>
        {canEditFontSize && (
          <button className="btn" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        )}
      </div>
      {!canEditFontSize && (
        <p style={{ color: 'var(--ivgva-muted)', fontSize: 13 }}>
          View only — you do not have permission to change settings.
        </p>
      )}
      <p style={{ color: 'var(--ivgva-muted)', fontSize: 14 }}>
        Changes take effect immediately — no server restart needed.
      </p>

      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
      {saved && <p style={{ color: 'var(--ivgva-green-dark)', fontSize: 13 }}>Saved.</p>}

      {/* Penalty Rules */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Penalty Rules</h3>
        {[
          { key: 'penalty_late_amount', label: 'Late amount', type: 'number' },
          { key: 'penalty_absent_amount', label: 'Absent amount', type: 'number' },
          { key: 'penalty_currency', label: 'Currency', type: 'text' }
        ].map((field) => (
          <div key={field.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14, gap: 12 }}>
            <span style={{ fontWeight: 600, flexShrink: 0 }}>{field.label}</span>
            <input
              className="input"
              type={field.type}
              value={values[field.key] ?? ''}
              onChange={(e) => set(field.key, e.target.value)}
              disabled={!admin}
              style={{ maxWidth: 260 }}
            />
          </div>
        ))}
      </div>

      {!admin && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>My account</h3>
          <Link to="/change-password" className="btn-outline" style={{ textDecoration: 'none' }}>Change my password</Link>
        </div>
      )}

      {admin && (<>
      {/* Security */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Security</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, gap: 12 }}>
          <span>
            <span style={{ fontWeight: 600, display: 'block' }}>Sign out after inactivity (minutes)</span>
            <span style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>For shared computers. 0 turns it off. The Live Attendance screen never signs out.</span>
          </span>
          <input
            className="input"
            type="number"
            min="0"
            value={values.session_timeout_minutes ?? '30'}
            onChange={(e) => set('session_timeout_minutes', e.target.value)}
            style={{ maxWidth: 120 }}
          />
        </div>
      </div>

      {/* Accounts */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Accounts</h3>
        <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 0 }}>
          Create logins for the secretary, treasurer and members, reset passwords or disable accounts.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/users" className="btn" style={{ textDecoration: 'none' }}>Manage user accounts</Link>
          <Link to="/change-password" className="btn-outline" style={{ textDecoration: 'none' }}>Change my password</Link>
        </div>
      </div>

      <MessagingCard />
      <CloudSyncCard />
      <StorageCard />
      </>)}

      {/* Display */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Display</h3>
        <div style={{ padding: '10px 0', fontSize: 14 }}>
          <span style={{ fontWeight: 600, display: 'block', marginBottom: 10 }}>Font Size</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {FONT_SIZE_PRESETS.map((preset) => {
              const isActive = currentSize === preset.value;
              return (
                <button
                  key={preset.value}
                  className={isActive ? 'btn-active' : 'btn-outline'}
                  title={preset.title}
                  onClick={() => handleFontSize(preset.value)}
                  disabled={!canEditFontSize}
                  style={{ minWidth: 56, textAlign: 'center' }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--ivgva-muted)' }}>
            Current: {currentSize}px
          </p>
        </div>
      </div>
    </div>
  );
}
