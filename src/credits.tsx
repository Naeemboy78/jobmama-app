import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Coins, Gift, PlayCircle, Plus, Sparkles, X } from 'lucide-react-native';
import { bnNum } from './api';
import { ShimmerSweep } from './motion';
import { tr, type AppTheme, type Lang } from './theme';

const CREDIT_STORE_KEY = 'jobmama-credits-v2';
const REMOTE_CONFIG_URL = 'https://jobmama.pages.dev/app-config.json';

export const CREDIT_COSTS = {
  ACADEMY_CLASS: 4,
  MCQ_EXAM: 5,
  MOCK_VIVA: 5,
} as const;

export type RemoteCreditConfig = {
  welcome: number;
  dailyBonus: number;
  academyClass: number;
  mcqExam: number;
  mockViva: number;
  rewardAdAmount: number;
  lowBalanceHint: number;
};

const DEFAULT_CREDIT_CONFIG: RemoteCreditConfig = {
  welcome: 12,
  dailyBonus: 10,
  academyClass: 4,
  mcqExam: 5,
  mockViva: 5,
  rewardAdAmount: 20,
  lowBalanceHint: 5,
};

const BACKUP_FREE_CREDITS = 8;

type PersistedCredits = {
  balance: number;
  lastBonusDate: string;
  lastBackupDate: string;
  unlockedDate: string;
  unlockedKeys: string[];
  adsWatched: number;
};

type PendingAction = {
  amount: number;
  reason: string;
  unlockKey?: string;
  onSuccess: () => void;
};

type CreditsContextValue = {
  credits: number;
  config: RemoteCreditConfig;
  spendCredits: (
    amount: number,
    reasonLabel: string,
    onSuccess: () => void,
    unlockKey?: string
  ) => void;
  openWallet: () => void;
};

const CreditsContext = createContext<CreditsContextValue>({
  credits: DEFAULT_CREDIT_CONFIG.welcome,
  config: DEFAULT_CREDIT_CONFIG,
  spendCredits: (_amt, _reason, onSuccess) => onSuccess(),
  openWallet: () => {},
});

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useCredits(): CreditsContextValue {
  return useContext(CreditsContext);
}

export function HeaderCreditPill({ lang, dark = false }: { lang: Lang; dark?: boolean }) {
  const { credits, config, openWallet } = useCredits();
  const isLow = credits <= config.lowBalanceHint;

  const popScale = useRef(new Animated.Value(1)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;
  const prevCredits = useRef(credits);

  // Tactile spring pop whenever credit balance increases or decreases
  useEffect(() => {
    if (prevCredits.current !== credits) {
      prevCredits.current = credits;
      Animated.sequence([
        Animated.spring(popScale, { toValue: 1.14, speed: 36, bounciness: 10, useNativeDriver: true }),
        Animated.spring(popScale, { toValue: 1, speed: 20, bounciness: 8, useNativeDriver: true }),
      ]).start();
    }
  }, [credits, popScale]);

  // Subtle breathing pulse when credits run low so user naturally taps to earn +20 free credits
  useEffect(() => {
    if (!isLow) {
      glowPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glowPulse, { toValue: 0, duration: 950, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isLow, glowPulse]);

  const bg = isLow
    ? '#155EEF'
    : dark
      ? '#1E293B'
      : '#0F2747';
  const borderCol = isLow ? '#60A5FA' : dark ? '#334155' : '#1E3A8A';

  return (
    <Pressable onPress={openWallet} hitSlop={5}>
      <Animated.View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          paddingHorizontal: 9,
          height: 31,
          borderRadius: 16,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: borderCol,
          overflow: 'hidden',
          transform: [
            { scale: popScale },
            {
              scale: glowPulse.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.045],
              }),
            },
          ],
        }}
      >
        <ShimmerSweep width={110} period={2800} />
        <Coins size={13} color="#FBBF24" />
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>
          {bnNum(credits, lang)}
        </Text>
        <View
          style={{
            width: 15,
            height: 15,
            borderRadius: 8,
            backgroundColor: isLow ? '#FFFFFF' : 'rgba(255,255,255,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Plus size={10} color={isLow ? '#155EEF' : '#FBBF24'} strokeWidth={3} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

export function CreditsProvider({
  theme,
  lang,
  children,
}: {
  theme: AppTheme;
  lang: Lang;
  children: React.ReactNode;
}) {
  const [config, setConfig] = useState<RemoteCreditConfig>(DEFAULT_CREDIT_CONFIG);
  const configRef = useRef<RemoteCreditConfig>(DEFAULT_CREDIT_CONFIG);
  configRef.current = config;

  const [state, setState] = useState<PersistedCredits>({
    balance: DEFAULT_CREDIT_CONFIG.welcome,
    lastBonusDate: todayIso(),
    lastBackupDate: '',
    unlockedDate: todayIso(),
    unlockedKeys: [],
    adsWatched: 0,
  });
  const stateRef = useRef(state);
  stateRef.current = state;

  const [modalOpen, setModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [adUnavailable, setAdUnavailable] = useState(false);

  const persist = useCallback((next: PersistedCredits) => {
    stateRef.current = next;
    setState(next);
    void AsyncStorage.setItem(CREDIT_STORE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  // Fetch live remote credit economy config (no APK update required to tune rates!)
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`${REMOTE_CONFIG_URL}?t=${Date.now()}`);
        if (!res.ok) return;
        const json = await res.json();
        const c = json?.credits;
        if (c && typeof c === 'object') {
          const merged: RemoteCreditConfig = {
            welcome: Number(c.welcome) || DEFAULT_CREDIT_CONFIG.welcome,
            dailyBonus: Number(c.dailyBonus) || DEFAULT_CREDIT_CONFIG.dailyBonus,
            academyClass: Number(c.academyClass) || DEFAULT_CREDIT_CONFIG.academyClass,
            mcqExam: Number(c.mcqExam) || DEFAULT_CREDIT_CONFIG.mcqExam,
            mockViva: Number(c.mockViva) || DEFAULT_CREDIT_CONFIG.mockViva,
            rewardAdAmount: Number(c.rewardAdAmount) || DEFAULT_CREDIT_CONFIG.rewardAdAmount,
            lowBalanceHint: Number(c.lowBalanceHint) || DEFAULT_CREDIT_CONFIG.lowBalanceHint,
          };
          configRef.current = merged;
          setConfig(merged);
        }
      } catch {
        /* offline fallback to defaults */
      }
    })();
  }, []);

  // Load persisted balance & grant automatic daily free bonus once per day
  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(CREDIT_STORE_KEY);
        const today = todayIso();
        const cfg = configRef.current;
        if (!raw) {
          persist({
            balance: cfg.welcome,
            lastBonusDate: today,
            lastBackupDate: '',
            unlockedDate: today,
            unlockedKeys: [],
            adsWatched: 0,
          });
          return;
        }
        const parsed = JSON.parse(raw) as Partial<PersistedCredits>;
        let balance = typeof parsed.balance === 'number' && parsed.balance >= 0 ? parsed.balance : cfg.welcome;
        const lastBonusDate = typeof parsed.lastBonusDate === 'string' ? parsed.lastBonusDate : '';
        const lastBackupDate = typeof parsed.lastBackupDate === 'string' ? parsed.lastBackupDate : '';
        const unlockedKeys =
          parsed.unlockedDate === today && Array.isArray(parsed.unlockedKeys) ? parsed.unlockedKeys : [];

        if (lastBonusDate !== today) {
          balance += cfg.dailyBonus;
        }

        persist({
          balance,
          lastBonusDate: today,
          lastBackupDate,
          unlockedDate: today,
          unlockedKeys,
          adsWatched: typeof parsed.adsWatched === 'number' ? parsed.adsWatched : 0,
        });
      } catch {
        /* ignore */
      }
    })();
  }, [persist]);

  const resolveEffectiveCost = useCallback((fallbackAmount: number, reasonLabel: string): number => {
    const cfg = configRef.current;
    if (reasonLabel.includes('একাডেমি')) return cfg.academyClass;
    if (reasonLabel.includes('এমসিকিউ')) return cfg.mcqExam;
    if (reasonLabel.includes('ভাইভা')) return cfg.mockViva;
    return fallbackAmount;
  }, []);

  const spendCredits = useCallback(
    (amount: number, reasonLabel: string, onSuccess: () => void, unlockKey?: string) => {
      const effectiveCost = resolveEffectiveCost(amount, reasonLabel);
      const cur = stateRef.current;
      const today = todayIso();
      const activeUnlocked = cur.unlockedDate === today ? cur.unlockedKeys : [];

      if (unlockKey && activeUnlocked.includes(unlockKey)) {
        onSuccess();
        return;
      }

      if (cur.balance >= effectiveCost) {
        const nextUnlocked = unlockKey ? [...activeUnlocked, unlockKey].slice(-200) : activeUnlocked;
        persist({
          ...cur,
          balance: cur.balance - effectiveCost,
          unlockedDate: today,
          unlockedKeys: nextUnlocked,
        });
        onSuccess();
        return;
      }

      setPendingAction({ amount: effectiveCost, reason: reasonLabel, unlockKey, onSuccess });
      setStatusMsg('');
      setAdUnavailable(false);
      setModalOpen(true);
    },
    [persist, resolveEffectiveCost]
  );

  const openWallet = useCallback(() => {
    setPendingAction(null);
    setStatusMsg('');
    setAdUnavailable(false);
    setModalOpen(true);
  }, []);

  const applyCreditsAndContinue = useCallback(
    (added: number, countedAd: boolean, extraBackupUsed = false) => {
      const cur = stateRef.current;
      const today = todayIso();
      const activeUnlocked = cur.unlockedDate === today ? cur.unlockedKeys : [];
      let nextBalance = cur.balance + added;
      let nextUnlocked = activeUnlocked;

      const pending = pendingAction;
      if (pending && nextBalance >= pending.amount) {
        nextBalance -= pending.amount;
        if (pending.unlockKey) {
          nextUnlocked = [...activeUnlocked, pending.unlockKey].slice(-200);
        }
      }

      persist({
        ...cur,
        balance: nextBalance,
        lastBackupDate: extraBackupUsed ? today : cur.lastBackupDate,
        unlockedDate: today,
        unlockedKeys: nextUnlocked,
        adsWatched: countedAd ? cur.adsWatched + 1 : cur.adsWatched,
      });

      if (pending && cur.balance + added >= pending.amount) {
        const cb = pending.onSuccess;
        setPendingAction(null);
        setModalOpen(false);
        setTimeout(() => cb(), 60);
      } else {
        setStatusMsg(
          tr(
            lang,
            `অভিনন্দন! +${bnNum(added, 'bn')} ক্রেডিট যুক্ত হয়েছে।`,
            `Success! +${added} credits added.`
          )
        );
      }
    },
    [lang, pendingAction, persist]
  );

  const handleWatchRewardedAd = useCallback(async () => {
    if (adBusy) return;
    setAdBusy(true);
    setStatusMsg('');
    setAdUnavailable(false);
    try {
      const bgMod = (NativeModules as any)?.JobMamaBg;
      if (Platform.OS === 'android' && bgMod?.showRewardedAd) {
        const res = await bgMod.showRewardedAd();
        if (res?.earned) {
          const cfgAmt = configRef.current.rewardAdAmount;
          const amt = typeof res.amount === 'number' && res.amount > 0 ? Math.max(res.amount, cfgAmt) : cfgAmt;
          applyCreditsAndContinue(amt, true, false);
          return;
        }
        if (res?.error) {
          setAdUnavailable(true);
          setStatusMsg(String(res.error));
        } else {
          setStatusMsg(
            tr(
              lang,
              `সম্পূর্ণ ভিডিও অ্যাড দেখলে তবেই +${bnNum(configRef.current.rewardAdAmount, 'bn')} ক্রেডিট যোগ হবে।`,
              `Watch the full video ad to earn +${configRef.current.rewardAdAmount} credits.`
            )
          );
        }
      } else {
        setAdUnavailable(true);
        setStatusMsg(tr(lang, 'এই ডিভাইসে ভিডিও অ্যাড উপলব্ধ নয়।', 'Video ads unavailable on this device.'));
      }
    } catch {
      setAdUnavailable(true);
      setStatusMsg(tr(lang, 'এই মুহূর্তে ভিডিও অ্যাড লোড হয়নি। একটু পর আবার চেষ্টা করুন।', 'Could not load video ad right now.'));
    } finally {
      setAdBusy(false);
    }
  }, [adBusy, applyCreditsAndContinue, lang]);

  const canUseDailyBackup = state.lastBackupDate !== todayIso();

  return (
    <CreditsContext.Provider value={{ credits: state.balance, config, spendCredits, openWallet }}>
      {children}

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!adBusy) {
            setModalOpen(false);
            setPendingAction(null);
          }
        }}
      >
        <View style={st.overlay}>
          <View style={[st.sheet, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={st.topRow}>
              <View style={[st.coinBadge, { backgroundColor: '#FEF3C7' }]}>
                <Coins size={18} color="#D97706" />
                <Text style={{ color: '#92400E', fontWeight: '900', fontSize: 14 }}>
                  {bnNum(state.balance, lang)} {tr(lang, 'ক্রেডিট', 'Credits')}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  if (!adBusy) {
                    setModalOpen(false);
                    setPendingAction(null);
                  }
                }}
                style={[st.closeBtn, { backgroundColor: theme.chipBg }]}
              >
                <X size={16} color={theme.text} />
              </Pressable>
            </View>

            <Text style={[st.title, { color: theme.text }]}>
              {pendingAction
                ? tr(
                    lang,
                    `${pendingAction.reason} চালু করতে ${bnNum(pendingAction.amount, 'bn')} ক্রেডিট প্রয়োজন`,
                    `${pendingAction.amount} credits needed for ${pendingAction.reason}`
                  )
                : tr(lang, 'JobMama ফ্রি ক্রেডিট ওয়ালেট', 'JobMama Free Credit Wallet')}
            </Text>

            <Text style={[st.sub, { color: theme.textSub }]}>
              {tr(
                lang,
                `কোনো টাকা লাগবে না! মাত্র ১টি ছোট ভিডিও অ্যাড দেখলেই সাথে সাথে +${bnNum(config.rewardAdAmount, 'bn')} ফ্রি ক্রেডিট পাবেন এবং সাথে সাথেই ক্লাস বা পরীক্ষা শুরু হয়ে যাবে।`,
                `100% free! Watch one short video ad to instantly get +${config.rewardAdAmount} credits and continue seamlessly.`
              )}
            </Text>

            <View style={[st.rateCard, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>
                • একাডেমি ভিডিও ক্লাস: {bnNum(config.academyClass, 'bn')} ক্রেডিট (একবার আনলক করলে সারাদিন ফ্রি)
              </Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                • Live OMR এমসিকিউ এক্সাম: {bnNum(config.mcqExam, 'bn')} ক্রেডিট
              </Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                • AI ভয়েস মক ভাইভা: {bnNum(config.mockViva, 'bn')} ক্রেডিট
              </Text>
            </View>

            {Boolean(statusMsg) && (
              <Text style={[st.statusText, { color: adUnavailable ? '#D97706' : '#059669' }]}>
                {statusMsg}
              </Text>
            )}

            <Pressable
              onPress={() => void handleWatchRewardedAd()}
              disabled={adBusy}
              style={[st.watchBtn, { backgroundColor: '#155EEF', opacity: adBusy ? 0.7 : 1 }]}
            >
              {adBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <PlayCircle size={19} color="#FFFFFF" />
              )}
              <Text style={st.watchBtnText}>
                {adBusy
                  ? tr(lang, 'ভিডিও অ্যাড লোড হচ্ছে…', 'Loading video ad…')
                  : tr(
                      lang,
                      `ভিডিও অ্যাড দেখে +${bnNum(config.rewardAdAmount, 'bn')} ক্রেডিট নিন`,
                      `Watch Video Ad for +${config.rewardAdAmount} Credits`
                    )}
              </Text>
            </Pressable>

            {adUnavailable && canUseDailyBackup && (
              <Pressable
                onPress={() => applyCreditsAndContinue(BACKUP_FREE_CREDITS, false, true)}
                style={[st.backupBtn, { backgroundColor: theme.successBg, borderColor: theme.success }]}
              >
                <Gift size={16} color={theme.success} />
                <Text style={{ color: theme.success, fontSize: 12.5, fontWeight: '800' }}>
                  {tr(lang, `অ্যাড লোড হয়নি? দৈনিক ফ্রি +${bnNum(BACKUP_FREE_CREDITS, 'bn')} ক্রেডিট নিন`, `Ad unavailable? Claim +${BACKUP_FREE_CREDITS} daily backup credits`)}
                </Text>
              </Pressable>
            )}

            <View style={st.footerNote}>
              <Sparkles size={13} color={theme.textMuted} />
              <Text style={{ color: theme.textMuted, fontSize: 11.2, fontWeight: '600' }}>
                {tr(lang, 'চাকরির সার্কুলার, নোটিফিকেশন, PDF ও পত্রিকা সবসময় সম্পূর্ণ ফ্রি', 'Job circulars, alerts, PDFs & newspapers are always 100% free')}
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </CreditsContext.Provider>
  );
}

const st = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  coinBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16.5,
    fontWeight: '900',
    lineHeight: 23,
  },
  sub: {
    fontSize: 12.8,
    lineHeight: 19,
    marginTop: 6,
  },
  rateCard: {
    borderRadius: 13,
    borderWidth: 1,
    padding: 11,
    marginTop: 12,
  },
  statusText: {
    fontSize: 12.2,
    fontWeight: '800',
    marginTop: 10,
    textAlign: 'center',
  },
  watchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  watchBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  backupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 9,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 12,
  },
});
