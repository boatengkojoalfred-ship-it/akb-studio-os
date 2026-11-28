import { app, shell, BrowserWindow } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import { spawn } from 'child_process';
import { DownloadProgress, SniffedMedia } from './types';
import { getModernUserAgent } from './profile-manager';

export function cleanYouTubeUrl(inputUrl: string): string {
  if (!inputUrl) return '';
  try {
    const parsed = new URL(inputUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      parsed.searchParams.delete('list');
      parsed.searchParams.delete('start_radio');
      parsed.searchParams.delete('index');
      parsed.searchParams.delete('radio');
      return parsed.toString();
    }
  } catch {}
  return inputUrl
    .replace(/[&?]list=[^&]*/gi, '')
    .replace(/[&?]start_radio=[^&]*/gi, '')
    .replace(/[&?]index=[^&]*/gi, '');
}

export function hasNodeInPath(): boolean {
  try {
    const isWin = process.platform === 'win32';
    const checkCmd = isWin ? 'where node' : 'which node';
    require('child_process').execSync(checkCmd, { stdio: 'ignore' });
    return true;
  } catch {
    const isWin = process.platform === 'win32';
    if (!isWin) {
      if (
        fs.existsSync('/usr/local/bin/node') ||
        fs.existsSync('/opt/homebrew/bin/node') ||
        fs.existsSync('/usr/bin/node')
      ) {
        return true;
      }
    }
    return false;
  }
}

export function getNodeRuntimeArg(): string | null {
  const isWin = process.platform === 'win32';
  try {
    const checkCmd = isWin ? 'where node' : 'which node';
    const found = require('child_process').execSync(checkCmd, { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
    if (found && fs.existsSync(found)) {
      return `node:${found}`;
    }
  } catch {}

  if (!isWin) {
    const candidates = ['/usr/local/bin/node', '/opt/homebrew/bin/node', '/usr/bin/node'];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return `node:${c}`;
      }
    }
  }
  return hasNodeInPath() ? 'node' : null;
}

function fetchStreamToFile(
  streamUrl: string,
  destPath: string,
  headers: Record<string, string>,
  onProgress?: (downloaded: number, total: number) => void,
  maxRedirects = 6
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) {
      return reject(new Error('Too many redirects while downloading media stream'));
    }

    const parsed = new URL(streamUrl);
    const client = parsed.protocol === 'http:' ? http : https;

    const req = client.get(
      streamUrl,
      {
        headers: {
          'User-Agent': getModernUserAgent(),
          Accept: '*/*',
          ...headers,
        },
      },
      (res) => {
        if (
          res.statusCode &&
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location
        ) {
          const nextUrl = new URL(res.headers.location, streamUrl).toString();
          res.resume();
          return fetchStreamToFile(nextUrl, destPath, headers, onProgress, maxRedirects - 1)
            .then(resolve)
            .catch(reject);
        }

        if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
          res.resume();
          return reject(new Error(`HTTP status ${res.statusCode} ${res.statusMessage || ''}`));
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
        let downloadedBytes = 0;
        const fileStream = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          downloadedBytes += chunk.length;
          if (onProgress) {
            onProgress(downloadedBytes, totalBytes);
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close();
          resolve();
        });

        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );

    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

export async function exportCookiesToNetscapeFile(
  sess?: Electron.Session | Electron.Session[] | null
): Promise<string | null> {
  if (!sess) return null;
  const sessions = Array.isArray(sess) ? sess.filter(Boolean) : [sess];
  if (sessions.length === 0) return null;

  try {
    const allCookies: Electron.Cookie[] = [];
    const seen = new Set<string>();

    for (const s of sessions) {
      try {
        const cookies = await s.cookies.get({});
        for (const c of cookies) {
          const key = `${c.domain}|${c.path}|${c.name}`;
          if (!seen.has(key)) {
            seen.add(key);
            allCookies.push(c);
          }
        }
      } catch (e) {
        console.warn('Cookie retrieval notice:', e);
      }
    }

    if (allCookies.length === 0) return null;

    const lines: string[] = [
      '# Netscape HTTP Cookie File',
      '# http://curl.haxx.se/rfc/cookie_spec.html',
      '# This file was generated by AKB Studio OS for yt-dlp',
      '',
    ];

    const nowSec = Math.round(Date.now() / 1000);
    const oneYearFromNow = nowSec + 365 * 24 * 60 * 60;

    for (const c of allCookies) {
      let domain = c.domain || '';
      if (!domain) continue;

      const includeSub = domain.startsWith('.') ? 'TRUE' : 'FALSE';
      const pathVal = c.path || '/';
      const secureVal = c.secure ? 'TRUE' : 'FALSE';
      const expiry =
        c.expirationDate && c.expirationDate > 0
          ? Math.round(c.expirationDate)
          : oneYearFromNow;
      const name = (c.name || '').replace(/[\r\n\t]/g, '');
      const value = (c.value || '').replace(/[\r\n\t]/g, '');

      lines.push(`${domain}\t${includeSub}\t${pathVal}\t${secureVal}\t${expiry}\t${name}\t${value}`);
    }

    const tempDir = app.getPath('temp');
    const tempFile = path.join(
      tempDir,
      `akb_cookies_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.txt`
    );
    await fs.promises.writeFile(tempFile, lines.join('\n') + '\n', 'utf8');
    return tempFile;
  } catch (err) {
    console.warn('exportCookiesToNetscapeFile error:', err);
    return null;
  }
}

export class VideoDownloader {
  private activeDownloads: Map<string, DownloadProgress> = new Map();
  private downloadsDir: string;

  constructor() {
    this.downloadsDir = path.join(app.getPath('downloads'), 'AKB Studio Downloads');
    if (!fs.existsSync(this.downloadsDir)) {
      try {
        fs.mkdirSync(this.downloadsDir, { recursive: true });
      } catch (e) {
        console.error('Error creating downloads dir:', e);
      }
    }
  }

  public findBinary(name: 'yt-dlp' | 'ffmpeg'): string {
    const isWin = process.platform === 'win32';
    const exeName = isWin ? `${name}.exe` : name;

    const candidates = [
      path.join(process.resourcesPath, 'bin', exeName),
      path.join(process.resourcesPath, 'bin', name),
      path.join(app.getAppPath(), 'bin', exeName),
      path.join(app.getAppPath(), 'bin', name),
    ];

    if (isWin) {
      if (process.env.LOCALAPPDATA) {
        candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', name, exeName));
      }
      if (process.env.PROGRAMFILES) {
        candidates.push(path.join(process.env.PROGRAMFILES, name, exeName));
      }
      if (process.env['ProgramFiles(x86)']) {
        candidates.push(path.join(process.env['ProgramFiles(x86)']!, name, exeName));
      }
      if (process.env.USERPROFILE) {
        candidates.push(path.join(process.env.USERPROFILE, 'scoop', 'shims', exeName));
        candidates.push(path.join(process.env.USERPROFILE, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', exeName));
      }
    } else {
      candidates.push(
        path.join(process.env.HOME || '', '.local', 'bin', name),
        path.join('/usr/local/bin', name),
        path.join('/opt/homebrew/bin', name),
        path.join('/usr/bin', name)
      );
    }

    for (const cand of candidates) {
      if (cand && fs.existsSync(cand)) {
        if (!isWin) {
          try {
            fs.accessSync(cand, fs.constants.X_OK);
            return cand;
          } catch {
            // not executable
          }
        } else {
          return cand;
        }
      }
    }

    return exeName; // Fall back to system PATH
  }

  public async getVideoInfo(
    url: string,
    session?: Electron.Session | Electron.Session[] | null
  ): Promise<{ title: string; thumbnail?: string; duration?: number; uploader?: string }> {
    const targetUrl = cleanYouTubeUrl(url);
    const tempCookiesPath = await exportCookiesToNetscapeFile(session);
    const chromeUA = getModernUserAgent();
    const isYouTube = targetUrl.includes('youtube.com') || targetUrl.includes('youtu.be');
    const ytdlpPath = this.findBinary('yt-dlp');
    const nodeRuntime = getNodeRuntimeArg();
    const spawnEnv = {
      ...process.env,
      PATH: process.platform === 'win32'
        ? process.env.PATH
        : `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}`,
    };

    const runDump = (useCookies: boolean, playerClient: string | null): Promise<{ code: number | null; data: string }> => {
      return new Promise((resolve) => {
        const args = ['--dump-json', '--no-playlist', '--user-agent', chromeUA];
        if (nodeRuntime) {
          args.push('--js-runtimes', nodeRuntime);
        }
        // RULE: For YouTube URLs: Do NOT pass --cookies when using player_client=android,ios
        if (useCookies && tempCookiesPath && fs.existsSync(tempCookiesPath)) {
          if (!isYouTube || playerClient !== 'android,ios') {
            args.push('--cookies', tempCookiesPath);
          }
        }
        if (isYouTube && playerClient) {
          args.push('--extractor-args', `youtube:player_client=${playerClient}`);
        }
        if (targetUrl.includes('tiktok.com')) {
          args.push('--referer', 'https://www.tiktok.com/');
        } else if (targetUrl.includes('instagram.com')) {
          args.push('--referer', 'https://www.instagram.com/');
        } else if (targetUrl.includes('facebook.com') || targetUrl.includes('fb.watch')) {
          args.push('--referer', 'https://www.facebook.com/');
        } else if (targetUrl.includes('twitter.com') || targetUrl.includes('x.com')) {
          args.push('--referer', 'https://x.com/');
        }
        args.push(targetUrl);

        const proc = spawn(ytdlpPath, args, { env: spawnEnv });
        let stdoutData = '';
        proc.stdout.on('data', (d) => {
          stdoutData += d.toString();
        });
        proc.on('close', (code) => {
          resolve({ code, data: stdoutData });
        });
        proc.on('error', () => {
          resolve({ code: -1, data: '' });
        });
      });
    };

    const cleanupCookies = () => {
      if (tempCookiesPath && fs.existsSync(tempCookiesPath)) {
        fs.unlink(tempCookiesPath, () => {});
      }
    };

    try {
      const hasCookies = Boolean(tempCookiesPath && fs.existsSync(tempCookiesPath));
      let res = await runDump(hasCookies, null);

      if (isYouTube && res.code !== 0) {
        console.log('[Downloader] getVideoInfo attempt 1 failed, retrying without cookies and default player_client...');
        res = await runDump(false, null);
      }

      if (isYouTube && res.code !== 0) {
        console.log('[Downloader] getVideoInfo attempt 2 failed, retrying with android,ios client without cookies...');
        res = await runDump(false, 'android,ios');
      }

      if (res.code === 0 && res.data) {
        try {
          const info = JSON.parse(res.data);
          return {
            title: info.title || 'Downloaded Video',
            thumbnail: info.thumbnail || '',
            duration: info.duration || 0,
            uploader: info.uploader || '',
          };
        } catch {
          return { title: 'Online Video' };
        }
      }
      return { title: 'Online Video' };
    } finally {
      cleanupCookies();
    }
  }

  public async startDownload(
    url: string,
    format: 'mp4' | 'mp3',
    quality: string,
    window: BrowserWindow | null,
    customTitle?: string,
    session?: Electron.Session | Electron.Session[] | null,
    sniffedStreamGetter?: () => SniffedMedia | null
  ): Promise<string> {
    const targetUrl = cleanYouTubeUrl(url);
    const downloadId = Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
    const ytdlpPath = this.findBinary('yt-dlp');
    const ffmpegPath = this.findBinary('ffmpeg');
    const chromeUA = getModernUserAgent();
    const tempCookiesPath = await exportCookiesToNetscapeFile(session);
    const isYouTube = targetUrl.includes('youtube.com') || targetUrl.includes('youtu.be');
    const nodeRuntime = getNodeRuntimeArg();
    const spawnEnv = {
      ...process.env,
      PATH: process.platform === 'win32'
        ? process.env.PATH
        : `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}`,
    };

    const downloadItem: DownloadProgress = {
      id: downloadId,
      url: targetUrl,
      title: customTitle || 'Preparing download...',
      format,
      quality,
      progress: 0,
      speed: '',
      eta: '',
      status: 'queued',
    };

    this.activeDownloads.set(downloadId, downloadItem);
    this.sendProgress(window, downloadItem);

    const cleanupCookies = () => {
      if (tempCookiesPath && fs.existsSync(tempCookiesPath)) {
        fs.unlink(tempCookiesPath, () => {});
      }
    };

    const runAttempt = (options: {
      useCookies: boolean;
      playerClient: string | null;
    }): Promise<{ code: number | null; stderr: string; finalFile: string }> => {
      return new Promise((resolve) => {
        const outputTemplate = path.join(this.downloadsDir, '%(title)s [%(id)s].%(ext)s');
        const args: string[] = [
          '--no-playlist',
          '--newline',
          '--user-agent',
          chromeUA,
          '--output',
          outputTemplate,
        ];

        if (ffmpegPath && fs.existsSync(ffmpegPath)) {
          args.push('--ffmpeg-location', path.dirname(ffmpegPath));
        }

        if (nodeRuntime) {
          args.push('--js-runtimes', nodeRuntime);
        }

        // Cookies rule:
        // For YouTube URLs: Do NOT pass --cookies when using player_client=android,ios
        if (options.useCookies && tempCookiesPath && fs.existsSync(tempCookiesPath)) {
          if (!isYouTube || options.playerClient !== 'android,ios') {
            args.push('--cookies', tempCookiesPath);
          }
        }

        // Extractor args:
        if (isYouTube && options.playerClient) {
          args.push('--extractor-args', `youtube:player_client=${options.playerClient}`);
        }

        // Referers:
        if (targetUrl.includes('tiktok.com')) {
          args.push('--referer', 'https://www.tiktok.com/');
        } else if (targetUrl.includes('instagram.com')) {
          args.push('--referer', 'https://www.instagram.com/');
        } else if (targetUrl.includes('facebook.com') || targetUrl.includes('fb.watch')) {
          args.push('--referer', 'https://www.facebook.com/');
        } else if (targetUrl.includes('twitter.com') || targetUrl.includes('x.com')) {
          args.push('--referer', 'https://x.com/');
        }

        // Format selection:
        if (format === 'mp3') {
          args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
          args.push('-f', 'ba[acodec^=mp4a]/ba/b');
        } else {
          // Universal H.264 / AAC fallback chain: NEVER fails with "Requested format is not available"
          args.push('-S', 'vcodec:h264,acodec:m4a');
          args.push('--merge-output-format', 'mp4');

          if (quality === '1080p') {
            args.push(
              '-f',
              'bv*[height<=1080][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=1080]+ba/b[height<=1080]/bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*+ba/b'
            );
          } else if (quality === '720p') {
            args.push(
              '-f',
              'bv*[height<=720][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=720]+ba/b[height<=720]/bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*+ba/b'
            );
          } else {
            // 4K / Best
            args.push('-f', 'bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*+ba/b');
          }
        }

        args.push(targetUrl);

        downloadItem.status = 'downloading';
        this.sendProgress(window, downloadItem);

        let attemptFinalFile = '';
        let attemptStderr = '';

        const proc = spawn(ytdlpPath, args, { env: spawnEnv });

        proc.stdout.on('data', (chunk) => {
          const line = chunk.toString();

          const destMatch =
            line.match(/Destination:\s+(.+)$/m) ||
            line.match(/\[download\]\s+Destination:\s+(.+)$/m) ||
            line.match(/\[ExtractAudio\]\s+Destination:\s+(.+)$/m) ||
            line.match(/\[download\]\s+(.+)\s+has already been downloaded/m) ||
            line.match(/\[Merger\]\s+Merging formats into "(.+)"/m);
          if (destMatch && destMatch[1]) {
            attemptFinalFile = destMatch[1].trim().replace(/^['"]|['"]$/g, '');
            downloadItem.outputPath = attemptFinalFile;
            const baseName = path.basename(attemptFinalFile);
            if (!downloadItem.title || downloadItem.title === 'Preparing download...') {
              downloadItem.title = baseName;
            }
          }

          const progressMatch = line.match(
            /\[download\]\s+([\d\.]+)%\s+of\s+~?([\d\.]+\w+)?\s+at\s+([\d\.]+\w+\/s)?\s+ETA\s+([\d\:]+)?/
          );
          if (progressMatch) {
            const pct = parseFloat(progressMatch[1]);
            if (!isNaN(pct)) {
              downloadItem.progress = Math.min(99, Math.round(pct));
            }
            if (progressMatch[2]) downloadItem.filesize = progressMatch[2];
            if (progressMatch[3]) downloadItem.speed = progressMatch[3];
            if (progressMatch[4]) downloadItem.eta = progressMatch[4];
            downloadItem.status = 'downloading';
            this.sendProgress(window, downloadItem);
          } else if (line.includes('[ExtractAudio]') || line.includes('[Merger]')) {
            downloadItem.status = 'converting';
            this.sendProgress(window, downloadItem);
          }
        });

        proc.stderr.on('data', (chunk) => {
          const line = chunk.toString();
          attemptStderr += line;
          console.warn('yt-dlp stderr:', line);
        });

        proc.on('close', (code) => {
          resolve({ code, stderr: attemptStderr, finalFile: attemptFinalFile });
        });

        proc.on('error', (err) => {
          resolve({ code: -1, stderr: err.message || 'Process execution error', finalFile: attemptFinalFile });
        });
      });
    };

    (async () => {
      try {
        const hasCookies = Boolean(tempCookiesPath && fs.existsSync(tempCookiesPath));
        let result = await runAttempt({ useCookies: hasCookies, playerClient: null });

        // If failed and is YouTube: Retry automatically without cookies and default player_client
        if (isYouTube && result.code !== 0) {
          console.log(
            `[Downloader] YouTube download attempt 1 failed (exit code ${result.code}). Retrying without cookies and default player_client...`
          );
          downloadItem.progress = 0;
          downloadItem.status = 'downloading';
          this.sendProgress(window, downloadItem);
          result = await runAttempt({ useCookies: false, playerClient: null });
        }

        // If still failed and is YouTube: Retry without cookies using player_client=android,ios
        if (isYouTube && result.code !== 0) {
          console.log(
            `[Downloader] YouTube download attempt 2 failed (exit code ${result.code}). Retrying without cookies using player_client=android,ios...`
          );
          downloadItem.progress = 0;
          downloadItem.status = 'downloading';
          this.sendProgress(window, downloadItem);
          result = await runAttempt({ useCookies: false, playerClient: 'android,ios' });
        }

        if (result.code === 0) {
          if (!downloadItem.outputPath && result.finalFile && fs.existsSync(result.finalFile)) {
            downloadItem.outputPath = result.finalFile;
          }
          if (!downloadItem.outputPath) {
            try {
              const files = fs
                .readdirSync(this.downloadsDir)
                .map((f) => path.join(this.downloadsDir, f))
                .filter((f) => fs.statSync(f).isFile() && !f.endsWith('.part'));
              if (files.length > 0) {
                files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
                downloadItem.outputPath = files[0];
                if (!downloadItem.title || downloadItem.title === 'Preparing download...') {
                  downloadItem.title = path.basename(files[0]);
                }
              }
            } catch {}
          }

          // Transcode/remux if VP9/AV1 or non-AAC to universal H.264/AAC MP4
          if (format === 'mp4' && downloadItem.outputPath && fs.existsSync(downloadItem.outputPath)) {
            await this.ensureUniversalH264Mp4(downloadItem.outputPath, ffmpegPath, (status) => {
              downloadItem.status = status as any;
              this.sendProgress(window, downloadItem);
            });
          }

          downloadItem.progress = 100;
          downloadItem.status = 'completed';
          this.sendProgress(window, downloadItem);
        } else {
          // Direct Media Stream Sniffer fallback for non-YouTube
          if (!isYouTube) {
            const fallbackStream = sniffedStreamGetter ? sniffedStreamGetter() : null;
            if (
              fallbackStream &&
              fallbackStream.url &&
              !fallbackStream.url.includes('googlevideo.com') &&
              !fallbackStream.url.includes('youtube.com')
            ) {
              console.log(
                '[Downloader] yt-dlp failed (exit code ' + result.code + '), triggering Direct Media Stream Sniffer fallback:',
                fallbackStream.url
              );
              downloadItem.status = 'downloading';
              downloadItem.title =
                customTitle && customTitle !== 'Preparing download...' ? customTitle : 'Direct Stream Video';
              this.sendProgress(window, downloadItem);
              const success = await this.downloadDirectStream(downloadItem, fallbackStream, window, session);
              if (success) {
                return;
              }
            }
          }

          downloadItem.status = 'error';
          downloadItem.error = this.formatErrorMessage(result.code, result.stderr);
          this.sendProgress(window, downloadItem);
        }
      } catch (err: any) {
        downloadItem.status = 'error';
        downloadItem.error = err.message || 'Download failed due to an unexpected error';
        this.sendProgress(window, downloadItem);
      } finally {
        cleanupCookies();
      }
    })();

    return downloadId;
  }

  private async ensureUniversalH264Mp4(
    filePath: string,
    ffmpegPath: string,
    onProgressStatus?: (status: string) => void
  ): Promise<string> {
    if (!filePath || !fs.existsSync(filePath)) return filePath;
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return filePath;

    const probe = await new Promise<{ videoCodec: string; audioCodec: string }>((resolve) => {
      const proc = spawn(ffmpegPath, ['-i', filePath], {
        env: {
          ...process.env,
          PATH: process.platform === 'win32'
            ? process.env.PATH
            : `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}`,
        },
      });
      let stderr = '';
      proc.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      proc.on('close', () => {
        let videoCodec = '';
        let audioCodec = '';
        const vMatch = stderr.match(/Stream #\d+:\d+(?:\[0x\w+\])?(?:\([^)]*\))?: Video:\s*([a-zA-Z0-9_\-]+)/i);
        if (vMatch && vMatch[1]) videoCodec = vMatch[1].toLowerCase();
        const aMatch = stderr.match(/Stream #\d+:\d+(?:\[0x\w+\])?(?:\([^)]*\))?: Audio:\s*([a-zA-Z0-9_\-]+)/i);
        if (aMatch && aMatch[1]) audioCodec = aMatch[1].toLowerCase();
        resolve({ videoCodec, audioCodec });
      });
      proc.on('error', () => resolve({ videoCodec: '', audioCodec: '' }));
    });

    const isVp9OrAv1 = /vp0?9|av0?1/i.test(probe.videoCodec);
    const isH264 = /h264|avc1/i.test(probe.videoCodec);
    const isAac = /aac|mp4a/i.test(probe.audioCodec);

    // If already H.264 and AAC, no conversion needed
    if (isH264 && isAac) {
      return filePath;
    }

    if (onProgressStatus) onProgressStatus('converting');

    const tempDir = app.getPath('temp');
    const tempConverted = path.join(
      tempDir,
      `akb_universal_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.mp4`
    );

    let ffmpegArgs: string[];
    if (isVp9OrAv1 || !isH264) {
      // Full transcode to universal H.264 + AAC
      ffmpegArgs = [
        '-y',
        '-i',
        filePath,
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '22',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        tempConverted,
      ];
    } else {
      // Video is already H.264, only remux/transcode audio to AAC
      ffmpegArgs = [
        '-y',
        '-i',
        filePath,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        tempConverted,
      ];
    }

    const success = await new Promise<boolean>((resolve) => {
      const proc = spawn(ffmpegPath, ffmpegArgs, {
        env: {
          ...process.env,
          PATH: process.platform === 'win32'
            ? process.env.PATH
            : `/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:${process.env.PATH || ''}`,
        },
      });
      proc.on('close', (code) => resolve(code === 0));
      proc.on('error', () => resolve(false));
    });

    if (success && fs.existsSync(tempConverted) && fs.statSync(tempConverted).size > 0) {
      try {
        fs.copyFileSync(tempConverted, filePath);
        fs.unlinkSync(tempConverted);
      } catch (e) {
        console.warn('Failed to overwrite with universal converted MP4:', e);
      }
    } else {
      if (fs.existsSync(tempConverted)) {
        try {
          fs.unlinkSync(tempConverted);
        } catch {}
      }
    }

    return filePath;
  }

  public async downloadDirectStream(
    downloadItem: DownloadProgress,
    stream: SniffedMedia,
    window: BrowserWindow | null,
    session?: Electron.Session | Electron.Session[] | null
  ): Promise<boolean> {
    const ffmpegPath = this.findBinary('ffmpeg');
    const tempDir = app.getPath('temp');
    const tempRawPath = path.join(
      tempDir,
      `akb_raw_stream_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.mp4`
    );

    try {
      downloadItem.status = 'downloading';
      downloadItem.progress = 5;
      downloadItem.title =
        downloadItem.title && downloadItem.title !== 'Preparing download...'
          ? downloadItem.title
          : 'Direct Stream Video';
      this.sendProgress(window, downloadItem);

      const sessions = Array.isArray(session) ? session.filter(Boolean) : session ? [session] : [];
      let cookieHeader = '';
      for (const s of sessions) {
        try {
          const cookies = await s.cookies.get({ url: stream.url });
          if (cookies && cookies.length > 0) {
            cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
            break;
          }
        } catch {}
      }

      const headers: Record<string, string> = {
        Referer: stream.referer || 'https://www.tiktok.com/',
      };
      if (cookieHeader) {
        headers['Cookie'] = cookieHeader;
      }

      await fetchStreamToFile(stream.url, tempRawPath, headers, (downloaded, total) => {
        if (total > 0) {
          downloadItem.progress = Math.min(85, Math.round((downloaded / total) * 80) + 5);
          downloadItem.filesize = `${(total / (1024 * 1024)).toFixed(1)}MB`;
        } else {
          downloadItem.progress = Math.min(85, downloadItem.progress + 1);
        }
        downloadItem.status = 'downloading';
        this.sendProgress(window, downloadItem);
      });

      downloadItem.status = 'converting';
      downloadItem.progress = 90;
      this.sendProgress(window, downloadItem);

      const safeTitle = (downloadItem.title || 'Downloaded Media')
        .replace(/[\/\\?%*:|"<>]/g, '_')
        .trim();
      const finalFileName = `${safeTitle} [${downloadItem.id}].${downloadItem.format}`;
      const finalFilePath = path.join(this.downloadsDir, finalFileName);

      // Convert/remux via ffmpeg to universal H.264/AAC .mp4
      await new Promise<void>((resolve, reject) => {
        let ffmpegArgs: string[] = [];
        if (downloadItem.format === 'mp3') {
          ffmpegArgs = ['-y', '-i', tempRawPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '0', finalFilePath];
        } else {
          ffmpegArgs = ['-y', '-i', tempRawPath, '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', finalFilePath];
        }

        const proc = spawn(ffmpegPath, ffmpegArgs);
        proc.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            if (downloadItem.format === 'mp4') {
              const transcodeProc = spawn(ffmpegPath, [
                '-y',
                '-i',
                tempRawPath,
                '-c:v',
                'libx264',
                '-preset',
                'fast',
                '-crf',
                '22',
                '-c:a',
                'aac',
                '-movflags',
                '+faststart',
                finalFilePath,
              ]);
              transcodeProc.on('close', (tCode) => {
                if (tCode === 0) resolve();
                else reject(new Error(`FFmpeg transcode failed with code ${tCode}`));
              });
              transcodeProc.on('error', reject);
            } else {
              reject(new Error(`FFmpeg failed with code ${code}`));
            }
          }
        });
        proc.on('error', reject);
      });

      try {
        if (fs.existsSync(tempRawPath)) {
          fs.unlinkSync(tempRawPath);
        }
      } catch {}

      downloadItem.outputPath = finalFilePath;
      downloadItem.progress = 100;
      downloadItem.status = 'completed';
      this.sendProgress(window, downloadItem);
      return true;
    } catch (err: any) {
      console.warn('Direct stream fallback error:', err);
      try {
        if (fs.existsSync(tempRawPath)) {
          fs.unlinkSync(tempRawPath);
        }
      } catch {}
      return false;
    }
  }

  private extractExactErrorLine(stderr: string): string | null {
    if (!stderr) return null;
    const lines = stderr
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const errorLines = lines.filter((l) => /^ERROR:\s*/i.test(l));
    if (errorLines.length > 0) {
      return errorLines[errorLines.length - 1].replace(/^ERROR:\s*/i, '').trim();
    }
    const fallbackErr = lines.filter((l) => /error|failed/i.test(l));
    if (fallbackErr.length > 0) {
      return fallbackErr[fallbackErr.length - 1].trim();
    }
    return null;
  }

  private formatErrorMessage(code: number | null, stderr: string): string {
    const errLower = (stderr || '').toLowerCase();
    const exactError = this.extractExactErrorLine(stderr);

    if (errLower.includes('private video') || errLower.includes('requires login')) {
      return exactError ? `Private video: ${exactError}` : 'This video is private or requires sign-in.';
    }
    if (errLower.includes('video unavailable') || errLower.includes('not found') || errLower.includes('404')) {
      return exactError ? `Video unavailable: ${exactError}` : 'Video unavailable, deleted, or region-restricted.';
    }
    if (errLower.includes('captcha') || errLower.includes('sign in to confirm you’re not a bot') || errLower.includes('bot')) {
      return exactError ? `Anti-bot check: ${exactError}` : 'Anti-bot verification required. Play video in tab first.';
    }
    if (exactError) {
      return `yt-dlp error (Code ${code || 1}): ${exactError}`;
    }
    return `Download could not be completed (Code ${code || 1}). Play in tab to sniff stream.`;
  }

  private sendProgress(window: BrowserWindow | null, item: DownloadProgress) {
    if (window && !window.isDestroyed()) {
      window.webContents.send('download-progress', item);
    }
  }

  public showInFolder(filePath: string) {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    } else {
      shell.openPath(this.downloadsDir);
    }
  }

  public getDownloadsDir(): string {
    return this.downloadsDir;
  }
}
