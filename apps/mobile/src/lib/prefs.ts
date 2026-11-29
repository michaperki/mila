import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { dayOf, type Include, type Order } from './forms'
// Small per-device UI choices (live preview, English, vowels, sounds, haptics, voice, speed, studying). Failures fall back to defaults.
// English in the reader: only the sentence you tapped ('tap'), every sentence ('all'), or none.
export type EnglishMode = 'tap' | 'all' | 'off'
// voice: the read-aloud voice (lib/speech.ts); speechRate: '1', '0.5' or '0.25'.
// textSize: the reader's text scale, one of TEXT_SIZES. readerHint: the reader's one line of
// help, shown until the learner has selected a sentence once.
// Studying (practice.tsx): holdTip, whether to say a word on an English card can be held for its
// Hebrew (until it first is); which side a card shows first, the order, which cards, quiz mode, and
// whether each card says why it is in the round (studyWhy).
// Today (lib/today.ts): studyDays, the days studied on this phone (comma-separated); lastRead,
// where reading stopped (JSON). tableEnglish: English shown beside a table of forms (table.tsx).
// readerCursive, answerCursive: Hebrew drawn in cursive rather than print when reading, and on
// flashcards' answer sides (state/script.ts). sayOnTap: a word tapped in the reader is said aloud
// (Reader settings, 2026-11-27; on, to try it). readerDark: the Reader drawn at night (its
// moon / sun, 2026-11-29).
// The bonsai (lib/tree.ts): tree, the tree last shown on Home (JSON, with whose it is);
// treePending, activity not yet sent (JSON); treeMotion, whether it sways in the wind.
export type Front = 'he' | 'en' | 'mixed'
// studyPlanner: how a smart-order round is planned: Study's standard rules, or the unified ranking
// by value now (lib/scoring.ts planUnified), an experiment chosen in Study → Settings → Try.
export type Planner = 'standard' | 'unified'
export const TEXT_SIZES = [0.85, 1, 1.15, 1.3, 1.5]
type Prefs = {
  livePreview: boolean; english: EnglishMode; showNiqqud: boolean; sounds: boolean; haptics: boolean; voice: 'sarah' | 'charon'; speechRate: string; textSize: string; readerHint: boolean
  studyFront: Front; studyOrder: Order; studyCards: Include; studyQuiz: boolean; studyChoices: 'some' | 'all' | 'off'; studyWhy: boolean; holdTip: boolean; studyPlanner: Planner
  studyDays: string; lastRead: string; tableEnglish: boolean
  tree: string; treePending: string; treeMotion: boolean; readerCursive: boolean; answerCursive: boolean
  sayOnTap: boolean; readerDark: boolean
}
const defaults: Prefs = {
  livePreview: false, english: 'tap', showNiqqud: true, sounds: true, haptics: true, voice: 'sarah', speechRate: '1', textSize: '1', readerHint: true,
  studyFront: 'he', studyOrder: 'smart', studyCards: 'both', studyQuiz: false, studyChoices: 'some', studyWhy: false, holdTip: true, studyPlanner: 'standard',
  studyDays: '', lastRead: '', tableEnglish: true,
  tree: '', treePending: '', treeMotion: true, readerCursive: false, answerCursive: true,
  sayOnTap: true, readerDark: false,
}
const key = (name: keyof Prefs) => `mila.pref.${name}`
export async function getPref<K extends keyof Prefs>(name: K): Promise<Prefs[K]> {
  if (Platform.OS === 'web') return defaults[name]
  try {
    const saved = await SecureStore.getItemAsync(key(name))
    if (saved === null) return defaults[name]
    return (typeof defaults[name] === 'boolean' ? saved === 'true' : saved) as Prefs[K]
  } catch { return defaults[name] }
}
export function setPref<K extends keyof Prefs>(name: K, value: Prefs[K]) {
  if (Platform.OS !== 'web') void SecureStore.setItemAsync(key(name), String(value)).catch(() => {})
}

// Notes today as a day studied (once a day; the last 60 days are kept).
let noted = ''
export async function noteStudyDay(now = Date.now()) {
  const today = dayOf(now)
  if (noted === today) return
  noted = today
  const days = (await getPref('studyDays')).split(',').filter(Boolean)
  if (!days.includes(today)) setPref('studyDays', [...days, today].slice(-60).join(','))
}

// Where reading stopped (lib/today.ts LastRead), for Continue reading.
export const rememberRead = (id: string, segment: number, title: string) =>
  setPref('lastRead', JSON.stringify({ id, segment, title, at: Date.now() }))
