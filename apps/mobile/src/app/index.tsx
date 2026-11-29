import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { router } from '../lib/nav'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Ionicons from '@expo/vector-icons/Ionicons'
import { Bonsai, type BonsaiHandle, type BonsaiPart } from '../bonsai/Bonsai'
import { hourNow } from '../bonsai/sky'
import { DraggableSheet } from '../components/Motion'
import { Button, colors, ErrorNotice, Pressy, TextButton } from '../components/ui'
import { request } from '../lib/api'
import { textFromDocument } from '../lib/documents'
import { feel } from '../lib/feedback'
import { ago, freshStages, studyPool } from '../lib/forms'
import { APPEAR, DISAPPEAR } from '../lib/motion'
import { latestRead } from '../lib/library'
import { getPref, setPref } from '../lib/prefs'
import { askBeforeResuming, roundProgress } from '../lib/rounds'
import { loadRound } from '../lib/saved-round'
import { type LastRead, parseLastRead } from '../lib/today'
import { lastShown, loadTree, rememberTree, SAPLING, takeTended, type Tree, treeLine } from '../lib/tree'
import type { TextDoc } from '../lib/types'
import { useSession } from '../state/session'
import { useOffer, useVisit } from '../lib/usage'
import { useVocab } from '../state/vocab'

// Home: the learner's bonsai, and the two things to do here, Read and Study. The tree is the
// whole record of how studying goes (lib/tree.ts): no counts, streaks or badges, only one quiet
// line saying how it is. It opens on the tree last shown and grows into today's, so what was
// just done is seen happening; after studying it also gives one soft breath of wind.
export default function Home() {
  const { session, setRecognition } = useSession()
  const { entries, loaded, error: vocabError } = useVocab(session)
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const bonsai = useRef<BonsaiHandle>(null)
  const [tree, setTree] = useState<Tree | null>(null)
  // Whether there were saved words when the tree was last shown, until they are loaded again.
  const [hadWords, setHadWords] = useState<boolean | undefined>()
  const [focused, setFocused] = useState(true)
  const [visit, setVisit] = useState(0)
  const [hour, setHour] = useState(hourNow)
  const [sway, setSway] = useState(true)
  const [panel, setPanel] = useState(220)
  const [reading, setReading] = useState(false)
  const [lastRead, setLastRead] = useState<LastRead | null>(null)
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)
  // The library as last loaded on this visit, for Continue reading.
  const library = useRef<TextDoc[] | null>(null)
  const sessionNow = useRef(session)
  useEffect(() => { sessionNow.current = session }, [session])
  // The words Study has started and not (lib/forms.ts studyPool), and what Mila suggests studying
  // next among those started, the most recently studied first: a stage it has just brought in.
  // A suggestion, never a count.
  const pool = useMemo(() => studyPool(entries), [entries])
  const next = useMemo(() => freshStages([...pool.started].reverse(), 1)[0], [pool])
  // A round of Study left unfinished, which Study opens on (lib/rounds.ts), and when it was last
  // studied, said when it was hours ago.
  const [round, setRound] = useState<{ at: number; of: number; since: string } | null>(null)

  useFocusEffect(useCallback(() => {
    setFocused(true); setVisit(value => value + 1); setHour(hourNow())
    // Where reading stopped as this phone remembers it, at once; then as the library has it.
    void getPref('lastRead').then(value => setLastRead(parseLastRead(value)))
    const signedIn = sessionNow.current
    const saved = signedIn ? loadRound(signedIn.user.id) : null
    const progress = roundProgress(saved)
    setRound(progress ? { ...progress, since: askBeforeResuming(saved) ? ago(progress.savedAt) : '' } : null)
    if (signedIn) void request<{ texts?: TextDoc[] }>('texts', { token: signedIn.token }).then(({ texts = [] }) => {
      library.current = texts
      void getPref('lastRead').then(value => {
        const read = continueFrom(texts, parseLastRead(value))
        setLastRead(read); setPref('lastRead', read ? JSON.stringify(read) : '')
      })
    }, () => {})
    void getPref('treeMotion').then(setSway)
    // The light follows the clock while Home is open.
    const clock = setInterval(() => setHour(hourNow()), 5 * 60 * 1000)
    return () => { setFocused(false); clearInterval(clock) }
  }, []))

  // Once per visit: the tree last shown at once, from the phone, then today's from the server.
  // Neither waits for the saved words. Offline, the last one stays.
  const owner = session?.user.id
  const loadedVisit = useRef('')
  useEffect(() => {
    if (!session) { setTree(SAPLING); setHadWords(undefined); return }
    // Visit 0 is the first render, before the focus effect has counted this visit.
    if (!visit || loadedVisit.current === `${owner}:${visit}`) return
    loadedVisit.current = `${owner}:${visit}`
    const greet = takeTended()
    let live = true
    void (async () => {
      const shown = await lastShown(session)
      if (live && shown) { setTree(current => current ?? shown.tree); setHadWords(current => current ?? shown.hasWords) }
      try {
        const fresh = await loadTree(session)
        if (!live) return
        setTree(fresh)
        // After the tree has had a moment to grow into its new state.
        if (greet) setTimeout(() => bonsai.current?.celebrate(), 1200)
      } catch { if (live) setTree(current => current ?? shown?.tree ?? SAPLING) }
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, visit])
  // Words that failed to load say nothing about whether there are any.
  const hasWords = entries.length > 0 || (loaded && !vocabError ? false : hadWords)
  useEffect(() => {
    if (session && tree && tree !== SAPLING && hasWords !== undefined) rememberTree(session, tree, hasWords)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, hasWords])

  // The passage comes from the library, so it opens as saved, at the sentence where reading stopped.
  const continueReading = async () => {
    if (!session || !lastRead) return
    setOpening(true); setOpenError(null)
    try {
      const doc = library.current?.find(item => item.id === lastRead.id)
        ?? (await request<{ texts?: TextDoc[] }>('texts', { token: session.token })).texts?.find(item => item.id === lastRead.id)
      if (!doc) { setPref('lastRead', ''); setLastRead(null); setOpenError('That passage is no longer in your library.'); return }
      const recognition = textFromDocument(doc)
      const startAt = lastRead.segment < (recognition.segments?.length ?? 0) ? lastRead.segment : undefined
      setRecognition({ ...recognition, startAt })
      setReading(false)
      router.push('/reader')
    } catch (failure) { setOpenError((failure as Error).message) } finally { setOpening(false) }
  }
  const go = (path: '/camera' | '/compose' | '/library') => { setReading(false); router.push(path) }
  // Usage (lib/usage.ts): Home's controls, and the Read sheet's choices each time it is open.
  const shownNow = useVisit()
  // Read (2026-11-29): with a passage to come back to, it goes straight back to where reading
  // stopped (`resume reading`); New opens the ways to start another (`new passage`). With none,
  // Read opens them (`read`). The sheet's showing says which opened it (its offer's `by`).
  const resumable = !!session && !!lastRead
  const homePick = useOffer('home', shownNow, [resumable ? 'resume reading' : 'read', 'new passage', 'library', 'study', 'your words', 'account', !!tree && 'touch the tree'])
  const starters = !!session && !lastRead
  const readPick = useOffer('read', reading ? shownNow : null, [starters && 'starters', 'photo', 'paste', 'dismiss'])
  const touched = useCallback((part: BonsaiPart) => { homePick('touch the tree', { value: part }); feel(part === 'foliage' ? 'tick' : 'select') }, [homePick])

  // Said only once it is known, so it never shows a young tree's line that then changes;
  // a blank line until then keeps the panel, and the tree above it, where they will be.
  const line = tree && (!session || hasWords !== undefined) ? treeLine(tree, !!hasWords, !!session) : '\u00A0'
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()

  return <View style={home.page}>
    {tree && <Bonsai ref={bonsai} style={StyleSheet.absoluteFill} growth={tree.growth} overgrowth={tree.overgrowth} vitality={tree.vitality} seed={tree.seed}
      ambient={sway && !reduceMotion} paused={!focused} haptics={false} hour={hour} onTouchPart={touched}
      inset={{ top: insets.top + 70, bottom: panel - 24 }} />}

    <View pointerEvents="box-none" style={[home.top, { paddingTop: insets.top + 10 }]}>
      <View style={{ gap: 2 }}>
        <Text style={home.date}>{date}</Text>
        <Text style={home.greeting}>{greeting(new Date().getHours())}</Text>
      </View>
      <Pressy moment="tick" depth={0.92} accessibilityRole="button" accessibilityLabel="Account and settings" hitSlop={10}
        onPress={() => { homePick('account'); router.push('/account') }} style={home.corner}>
        <Ionicons name="person-circle-outline" size={28} color={colors.ink} />
      </Pressy>
    </View>

    <View style={[home.panel, { paddingBottom: insets.bottom + 6 }]} onLayout={event => setPanel(event.nativeEvent.layout.height)}>
      <Text style={home.line} accessibilityLiveRegion="polite">{line}</Text>
      <ErrorNotice message={openError} />
      <View style={home.actions}>
        <View style={home.action}>
          <Button secondary title="Read" style={home.button} busy={opening} detail={resumable ? `Continue · ${lastRead!.title}` : undefined}
            onPress={() => { if (resumable) { homePick('resume reading'); void continueReading() } else { homePick('read'); setReading(true) } }} />
          {/* A new passage (a photo, pasted text) is always one tap away, beside the Library. */}
          <View style={home.links}>
            <Pressy moment={null} depth={0.95} accessibilityRole="button" accessibilityLabel="New passage: photograph a page or paste text" hitSlop={6}
              onPress={() => { homePick('new passage'); setReading(true) }} style={home.link}>
              <Ionicons name="add" size={16} color={colors.muted} /><Text style={home.linkLabel}>New</Text>
            </Pressy>
            <Pressy moment={null} depth={0.95} accessibilityRole="button" hitSlop={6} onPress={() => { homePick('library'); router.push('/library') }} style={home.link}>
              <Text style={home.linkLabel}>Library</Text>
            </Pressy>
          </View>
        </View>
        <View style={home.action}>
          {/* Just Study, unless a round is under way: then where it stands. */}
          <Button secondary={!round} title="Study" style={home.button}
            detail={session && round ? `Continue · ${round.at} of ${round.of}${round.since ? ` · ${round.since}` : ''}` : undefined}
            onPress={() => { homePick('study', { value: !session ? 'signed out' : round ? 'continue a round' : next ? 'suggested' : 'plain' }); router.push(session ? '/practice' : '/login') }} />
          <TextButton title="Your words" onPress={() => { homePick('your words'); router.push('/vocabulary') }} />
        </View>
      </View>
    </View>

    {reading && <ReadSheet onClose={() => { readPick('dismiss'); setReading(false) }}
      onCamera={() => { readPick('photo'); go('/camera') }} onPaste={() => { readPick('paste'); go('/compose') }} onStarters={starters ? () => { readPick('starters'); go('/library') } : undefined} />}
  </View>
}

// Where Continue reading goes: the passage the library says was opened last (lib/library.ts
// latestRead), or the one this phone remembers if it was read since and the library hasn't heard
// yet (the sentence is sent as it is selected), unless that is a starter passage and one of the
// learner's own has been read.
function continueFrom(texts: TextDoc[], remembered: LastRead | null): LastRead | null {
  const read = latestRead(texts)
  const doc = remembered && texts.find(item => item.id === remembered.id)
  if (!doc || !remembered) return read
  if (read && (remembered.at <= read.at || (doc.starter && !texts.find(item => item.id === read.id)?.starter))) return read
  return { ...remembered, title: read?.id === doc.id ? read.title : remembered.title }
}

// The ways a new text comes in: a photo of a page or pasted text (the passage being read is
// Read itself). Until something has been read, the starter passages every library begins with
// are offered too.
function ReadSheet({ onClose, onCamera, onPaste, onStarters }: {
  onClose: () => void; onCamera: () => void; onPaste: () => void; onStarters?: () => void
}) {
  const insets = useSafeAreaInsets()
  return <View style={StyleSheet.absoluteFill}>
    <Animated.View entering={APPEAR} exiting={DISAPPEAR} style={[StyleSheet.absoluteFill, home.scrim]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
    </Animated.View>
    <DraggableSheet onDismiss={onClose} accessibilityViewIsModal style={[home.sheet, { paddingBottom: insets.bottom + 14 }]}
      handle={<Text style={home.sheetTitle}>Read</Text>}>
      {onStarters && <Option icon="book-outline" title="Starter passages" detail="Beginner, intermediate and advanced" onPress={onStarters} />}
      <Option icon="camera-outline" title="Photograph a page" detail="A book, a sign, a letter" onPress={onCamera} />
      <Option icon="clipboard-outline" title="Paste text" detail="Hebrew from anywhere" onPress={onPaste} />
    </DraggableSheet>
  </View>
}

function Option({ icon, title, detail, busy, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; detail: string; busy?: boolean; onPress: () => void }) {
  return <Pressy accessibilityRole="button" accessibilityLabel={`${title}, ${detail}`} disabled={busy} onPress={onPress} depth={0.98}
    style={[home.option, busy && { opacity: 0.6 }]}>
    <View style={home.optionIcon}><Ionicons name={icon} size={22} color={colors.green} /></View>
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={home.optionTitle}>{title}</Text>
      <Text style={home.optionDetail} numberOfLines={1}>{detail}</Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color={colors.muted} />
  </Pressy>
}

// Hebrew for the time of day.
function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'בוקר טוב'
  if (hour >= 12 && hour < 17) return 'צהריים טובים'
  if (hour >= 17 && hour < 22) return 'ערב טוב'
  return 'לילה טוב'
}

const home = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 22 },
  date: { color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  greeting: { fontSize: 26, lineHeight: 34, fontWeight: '600', color: colors.ink, writingDirection: 'rtl', textAlign: 'left' },
  corner: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22, paddingTop: 14, gap: 12 },
  line: { fontSize: 16, lineHeight: 23, color: colors.ink, textAlign: 'center', opacity: 0.8 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1, gap: 0 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 10 },
  linkLabel: { fontSize: 15, fontWeight: '600', color: colors.muted },
  button: { minHeight: 56 },
  scrim: { backgroundColor: '#2A252038' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingHorizontal: 16, gap: 6, backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 1.5, color: colors.muted, textAlign: 'center', paddingBottom: 6, textTransform: 'uppercase' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  optionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime },
  optionTitle: { fontSize: 17, fontWeight: '600', color: colors.ink },
  optionDetail: { fontSize: 14, color: colors.muted },
})
