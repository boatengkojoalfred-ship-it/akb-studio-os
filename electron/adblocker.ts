import { WebContents } from 'electron';

export class AdBlocker {
  private profileBlockedCounts: Map<string, number> = new Map();
  private profileEnabledState: Map<string, boolean> = new Map();

  // Known Ad, Tracker, and Analytics domains
  private blockedDomains: Set<string> = new Set([
    'doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'adservice.google.com',
    'pagead2.googlesyndication.com',
    'google-analytics.com',
    'analytics.google.com',
    'adnxs.com',
    'adroll.com',
    'scorecardresearch.com',
    'quantserve.com',
    'taboola.com',
    'outbrain.com',
    'criteo.com',
    'criteo.net',
    'popads.net',
    'popcash.net',
    'propellerads.com',
    'exoclick.com',
    'trafficjunky.com',
    'serving-sys.com',
    'rubiconproject.com',
    'pubmatic.com',
    'casalemedia.com',
    'openx.net',
    'bidswitch.net',
    'smartadserver.com',
    'sharethrough.com',
    'contextweb.com',
    'yieldmo.com',
    'advertising.com',
    'adcolony.com',
    'unityads.unity3d.com',
    'vungle.com',
    'applovin.com',
    'inmobi.com',
    'admob.com',
    'adform.net',
    'zemanta.com',
    'revcontent.com',
    'mgid.com',
    'media.net',
    'lijit.com',
    'adtechus.com',
    'serving-sys.com',
  ]);

  // Specific path and query patterns to block (e.g. YouTube ad beacons)
  private blockedPatterns: RegExp[] = [
    /youtube\.com\/api\/stats\/ads/i,
    /youtube\.com\/pagead\//i,
    /youtube\.com\/ptracking/i,
    /youtube\.com\/get_midroll_info/i,
    /facebook\.com\/tr\/\?/i,
    /connect\.facebook\.net\/.*\/fbevents\.js/i,
    /tiktok\.com\/api\/ad\//i,
  ];

  public isEnabled(profileId: string): boolean {
    if (!this.profileEnabledState.has(profileId)) {
      this.profileEnabledState.set(profileId, true);
    }
    return this.profileEnabledState.get(profileId)!;
  }

  public setEnabled(profileId: string, enabled: boolean) {
    this.profileEnabledState.set(profileId, enabled);
  }

  public getBlockedCount(profileId: string): number {
    return this.profileBlockedCounts.get(profileId) || 0;
  }

  public resetBlockedCount(profileId: string) {
    this.profileBlockedCounts.set(profileId, 0);
  }

  public incrementBlocked(profileId: string): number {
    const current = this.getBlockedCount(profileId);
    const updated = current + 1;
    this.profileBlockedCounts.set(profileId, updated);
    return updated;
  }

  public shouldBlockUrl(url: string, profileId: string = 'default'): boolean {
    if (!this.isEnabled(profileId)) {
      return false;
    }

    try {
      const lower = url.toLowerCase();

      // CRITICAL: NEVER block googlevideo.com, ytimg.com, or youtube.com/s/player
      // (blocking these causes YouTube's video player frame to turn white or fail)
      if (
        lower.includes('googlevideo.com') ||
        lower.includes('ytimg.com') ||
        lower.includes('youtube.com/s/player')
      ) {
        return false;
      }

      const parsed = new URL(url);
      const hostname = parsed.hostname.toLowerCase();

      // Check domain matches
      for (const domain of this.blockedDomains) {
        if (hostname === domain || hostname.endsWith('.' + domain)) {
          return true;
        }
      }

      // Check regex path / query patterns
      for (const pattern of this.blockedPatterns) {
        if (pattern.test(url)) {
          return true;
        }
      }
    } catch {
      // Invalid URL syntax
    }

    return false;
  }

  public getCosmeticCss(): string {
    return `
      .ytp-ad-module,
      .ytp-ad-overlay-container,
      .ytp-ad-player-overlay,
      .ytp-ad-preview-container,
      .ytp-ad-action-interstitial,
      .video-ads,
      #player-ads,
      ytd-ad-slot-renderer,
      ytd-banner-promo-renderer,
      ytd-in-feed-ad-layout-renderer,
      ytd-action-companion-ad-renderer,
      ytd-promoted-video-renderer,
      ytd-promoted-sparkles-web-renderer,
      #masthead-ad,
      .ad-showing,
      [class*="sponsored-post"],
      [class*="promoted-item"],
      div[id^="google_ads_iframe"],
      iframe[src*="doubleclick"],
      iframe[src*="googlesyndication"],
      div[class*="-ad-banner"],
      div[id*="-ad-banner"] {
        display: none !important;
        visibility: hidden !important;
        height: 0 !important;
        width: 0 !important;
        pointer-events: none !important;
      }
    `;
  }

  public injectCosmeticFilter(wc: WebContents, profileId: string = 'default') {
    if (!this.isEnabled(profileId)) return;
    try {
      if (!wc.isDestroyed()) {
        wc.insertCSS(this.getCosmeticCss()).catch(() => {});
      }
    } catch {}
  }
}

export const globalAdBlocker = new AdBlocker();
