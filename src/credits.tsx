import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Coins, Gift, PlayCircle, Sparkles, X } from 'lucide-react-native';
import { bnNum } from './api';
import { tr, type AppTheme, type Lang } from './theme';

const CREDIT_STORE_KEY = 'jobmama-credits-v1';

export const CREDIT_COSTS = {
  ACADEMY_CLASS: 3,
  MCQ_EXAM: 5,
  MOCK_VIVA: 5,
} as const;

const WELCOME_CREDITS = 30;
const DAILY_FREE_BONUS = 20;
const REWARD_AD_CREDITS = 20;
const BACKUP_FREE_CREDITS = 10;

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
  spendCredits: (
    amount: number,
    reasonLabel: string,
    onSuccess: () => void,
    unlockKey?: string
  ) => void;
  openWallet: () => void;
};

const CreditsContext = createContext<CreditsContextValue>({
  credits: WELCOME_CREDITS,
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

export function HeaderCreditPill({ lang }: { lang: Lang }) {
  const { credits, openWallet } = useCredits();
  return (
    <Pressable
      onPress={openWallet}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 9,
        height: 33,
        borderRadius: 17,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F59E0B',
      }}
      hitSlop={4}
    >
      <Coins size={14} color="#D97706" />
      <Text style={{ color: '#92400E', fontSize: 12, fontWeight: '900' }}>
        {bnNum(credits, lang)}
      </Text>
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
  const [state, setState] = useState<PersistedCredits>({
    balance: WELCOME_CREDITS,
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

  // Load persisted balance & grant automatic +20 daily free bonus once per day
  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(CREDIT_STORE_KEY);
        const today = todayIso();
        if (!raw) {
          const initial: PersistedCredits = {
            balance: WELCOME_CREDITS,
            lastBonusDate: today,
            lastBackupDate: '',
            unlockedDate: today,
            unlockedKeys: [],
            adsWatched: 0,
          };
          persist(initial);
          return;
        }
        const parsed = JSON.parse(raw) as Partial<PersistedCredits>;
        let balance = typeof parsed.balance === 'number' && parsed.balance >= 0 ? parsed.balance : WELCOME_CREDITS;
        const lastBonusDate = typeof parsed.lastBonusDate === 'string' ? parsed.lastBonusDate : '';
        const lastBackupDate = typeof parsed.lastBackupDate === 'string' ? parsed.lastBackupDate : '';
        const unlockedKeys =
          parsed.unlockedDate === today && Array.isArray(parsed.unlockedKeys) ? parsed.unlockedKeys : [];

        // Daily auto refill bonus (+20 free credits every new day!)
        if (lastBonusDate !== today) {
          balance += DAILY_FREE_BONUS;
        }

        const next: PersistedCredits = {
          balance,
          lastBonusDate: today,
          lastBackupDate,
          unlockedDate: today,
          unlockedKeys,
          adsWatched: typeof parsed.adsWatched === 'number' ? parsed.adsWatched : 0,
        };
        persist(next);
      } catch {
        /* ignore */
      }
    })();
  }, [persist]);

  const spendCredits = useCallback(
    (amount: number, reasonLabel: string, onSuccess: () => void, unlockKey?: string) => {
      const cur = stateRef.current;
      const today = todayIso();
      const activeUnlocked = cur.unlockedDate === today ? cur.unlockedKeys : [];

      if (unlockKey && activeUnlocked.includes(unlockKey)) {
        onSuccess();
        return;
      }

      if (cur.balance >= amount) {
        const nextUnlocked = unlockKey ? [...activeUnlocked, unlockKey].slice(-200) : activeUnlocked;
        persist({
          ...cur,
          balance: cur.balance - amount,
          unlockedDate: today,
          unlockedKeys: nextUnlocked,
        });
        onSuccess();
        return;
      }

      // Not enough credits -> prompt user to watch a Rewarded Video Ad (+20 credits)
      setPendingAction({ amount, reason: reasonLabel, unlockKey, onSuccess });
      setStatusMsg('');
      setAdUnavailable(false);
      setModalOpen(true);
    },
    [persist]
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
          const amt = typeof res.amount === 'number' && res.amount > 0 ? res.amount : REWARD_AD_CREDITS;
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
              'সম্পূর্ণ ভিডিও অ্যাড দেখলে তবেই +২০ ক্রেডিট যোগ হবে।',
              'Watch the full video ad to earn +20 credits.'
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
    <CreditsContext.Provider value={{ credits: state.balance, spendCredits, openWallet }}>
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
                'কোনো টাকা লাগবে না! মাত্র ১টি ছোট ভিডিও অ্যাড দেখলেই সাথে সাথে +২০ ক্রেডিট রিস্টোর হয়ে যাবে। প্রতিদিন লগইনে ২০ ক্রেডিট ফ্রি পাবেন।',
                '100% free! Watch one short video ad to instantly restore +20 credits. You also get +20 free daily credits.'
              )}
            </Text>

            <View style={[st.rateCard, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700' }}>
                • একাডেমি ভিডিও ক্লাস: {bnNum(CREDIT_COSTS.ACADEMY_CLASS, 'bn')} ক্রেডিট (একবার আনলক করলে সারাদিন ফ্রি)
              </Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                • Live OMR এমসিকিউ এক্সাম: {bnNum(CREDIT_COSTS.MCQ_EXAM, 'bn')} ক্রেডিট
              </Text>
              <Text style={{ color: theme.textSub, fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                • AI ভয়েস মক ভাইভা: {bnNum(CREDIT_COSTS.MOCK_VIVA, 'bn')} ক্রেডিট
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
                  : tr(lang, 'ভিডিও অ্যাড দেখে +২০ ক্রেডিট নিন', 'Watch Video Ad for +20 Credits')}
              </Text>
            </Pressable>

            {adUnavailable && canUseDailyBackup && (
              <Pressable
                onPress={() => applyCreditsAndContinue(BACKUP_FREE_CREDITS, false, true)}
                style={[st.backupBtn, { backgroundColor: theme.successBg, borderColor: theme.success }]}
              >
                <Gift size={16} color={theme.success} />
                <Text style={{ color: theme.success, fontSize: 12.5, fontWeight: '800' }}>
                  {tr(lang, 'অ্যাড লোড হয়নি? দৈনিক ফ্রি +১০ ক্রেডিট নিন', 'Ad unavailable? Claim +10 daily backup credits')}
                </Text>
              </Pressable>
            )}

            <View style={st.footerNote}>
              <Sparkles size={13} color={theme.textMuted} />
              <Text style={{ color: theme.textMuted, fontSize: 11.2, fontWeight: '600' }}>
                {tr(lang, 'চাকরির সার্কুলার, নোটিফিকেশন ও পত্রিকা সবসময় সম্পূর্ণ ফ্রি', 'Job circulars, alerts & newspapers are always 100% free')}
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
