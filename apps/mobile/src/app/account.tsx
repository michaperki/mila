import { Children, type ReactNode, useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { router } from '../lib/nav'
import { ActivityIndicator, Alert, Linking, StyleSheet, Switch, Text, type TextStyle, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { AccountGate, colors, ErrorNotice, Page, Pressy, styles, TextButton } from '../components/ui'
import { request } from '../lib/api'
import { applyLatestUpdate, describeVersion, PRIVACY_URL } from '../lib/app-info'
import { ChangePassword, ResetPassword } from '../components/Passwords'
import { DebugCapture } from '../components/DebugCapture'
import { useSession } from '../state/session'
import { clearVocab } from '../state/vocab'
import { useVowels } from '../state/vowels'
import { CURSIVE_FONT, useCursive } from '../state/script'
import { feedbackSettings, setFeedback } from '../lib/feedback'
import { setVoice, speak, useSpeech, VOICES, type Voice } from '../lib/speech'
import { ListenButton } from '../components/Listen'
import { getPref, setPref } from '../lib/prefs'
import { lastTree, plantedOn, type Tree } from '../lib/tree'
import { shareBackup, shareTask, type TaskName } from '../lib/data-export'
import { outcome, useOffer, useVisit } from '../lib/usage'
import { Seen } from '../components/Seen'
// Account → AI spend, for the developers only (ADMIN_EMAILS on the server; everyone else gets a
// 403 and sees nothing): this month's paid calls across all learners, by feature and by learner,
// and how many answers came from the cache instead (free).
type Usage = { since: string; cost: number; requests: number; features: { feature: string; requests: number; cacheHits?: number; cost: number }[]; users: { email: string; requests: number; cost: number }[] }
const FEATURES: Record<string, string> = { page: 'Page reads', word: 'Word explanations', glosses: 'Sentence meanings', forms: 'Practice cards', variation: 'New sentences', table: 'Tables of forms', root: 'Root families', ocr: 'Text recognition', translate: 'Translation', speech: 'Listening', 'card-words': 'Card words, prepared ahead', 'card-words-now': 'Card words, while studying' }
// Played when a voice is picked, so the choice is heard straight away.
const SAMPLE = 'מָחָר יֵשׁ לִי מִבְחָן בְּחֶשְׁבּוֹן.'
const dollars = (value: number) => (value > 0 && value < 0.01 ? '< $0.01' : `$${value.toFixed(2)}`)

export default function Account() {
  const { session, signOut, error: restoreError } = useSession()
  const [error, setError] = useState<string | null>(null)
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const checkForUpdate = async () => {
    setChecking(true); setUpdateStatus(null)
    // "Updating" is recorded before the app restarts into the update, so it isn't lost.
    try { if (!(await applyLatestUpdate(() => outcome('account', 'update found')))) { outcome('account', 'already latest'); setUpdateStatus('You have the latest version.') } }
    catch { outcome('account', 'update check failed'); setUpdateStatus('Could not check for updates. Try again with a connection.') } finally { setChecking(false) }
  }
  const [, setShowVowels, showVowels] = useVowels()
  const [cursive, setCursive] = useCursive('reader')
  const [cursiveAnswers, setCursiveAnswers] = useCursive('answers')
  const [feelings, setFeelings] = useState(feedbackSettings)
  const toggle = (name: 'sounds' | 'haptics', value: boolean) => { accountPick(name, { value }); setFeedback(name, value); setFeelings(feedbackSettings()) }
  const { voice } = useSpeech()
  const chooseVoice = (id: Voice) => { accountPick('voice', { value: id }); setVoice(id); void speak(SAMPLE, session?.token, `sample-${id}`) }
  const [usage, setUsage] = useState<Usage | null>(null)
  const [tree, setTree] = useState<Tree | null>(null)
  const [sway, setSway] = useState(true)
  useFocusEffect(useCallback(() => {
    void lastTree(session).then(setTree)
    void getPref('treeMotion').then(setSway)
  }, [session]))
  const chooseSway = (value: boolean) => { accountPick('tree in the wind', { value }); setSway(value); setPref('treeMotion', value) }
  useFocusEffect(useCallback(() => {
    if (!session) return
    const controller = new AbortController()
    void request<Usage>('ai-usage', { token: session.token, signal: controller.signal }).then(setUsage, () => {})
    return () => controller.abort()
  }, [session]))
  // Usage (lib/usage.ts): Account's controls each visit, the developer ones only for developers
  // (the AI spend answering says who is one). Its developer panels are recorded as seen when
  // they scroll into view.
  const visit = useVisit()
  const admin = !!session && !!usage
  // The row opened now (Password, AI spend, Debug capture, Testers' passwords), one at a time.
  const [open, setOpen] = useState<string | null>(null)
  const accountPick = useOffer('account', visit, [
    'check for updates', 'vowels', 'cursive for reading', 'cursive for answers', 'voice', 'hear the voice', 'sounds', 'haptics', 'tree in the wind',
    privacyOpen ? 'privacy: show less' : 'privacy: learn more', privacyOpen && 'privacy policy',
    admin && 'ai spend', admin && 'open learning insights', admin && 'open debug capture', admin && open === 'debug' && 'debug capture', admin && 'temporary password',
    !!session && 'change password', !!session && 'back up my data', !!session && 'words to organise', !!session && 'words in the wrong form', !!session && 'import changes',
    !!session && 'delete all saved words', !!session && 'sign out', !!session && 'delete account',
  ])
  const [vocabStatus, setVocabStatus] = useState<string | null>(null)
  const clearVocabulary = () => Alert.alert('Delete all saved words?', 'Every saved word and its practice history will be removed. This can\'t be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete all', style: 'destructive', onPress: () => {
      outcome('account', 'deleted all saved words')
      setVocabStatus(null)
      void request<{ deleted?: number }>('vocab?all=1', { token: session!.token, method: 'DELETE' })
        .then(data => { clearVocab(session!); setVocabStatus(`Deleted ${data.deleted ?? 0} ${data.deleted === 1 ? 'word' : 'words'}.`) }, (failure: Error) => setError(failure.message))
    } },
  ])
  // Your data out (lib/data-export.ts): a backup, or the words a task works on for an AI.
  const [exporting, setExporting] = useState<string | null>(null)
  const exportData = async (what: 'backup' | TaskName) => {
    if (!session || exporting) return
    accountPick(what === 'backup' ? 'back up my data' : what === 'classify-v1' ? 'words to organise' : 'words in the wrong form')
    setExporting(what); setError(null)
    setVocabStatus(null)
    try {
      if (what === 'backup') await shareBackup(session)
      else {
        const { sent, waiting } = await shareTask(session, what)
        setVocabStatus(!sent ? (what === 'classify-v1' ? 'Every word is organised. New words are organised as you save them.' : 'No words need fixing.')
          : sent < waiting ? `The file has ${sent} of the ${waiting} words waiting. Import the answer, then share again for the next ${Math.min(waiting - sent, sent)}.` : null)
      }
    }
    catch (failure) { setError((failure as Error).message) }
    finally { setExporting(null) }
  }
  const [deleting, setDeleting] = useState(false)
  // Everything kept for the account goes (the `account` function); then this phone signs out.
  const deleteAccount = () => Alert.alert('Delete your account?', 'Your account, saved words, passages, practice history and tree are deleted for good. This can\'t be undone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete account', style: 'destructive', onPress: () => {
      setDeleting(true); setError(null)
      void request('account', { token: session!.token, method: 'DELETE' })
        .then(async () => { clearVocab(session!); await signOut(); router.replace('/'); Alert.alert('Your account was deleted.') }, (failure: Error) => setError(failure.message))
        .finally(() => setDeleting(false))
    } },
  ])
  // Account as a compact list (2026-11-29): the app and its updates first, then preferences, the
  // account, your data, and the developers' tools (AI spend, Learning Insights, debug capture and
  // testers' passwords), each group a card of rows; what has more to it opens in its row.
  const toggleOpen = (name: string, option: string) => { const opening = open !== name; accountPick(option, { value: opening ? 'open' : 'close' }); setOpen(opening ? name : null) }
  return <Page>
    <ErrorNotice message={error || restoreError} />
    {session ? <View style={list.header}>
      <Ionicons name="person-circle-outline" size={34} color={colors.green} />
      <View style={{ flex: 1 }}>
        <Text style={list.title} numberOfLines={1}>{session.user.email}</Text>
        <Text style={list.detail}>{session.user.tier === 'premium' ? 'Premium' : 'Free'} account</Text>
      </View>
    </View> : <AccountGate />}

    <Group title="App">
      <Row title="Version" detail={updateStatus ? `${describeVersion()}\n${updateStatus}` : describeVersion()}
        right={<Pressy moment="tick" accessibilityRole="button" disabled={checking} onPress={() => { accountPick('check for updates'); void checkForUpdate() }} style={list.pill}>
          {checking ? <ActivityIndicator color={colors.green} /> : <Text style={list.pillLabel}>Check for updates</Text>}
        </Pressy>} />
    </Group>

    <Group title="Preferences">
      <Toggle title="Vowel marks (niqqud)" detail="Reader, explanations, cards and your words" value={showVowels} onChange={value => { accountPick('vowels', { value }); setShowVowels(value) }} />
      <Toggle title="Cursive for reading" detail="כתב יד in the reader and your words" value={cursive} onChange={value => { accountPick('cursive for reading', { value }); setCursive(value) }} />
      <Toggle title="Cursive for card answers" detail="The answer side of a flashcard" value={cursiveAnswers} onChange={value => { accountPick('cursive for answers', { value }); setCursiveAnswers(value) }} />
      {(cursive || cursiveAnswers) && <Row title="שלום, מה שלומך?" titleStyle={{ fontFamily: CURSIVE_FONT, fontWeight: 'normal', fontSize: 20, writingDirection: 'rtl' }} />}
      <Row title="Voice" detail={session ? 'Reads Hebrew aloud everywhere' : 'Sign in for these voices; your phone\'s own voice reads until then'}
        right={<View style={[styles.row, { gap: 6, flexWrap: 'nowrap' }]}>
          {VOICES.map(option => <Pressy key={option.id} moment="select" accessibilityRole="radio" accessibilityState={{ checked: voice === option.id }} accessibilityLabel={`${option.name}, ${option.detail}`} onPress={() => chooseVoice(option.id)}
            style={[list.pill, voice === option.id && list.pillOn]}><Text style={list.pillLabel}>{option.name}</Text></Pressy>)}
          <ListenButton text={SAMPLE} accessibilityLabel="Hear the selected voice" onListen={() => accountPick('hear the voice')} />
        </View>} />
      <Toggle title="Sounds" detail="In practice and when you save a word" value={feelings.sounds} onChange={value => toggle('sounds', value)} />
      <Toggle title="Haptics" detail="Taps you feel" value={feelings.haptics} onChange={value => toggle('haptics', value)} />
      <Toggle title="Tree in the wind" detail={`${tree && plantedOn(tree) ? `${plantedOn(tree)} · ` : ''}Still with Reduce Motion`} value={sway} onChange={chooseSway} />
    </Group>

    <Group title="Account">
      {session && <Row title="Password" chevron={open === 'password' ? 'up' : 'down'} onPress={() => toggleOpen('password', 'change password')}>
        {open === 'password' && <ChangePassword session={session} plain />}
      </Row>}
      <Row title="Privacy" detail="What is sent where" chevron={privacyOpen ? 'up' : 'down'} onPress={() => { accountPick(privacyOpen ? 'privacy: show less' : 'privacy: learn more'); setPrivacyOpen(!privacyOpen) }}>
        {privacyOpen && <View style={{ gap: 8 }}>
          {/* Who those services are stays here and in the policy, out of the everyday screens. */}
          <Text style={list.copy}>{'Photos are sent to services that find, correct and translate the text: Google to find it and, when you read a page, Anthropic\'s Claude to correct and translate it. Mila doesn\'t keep your photos.'}</Text>
          <Text style={list.copy}>Only passages you choose to save are added to your library.</Text>
          <Text style={list.copy}>{'Words and sentences you look up are sent to Anthropic\'s Claude to explain them, and text you listen to is sent to ElevenLabs or Google to be read aloud.'}</Text>
          <Text style={list.copy}>Live preview is off until you turn it on in the camera. It samples a few images instead of every video frame, needs internet, and pauses after a short session.</Text>
          <TextButton title="Privacy policy" color={colors.green} onPress={() => { accountPick('privacy policy'); void Linking.openURL(PRIVACY_URL) }} />
        </View>}
      </Row>
      {session && <Row title="Sign out" onPress={() => { accountPick('sign out'); void signOut().catch(e => setError(e.message)) }} />}
      {session && <Row title={deleting ? 'Deleting account…' : 'Delete account'} danger onPress={() => { if (!deleting) { accountPick('delete account'); deleteAccount() } }} />}
    </Group>

    {session && <Group title="Your data">
      <Row title="Back up my data" detail="Your words, cards, history, passages and study log" busy={exporting === 'backup'} onPress={() => void exportData('backup')} />
      <Row title="Words to organise by theme" detail="For ChatGPT or Claude, up to 150 at a time" busy={exporting === 'classify-v1'} onPress={() => void exportData('classify-v1')} />
      <Row title="Words saved in the wrong form" detail="For ChatGPT or Claude" busy={exporting === 'normalize-v1'} onPress={() => void exportData('normalize-v1')} />
      <Row title="Import changes" detail="Paste their answer; you see every change first" chevron="forward" onPress={() => { accountPick('import changes'); router.push('/import') }} />
      {!!vocabStatus && <Row title={vocabStatus} titleStyle={list.copy} />}
      <Row title="Delete all saved words" danger onPress={() => { accountPick('delete all saved words'); clearVocabulary() }} />
    </Group>}

    {/* The spend summary answers only for the developers, so it also says who sees these. */}
    {session && !!usage && <Group title="Developer tools" note="Only you see these, as a developer.">
      <Seen surface="account" panel="ai spend">
        <Row title="AI spend this month" detail="Everyone, at list prices before free tiers" value={dollars(usage.cost)} chevron={open === 'spend' ? 'up' : 'down'} onPress={() => toggleOpen('spend', 'ai spend')}>
          {open === 'spend' && <View style={{ gap: 6 }}>
            {usage.features.map(row => <Amount key={row.feature} label={`${FEATURES[row.feature] || row.feature} · ${row.requests}${row.cacheHits ? ` · ${row.cacheHits} cached` : ''}`} amount={dollars(row.cost)} />)}
            <View style={list.rule} />
            {usage.users.map(row => <Amount key={row.email} label={`${row.email} · ${row.requests}`} amount={dollars(row.cost)} />)}
          </View>}
        </Row>
      </Seen>
      <Seen surface="account" panel="learning insights">
        <Row title="Learning Insights" detail="What Mila saw, took from it, and got wrong" chevron="forward" onPress={() => { accountPick('open learning insights'); router.push('/insights') }} />
      </Seen>
      <Seen surface="account" panel="debug capture">
        <Row title="Debug capture" detail="Open it on a laptop at /debug.html" chevron={open === 'debug' ? 'up' : 'down'} onPress={() => toggleOpen('debug', 'open debug capture')}>
          {open === 'debug' && <DebugCapture session={session} plain />}
        </Row>
      </Seen>
      <Seen surface="account" panel="temporary password">
        <Row title="Testers' passwords" detail="A temporary password for a tester" chevron={open === 'testers' ? 'up' : 'down'} onPress={() => toggleOpen('testers', 'temporary password')}>
          {open === 'testers' && <ResetPassword session={session} plain />}
        </Row>
      </Seen>
    </Group>}
  </Page>
}

// A group of rows under a small heading, as one card.
function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean)
  return <View style={{ gap: 6 }}>
    <Text style={list.group}>{title}</Text>
    <View style={list.card}>
      {rows.map((child, i) => <View key={i} style={i > 0 && list.divider}>{child}</View>)}
    </View>
    {!!note && <Text style={[list.detail, { paddingHorizontal: 4 }]}>{note}</Text>}
  </View>
}

// One row: its title and a short detail, and on the right a value, a control or a chevron. A row
// with more to it opens that under itself (`children`).
function Row({ title, detail, value, right, chevron, danger, busy, onPress, titleStyle, children }: {
  title: string; detail?: string; value?: string; right?: ReactNode; chevron?: 'forward' | 'down' | 'up'; danger?: boolean; busy?: boolean; onPress?: () => void
  titleStyle?: TextStyle; children?: ReactNode
}) {
  const body = <View style={list.row}>
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={[list.title, danger && { color: colors.red }, titleStyle]}>{title}</Text>
      {!!detail && <Text style={list.detail}>{detail}</Text>}
    </View>
    {busy ? <ActivityIndicator color={colors.green} /> : <>
      {!!value && <Text style={list.value}>{value}</Text>}
      {right}
      {!!chevron && <Ionicons name={chevron === 'forward' ? 'chevron-forward' : chevron === 'up' ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />}
    </>}
  </View>
  return <View>
    {onPress ? <Pressy moment={null} depth={0.99} accessibilityRole="button" disabled={busy} onPress={onPress}>{body}</Pressy> : body}
    {!!children && <View style={list.inside}>{children}</View>}
  </View>
}

function Toggle({ title, detail, value, onChange }: { title: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  return <Row title={title} detail={detail} right={<Switch value={value} onValueChange={onChange} trackColor={{ true: colors.green }} accessibilityLabel={title} />} />
}

// A spend line: its label wraps in its own column; the amount keeps one, right-aligned.
function Amount({ label, amount }: { label: string; amount: string }) {
  return <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
    <Text style={[list.copy, { flex: 1 }]}>{label}</Text>
    <Text style={[list.copy, list.amount]}>{amount}</Text>
  </View>
}

const list = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  group: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: colors.muted, paddingHorizontal: 4 },
  card: { borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, paddingVertical: 10 },
  inside: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  detail: { fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { fontSize: 16, fontWeight: '700', color: colors.ink },
  copy: { fontSize: 14, lineHeight: 21, color: colors.muted },
  amount: { width: 76, textAlign: 'right', color: colors.ink, fontVariant: ['tabular-nums'] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 4 },
  pill: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  pillOn: { borderColor: colors.green, backgroundColor: colors.lime },
  pillLabel: { fontSize: 14, fontWeight: '600', color: colors.green },
})
