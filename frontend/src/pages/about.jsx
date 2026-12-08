import React from 'react';
import logo from '../assets/village-removebg-preview.png';

const APP_VERSION = '2.0.0';

export default function About() {
  return (
    <div style={{ padding: 24, maxWidth: 700, margin: '0 auto' }}>
      <h1 style={{ margin: 0 }}>About</h1>
      <p style={{ color: 'var(--ivgva-muted)', fontSize: 14 }}>
        Information about this application and its contributors.
      </p>

      {/* App Identity */}
      <div className="card" style={{ marginBottom: 16, textAlign: 'center', padding: '28px 24px' }}>
        <img
          src={logo}
          alt="IVVHOA Logo"
          style={{ width: 72, height: 72, objectFit: 'contain', marginBottom: 12 }}
        />
        <h2 style={{
          margin: 0,
          fontFamily: 'var(--font-display)',
          background: 'var(--ivgva-gradient-brand)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent'
        }}>
          IVVHOA AttendTrack
        </h2>
        <p style={{ margin: '6px 0 0', color: 'var(--ivgva-muted)', fontSize: 13 }}>
          Version {APP_VERSION}
        </p>
      </div>

      {/* Description */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>About the System</h3>
        <p style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 0 }}>
          IVVHOA AttendTrack is a desktop attendance management system built for the
          association's officers and members. It streamlines event management, live QR-based
          attendance scanning, penalty and fee tracking, analytics, and reporting — all in one place.
        </p>
      </div>

      {/* Credits */}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Credits</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 }}>
          <span style={{ fontWeight: 600 }}>Developed by</span>
          <span>Val Wenie B. Macua · Jay E. Bodiongan</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 }}>
          <span style={{ fontWeight: 600 }}>Developed for</span>
          <span>IVVHOA</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--ivgva-border)', fontSize: 14 }}>
          <span style={{ fontWeight: 600 }}>Built with</span>
          <span>Electron · React · Node.js · SQLite</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 14 }}>
          <span style={{ fontWeight: 600 }}>© {new Date().getFullYear()}</span>
          <span>All rights reserved</span>
        </div>
      </div>
    </div>
  );
}
