import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { ArrowLeft, Download, ExternalLink, FileText, RefreshCw, Share2 } from 'lucide-react-native';
import { API_URL } from './api';
import {
  examPaperPdfHtml,
  imageZoomViewerHtml,
  pdfJsReaderHtml,
  type ExamPdfPaperPayload,
} from './mediaHtml';
import { tr, type AppTheme, type Lang } from './theme';

export type SmartDocTarget = {
  url?: string;
  title?: string;
  examPaper?: ExamPdfPaperPayload | null;
};

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function uint8ToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  const parts: string[] = [];
  let chunk = '';
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    chunk +=
      B64_CHARS[(triplet >> 18) & 63] +
      B64_CHARS[(triplet >> 12) & 63] +
      (i + 1 < len ? B64_CHARS[(triplet >> 6) & 63] : '=') +
      (i + 2 < len ? B64_CHARS[triplet & 63] : '=');
    if (chunk.length >= 32768) {
      parts.push(chunk);
      chunk = '';
    }
  }
  if (chunk) parts.push(chunk);
  return parts.join('');
}

function isPdfMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  // Some servers prepend UTF-8 BOM or whitespace before %PDF-
  const lim = Math.min(bytes.length - 4, 32);
  for (let i = 0; i < lim; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

function detectImageMime(bytes: Uint8Array, ctHeader: string): string | null {
  const ct = ctHeader.toLowerCase();
  if (ct.startsWith('image/')) return ct.split(';')[0].trim();
  if (bytes.length >= 4) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'image/webp';
  }
  return null;
}

function extractEmbeddedPdfLink(html: string, baseUrl: string): string | null {
  const regex = /(?:href|src)\s*=\s*["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      return new URL(raw, baseUrl).toString();
    } catch {
      if (/^https?:\/\//i.test(raw)) return raw;
    }
  }
  return null;
}

type ResolvedView =
  | { kind: 'loading' }
  | { kind: 'html'; html: string; detectedPdfUrl?: string | null }
  | { kind: 'web'; uri: string; detectedPdfUrl?: string | null }
  | { kind: 'error'; message: string };

export function SmartDocumentViewerModal({
  doc,
  token,
  theme,
  lang,
  onClose,
}: {
  doc: SmartDocTarget | null;
  token?: string | null;
  theme: AppTheme;
  lang: Lang;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) + 4 : 10);

  const [activeUrl, setActiveUrl] = useState<string>('');
  const [urlHistory, setUrlHistory] = useState<string[]>([]);
  const [resolved, setResolved] = useState<ResolvedView>({ kind: 'loading' });
  const [reloadNonce, setReloadNonce] = useState(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const cachedB64Ref = useRef<string | null>(null);

  useEffect(() => {
    setActiveUrl(doc?.url || '');
    setUrlHistory([]);
    cachedB64Ref.current = null;
  }, [doc]);

  const navigateToNestedDoc = useCallback(
    (nextUrl: string) => {
      if (!nextUrl || nextUrl === activeUrl) return;
      setUrlHistory((prev) => [...prev, activeUrl]);
      setActiveUrl(nextUrl);
    },
    [activeUrl]
  );

  useEffect(() => {
    if (!doc) return;

    // 1. Instant In-App Generated Exam Question Paper PDF Sheet
    if (doc.examPaper) {
      setResolved({
        kind: 'html',
        html: examPaperPdfHtml(doc.examPaper),
      });
      return;
    }

    const targetUrl = (activeUrl || doc.url || '').trim();
    if (!targetUrl) {
      setResolved({ kind: 'error', message: 'কোনো পিডিএফ বা সার্কুলার লিংক পাওয়া যায়নি।' });
      return;
    }

    // 2. Worker API Newspaper / Protected PDF Streaming (CORS enabled + Range support up to 60MB)
    if (targetUrl.startsWith(API_URL)) {
      setResolved({
        kind: 'html',
        html: pdfJsReaderHtml(targetUrl, doc.title || 'JobMama PDF', {
          authToken: token || undefined,
        }),
      });
      return;
    }

    // 3. External Circular URL: Fetch via React Native native OkHttp (100% immune to WebView CORS!)
    let cancelled = false;
    const ctrl = new AbortController();
    setResolved({ kind: 'loading' });

    void (async () => {
      try {
        const headers: Record<string, string> = {
          Accept: 'application/pdf,image/*,text/html,*/*;q=0.8',
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        };
        const res = await fetch(targetUrl, {
          method: 'GET',
          headers,
          signal: ctrl.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const lenHeader = Number(res.headers.get('content-length') || '0');
        const looksPdfByUrl = /\.pdf($|\?|#)/i.test(targetUrl);

        // Large external PDFs (> 16 MB): use Google Docs cloud viewer to avoid JS heap spike
        if ((ct.includes('application/pdf') || looksPdfByUrl) && lenHeader > 16 * 1024 * 1024) {
          if (!cancelled) {
            setResolved({
              kind: 'web',
              uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(targetUrl)}`,
            });
          }
          return;
        }

        // If server clearly returned an HTML page (e.g. job portal page containing a PDF link)
        if (ct.includes('text/html') && !looksPdfByUrl) {
          const htmlText = await res.text();
          if (cancelled) return;
          const embeddedPdf = extractEmbeddedPdfLink(htmlText, res.url || targetUrl);
          setResolved({
            kind: 'web',
            uri: res.url || targetUrl,
            detectedPdfUrl: embeddedPdf,
          });
          return;
        }

        const ab = await res.arrayBuffer();
        if (cancelled) return;
        const bytes = new Uint8Array(ab);

        // True PDF binary (works even when URL has no .pdf extension or wrong Content-Type!)
        if (isPdfMagic(bytes) || ct.includes('application/pdf')) {
          if (bytes.length > 16 * 1024 * 1024) {
            setResolved({
              kind: 'web',
              uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(targetUrl)}`,
            });
          } else {
            const b64 = uint8ToBase64(bytes);
            cachedB64Ref.current = b64;
            setResolved({
              kind: 'html',
              html: pdfJsReaderHtml(targetUrl, doc.title || 'Job Circular PDF', {
                base64Data: b64,
              }),
            });
          }
          return;
        }

        // Scanned Circular Image (.jpg / .png / .webp)
        const imgMime = detectImageMime(bytes, ct);
        if (imgMime) {
          const b64 = uint8ToBase64(bytes);
          cachedB64Ref.current = b64;
          setResolved({
            kind: 'html',
            html: imageZoomViewerHtml(`data:${imgMime};base64,${b64}`, doc.title || 'Circular Image'),
          });
          return;
        }

        // Fallback: HTML page
        let embeddedPdf: string | null = null;
        try {
          const sample = new TextDecoder('utf-8').decode(bytes.slice(0, Math.min(bytes.length, 150000)));
          embeddedPdf = extractEmbeddedPdfLink(sample, res.url || targetUrl);
        } catch {
          /* ignore decode */
        }
        setResolved({
          kind: 'web',
          uri: res.url || targetUrl,
          detectedPdfUrl: embeddedPdf,
        });
      } catch {
        if (cancelled) return;
        // Fallback when server blocks non-browser TLS/fetch: open via Google Docs viewer for .pdf, else WebView
        if (/\.pdf($|\?|#)/i.test(targetUrl)) {
          setResolved({
            kind: 'web',
            uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(targetUrl)}`,
          });
        } else {
          setResolved({ kind: 'web', uri: targetUrl });
        }
      }
    })();

    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [activeUrl, doc, reloadNonce, token]);

  const handleBack = () => {
    if (urlHistory.length > 0) {
      const prev = urlHistory[urlHistory.length - 1];
      setUrlHistory((h) => h.slice(0, -1));
      setActiveUrl(prev);
      return;
    }
    onClose();
  };

  const handleShare = async () => {
    if (!doc) return;
    if (doc.examPaper) {
      const lines = doc.examPaper.questions
        .slice(0, 8)
        .map((q, i) => `${i + 1}. ${q.q}\nউত্তর: ${q.options[q.correctIndex]}`)
        .join('\n\n');
      await Share.share({
        message: `${doc.examPaper.titleBn} (${doc.examPaper.orgBn})\nপরীক্ষার তারিখ: ${doc.examPaper.examDateBn}\n\n${lines}\n\nসম্পূর্ণ প্রশ্ন ও সমাধান PDF দেখুন JobMama অ্যাপে: https://jobmama.pages.dev`,
      }).catch(() => {});
      return;
    }
    if (activeUrl) {
      await Share.share({
        message: `${doc.title || 'JobMama Circular'}\n${activeUrl}`,
      }).catch(() => {});
    }
  };

  const handleDownloadWatermarkedPdf = useCallback(async () => {
    if (!doc || downloadingPdf) return;
    const bgMod = (NativeModules as any)?.JobMamaBg;
    if (Platform.OS !== 'android' || !bgMod?.downloadWatermarkedPdf) {
      if (activeUrl) {
        void Linking.openURL(activeUrl);
      }
      return;
    }

    setDownloadingPdf(true);
    try {
      let res: { fileName: string; uri: string; displayPath: string; pageCount: number };
      if (doc.examPaper) {
        res = await bgMod.downloadWatermarkedExamPdf(JSON.stringify(doc.examPaper));
      } else {
        const targetDownloadUrl =
          (resolved.kind === 'web' || resolved.kind === 'html') && resolved.detectedPdfUrl
            ? resolved.detectedPdfUrl
            : activeUrl || doc.url || '';
        const useCached = targetDownloadUrl === activeUrl ? cachedB64Ref.current : null;
        const authForUrl = targetDownloadUrl.startsWith(API_URL) ? token || '' : '';
        res = await bgMod.downloadWatermarkedPdf(
          targetDownloadUrl,
          doc.title || 'JobMama_Circular',
          authForUrl,
          useCached
        );
      }

      Alert.alert(
        'লগো ও জলছাপসহ PDF ডাউনলোড সম্পন্ন!',
        `ফাইল: ${res.fileName}\nমোট পাতা: ${res.pageCount}টি\nসেভ হয়েছে: ${res.displayPath}\n\nপ্রতিটি পাতায় JobMama লগো ও jobmama.pages.dev জলছাপ যুক্ত করা হয়েছে।`,
        [
          { text: 'ঠিক আছে', style: 'cancel' },
          {
            text: 'PDF খুলুন',
            onPress: () => {
              if (res.uri && bgMod.openSavedPdf) {
                void bgMod.openSavedPdf(res.uri).catch(() => {});
              }
            },
          },
        ]
      );
    } catch (err: any) {
      const msg = String(err?.message || 'পিডিএফটি ডাউনলোড করা যায়নি।');
      Alert.alert('PDF ডাউনলোড হয়নি', msg, [
        { text: 'বন্ধ করুন', style: 'cancel' },
        ...(activeUrl
          ? [{ text: 'ব্রাউজারে খুলুন', onPress: () => void Linking.openURL(activeUrl) }]
          : []),
      ]);
    } finally {
      setDownloadingPdf(false);
    }
  }, [activeUrl, doc, downloadingPdf, resolved, token]);

  const detectedPdf =
    (resolved.kind === 'web' || resolved.kind === 'html') && resolved.detectedPdfUrl
      ? resolved.detectedPdfUrl
      : null;

  return (
    <Modal visible={Boolean(doc)} animationType="slide" onRequestClose={handleBack}>
      <View style={[st.root, { paddingTop: topPad }]}>
        <StatusBar barStyle="light-content" backgroundColor="#0F172A" />

        {/* Header Bar */}
        <View style={st.header}>
          <Pressable onPress={handleBack} style={st.backBtn} hitSlop={8}>
            <ArrowLeft size={20} color="#38BDF8" />
            <Text style={st.title} numberOfLines={1}>
              {doc?.examPaper?.titleBn || doc?.title || tr(lang, 'মূল সার্কুলার ও পিডিএফ', 'Document Reader')}
            </Text>
          </Pressable>

          <View style={st.actions}>
            <Pressable
              onPress={() => void handleDownloadWatermarkedPdf()}
              disabled={downloadingPdf}
              style={[st.downloadBtn, downloadingPdf && { opacity: 0.65 }]}
              hitSlop={6}
            >
              {downloadingPdf ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Download size={14} color="#FFFFFF" />
              )}
              <Text style={st.downloadBtnText}>
                {downloadingPdf ? 'সেভ হচ্ছে…' : 'PDF সেভ'}
              </Text>
            </Pressable>
            {!doc?.examPaper && (
              <Pressable onPress={() => setReloadNonce((n) => n + 1)} style={st.iconChip} hitSlop={6}>
                <RefreshCw size={15} color="#CBD5E1" />
              </Pressable>
            )}
            <Pressable onPress={() => void handleShare()} style={st.iconChip} hitSlop={6}>
              <Share2 size={15} color="#A5F3FC" />
            </Pressable>
            {Boolean(activeUrl) && !doc?.examPaper && (
              <Pressable
                onPress={() => void Linking.openURL(activeUrl)}
                style={[st.iconChip, { backgroundColor: '#1E3A8A' }]}
                hitSlop={6}
              >
                <ExternalLink size={15} color="#FFFFFF" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Smart Banner when an HTML job page embeds an official PDF link */}
        {Boolean(detectedPdf) && detectedPdf !== activeUrl && (
          <Pressable
            onPress={() => detectedPdf && navigateToNestedDoc(detectedPdf)}
            style={st.pdfDetectBar}
          >
            <FileText size={16} color="#34D399" />
            <Text style={st.pdfDetectText} numberOfLines={1}>
              এই পেজে মূল PDF বিজ্ঞপ্তি পাওয়া গেছে — অ্যাপেই PDF খুলতে ট্যাপ করুন
            </Text>
          </Pressable>
        )}

        {/* Body */}
        {resolved.kind === 'loading' ? (
          <View style={st.center}>
            <ActivityIndicator size="large" color="#38BDF8" />
            <Text style={st.loadTitle}>সার্কুলার / পিডিএফ ডকুমেন্ট লোড হচ্ছে…</Text>
            <Text style={st.loadSub}>জুম ও পাতা নিয়ন্ত্রণসহ ইন-অ্যাপ রিডার প্রস্তুত করা হচ্ছে</Text>
          </View>
        ) : resolved.kind === 'error' ? (
          <View style={st.center}>
            <Text style={[st.loadTitle, { color: '#FCA5A5' }]}>{resolved.message}</Text>
            {Boolean(activeUrl) && (
              <Pressable
                onPress={() => void Linking.openURL(activeUrl)}
                style={[st.extBtn, { backgroundColor: theme.primary }]}
              >
                <ExternalLink size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>ব্রাউজারে খুলুন</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <WebView
              key={`${resolved.kind}-${activeUrl}-${reloadNonce}`}
              originWhitelist={['*']}
              source={
                resolved.kind === 'html'
                  ? { baseUrl: 'https://jobmama.pages.dev', html: resolved.html }
                  : { uri: resolved.uri }
              }
              style={{ flex: 1, backgroundColor: '#0B1120' }}
              scalesPageToFit
              builtInZoomControls
              displayZoomControls={false}
              javaScriptEnabled
              domStorageEnabled
              mixedContentMode="always"
              setSupportMultipleWindows={false}
              onFileDownload={({ nativeEvent }) => {
                if (nativeEvent?.downloadUrl) {
                  navigateToNestedDoc(nativeEvent.downloadUrl);
                }
              }}
              onShouldStartLoadWithRequest={(req) => {
                const u = req.url || '';
                if (
                  resolved.kind === 'web' &&
                  u !== activeUrl &&
                  !u.startsWith('https://docs.google.com/gview') &&
                  /\.(pdf|jpg|jpeg|png|webp)($|\?|#)/i.test(u)
                ) {
                  navigateToNestedDoc(u);
                  return false;
                }
                return true;
              }}
            />

            {/* Non-interactive professional watermark overlay for external/cloud-rendered circular views */}
            {resolved.kind === 'web' && (
              <View pointerEvents="none" style={st.webWmContainer}>
                <View style={st.webWmCenterWrap}>
                  <Text style={st.webWmDiagText}>jobmama.pages.dev</Text>
                  <Text style={st.webWmDiagSub}>JOBMAMA OFFICIAL ARCHIVE</Text>
                </View>
                <View style={st.webWmRibbon}>
                  <Text style={st.webWmRibbonText}>JobMama Verified Circular  •  jobmama.pages.dev</Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0F172A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, marginRight: 8 },
  title: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800', flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 11,
    backgroundColor: '#155EEF',
  },
  downloadBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  pdfDetectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#064E3B',
    borderBottomWidth: 1,
    borderBottomColor: '#10B981',
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  pdfDetectText: { color: '#ECFDF5', fontSize: 12.5, fontWeight: '800', flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadTitle: { color: '#F1F5F9', fontSize: 14.5, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  loadSub: { color: '#94A3B8', fontSize: 12, marginTop: 5, textAlign: 'center' },
  extBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
  webWmContainer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
  },
  webWmCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-30deg' }],
  },
  webWmDiagText: {
    color: 'rgba(21, 94, 239, 0.12)',
    fontSize: 28,
    fontWeight: '900',
  },
  webWmDiagSub: {
    color: 'rgba(15, 39, 71, 0.08)',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  webWmRibbon: {
    backgroundColor: 'rgba(248, 250, 252, 0.9)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(21, 94, 239, 0.22)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  webWmRibbonText: {
    color: '#155EEF',
    fontSize: 11,
    fontWeight: '800',
  },
});
