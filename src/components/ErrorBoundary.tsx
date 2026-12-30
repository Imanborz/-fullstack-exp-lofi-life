import React from 'react';

// Last-resort guard: a render crash (e.g. corrupt saved state from an
// older version) must never leave a blank white page. Offer a reload,
// and a stronger recovery that clears this site's saved settings.
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('App crashed:', error);
  }

  private clearAndReload = () => {
    try {
      const prefixes = [
        'alive-', 'favourite-', 'room-', 'clock-', 'calendar-',
        'prayerMat-', 'quran-', 'bukhariBook-', 'muslimBook-',
        'soundControls-', 'controls-', 'quran_surah_', 'mt-cache',
      ];
      const keys = [
        'ambient-enabled', 'masterVolume-v2', 'masterVolume-default-50-v1', 'isMasterMuted',
        'room-sound-volumes-v2', 'app-language', 'selectedTheme',
        'quran-volume', 'quran_cache_cleared',
      ];
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (keys.includes(k) || prefixes.some((p) => k.startsWith(p)))) {
          localStorage.removeItem(k);
        }
      }
      sessionStorage.removeItem('room-selector-state-v1');
    } catch { /* storage unavailable — reload anyway */ }
    window.location.reload();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        padding: 24, textAlign: 'center', fontFamily: 'system-ui, sans-serif',
      }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Islamic Lofi Rooms</h1>
        <p style={{ margin: 0, maxWidth: 420 }}>
          Something went wrong loading the site — this can happen with
          saved settings from an older version. Reloading usually fixes it.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            onClick={() => window.location.reload()}
            style={{ padding: '10px 18px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 15 }}
          >
            Reload
          </button>
          <button
            onClick={this.clearAndReload}
            style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #999', background: 'transparent', cursor: 'pointer', fontSize: 15 }}
          >
            Clear saved settings &amp; reload
          </button>
        </div>
      </div>
    );
  }
}
