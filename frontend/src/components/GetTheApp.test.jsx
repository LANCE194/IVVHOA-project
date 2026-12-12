import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import GetTheApp, { detectDevice, shouldShowGetTheApp, APK_URL } from './GetTheApp.jsx';

describe('GetTheApp', () => {
  afterEach(() => { delete window.electronAPI; delete window.IVVHOAAndroid; });

  it('tells phones apart', () => {
    expect(detectDevice('Mozilla/5.0 (Linux; Android 14; SM-A146P)')).toBe('android');
    expect(detectDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('ios');
    expect(detectDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios'); // iPad
    expect(detectDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('other');
  });

  it('is hidden in the desktop app and inside the phone apps', () => {
    expect(shouldShowGetTheApp(window)).toBe(true);
    window.electronAPI = {};
    expect(shouldShowGetTheApp(window)).toBe(false);
    delete window.electronAPI;
    window.IVVHOAAndroid = {};
    expect(shouldShowGetTheApp(window)).toBe(false);
  });

  it('offers the Android download in a browser', () => {
    render(<GetTheApp />);
    const link = screen.getByText('Download for Android');
    expect(link.getAttribute('href')).toBe(APK_URL);
    expect(screen.getByText('On iPhone or iPad?')).toBeTruthy();
  });

  it('shows nothing in the desktop app', () => {
    window.electronAPI = {};
    const { container } = render(<GetTheApp />);
    expect(container.innerHTML).toBe('');
  });
});
