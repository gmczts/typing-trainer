/**
 * Static per-language metadata — the lightweight half of each plugin that does
 * NOT import any word JSON. The home screen and dashboard render solely from
 * this module; full language plugins are loaded lazily via ./index.ts.
 *
 * KEEP IN SYNC with each language plugin (name / nativeEmblem / englishName /
 * tagline / color / speechLang / isStub / wordCount).
 */
import type { LanguageId } from '../core/types'

export interface LanguageMeta {
  id: LanguageId
  name: string
  nativeEmblem: string
  englishName: string
  tagline: string
  color: string
  speechLang: string
  isStub: boolean
  wordCount: number
}

export const LANGUAGE_META: LanguageMeta[] = [
  {
    id: 'english',
    name: '英文',
    nativeEmblem: 'A',
    englishName: 'English · 常用 10,000 詞',
    tagline: '10,000 個最常用字詞 · 詞頻 6 階 · 意象拆詞與詞形變化',
    color: '#1d5c8c',
    speechLang: 'en-US',
    isStub: false,
    wordCount: 10000,
  },
  {
    id: 'cantonese',
    name: '粵語',
    nativeEmblem: '粵',
    englishName: 'Cantonese · LichenIME 粵語雙拼',
    tagline: '10,500 個常用詞 · LichenIME 粵雙 v1/v2・粵拼全拼・SGPB · 聲調練習',
    color: '#c9381f',
    speechLang: 'zh-HK',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'wu',
    name: '吳語',
    nativeEmblem: '吳',
    englishName: 'Wu · 上海話吳語拼音',
    tagline: '10,500 個常用詞 · 吳語學堂拼音 · 清濁三分與入聲 -q',
    color: '#7c3a63',
    speechLang: 'zh-CN',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'korean',
    name: '韓文',
    nativeEmblem: '한',
    englishName: 'Korean · 두벌식',
    tagline: '10,500 個常用詞 · 兩套式韓文鍵盤 · 字母拆解',
    color: '#2556b8',
    speechLang: 'ko-KR',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'korean-grammar',
    name: '韓文文法',
    nativeEmblem: '문',
    englishName: 'Korean · 文法 TOPIK 1–6',
    tagline: '551 條文法 · TOPIK 1→6 · 兩套式輸入與韓日對照',
    color: '#3b4db8',
    speechLang: 'ko-KR',
    isStub: false,
    wordCount: 551,
  },
  {
    id: 'spanish',
    name: '西班牙文',
    nativeEmblem: 'Ñ',
    englishName: 'Spanish · Acentos',
    tagline: '10,500 個常用詞 · 重音寬鬆／嚴格切換 · 最小對立對',
    color: '#b07410',
    speechLang: 'es-ES',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'spanish-grammar',
    name: '西班牙文文法',
    nativeEmblem: '¿',
    englishName: 'Spanish · 文法 CEFR A1–C2',
    tagline: '240 條文法 · CEFR A1→C2 · 虛擬式與西英對照',
    color: '#9c4a1a',
    speechLang: 'es-ES',
    isStub: false,
    wordCount: 240,
  },
  {
    id: 'german',
    name: '德語',
    nativeEmblem: 'ß',
    englishName: 'German · Umlaute & Genus',
    tagline: '10,500 個常用詞 · 變音／ß 寬鬆與嚴格模式 · der/die/das 性別標註',
    color: '#2e5d4b',
    speechLang: 'de-DE',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'german-grammar',
    name: '德語文法',
    nativeEmblem: '§',
    englishName: 'German · 文法 CEFR A1–C2',
    tagline: '240 條文法 · CEFR A1→C2 · 格位語序與德英對照',
    color: '#1f4e5f',
    speechLang: 'de-DE',
    isStub: false,
    wordCount: 240,
  },
  {
    id: 'japanese',
    name: '日文',
    nativeEmblem: 'あ',
    englishName: 'Japanese · 文法 N5–N1',
    tagline: '544 條文法 · N5→N1 · 羅馬音與假名輸入',
    color: '#6741b8',
    speechLang: 'ja-JP',
    isStub: false,
    wordCount: 544,
  },
  {
    id: 'japanese-vocab',
    name: '日文詞彙',
    nativeEmblem: '語',
    englishName: 'Japanese · 詞彙 N5–N1',
    tagline: '10,311 詞 · JLPT N5→N1 + 補充 · 假名／羅馬音輸入',
    color: '#a8451f',
    speechLang: 'ja-JP',
    isStub: false,
    wordCount: 10311,
  },
  {
    id: 'chinese',
    name: '中文',
    nativeEmblem: '拼',
    englishName: 'Chinese · HSK 1–9',
    tagline: '10,500 詞 · HSK 1→9 · 全拼與雙拼',
    color: '#0f6b64',
    speechLang: 'zh-CN',
    isStub: false,
    wordCount: 10500,
  },
  {
    id: 'poetry',
    name: '古典詩詞',
    nativeEmblem: '詩',
    englishName: 'Classical Poetry · 唐詩宋詞元曲',
    tagline: '120 首名篇 · 358 聯 · 普粵雙音／粵語朗讀／五種漸進模式',
    color: '#8e3226',
    speechLang: 'zh-TW',
    isStub: false,
    wordCount: 358,
  },
]

export const META_BY_ID: Record<LanguageId, LanguageMeta> = {
  english: LANGUAGE_META[0],
  cantonese: LANGUAGE_META[1],
  wu: LANGUAGE_META[2],
  korean: LANGUAGE_META[3],
  'korean-grammar': LANGUAGE_META[4],
  spanish: LANGUAGE_META[5],
  'spanish-grammar': LANGUAGE_META[6],
  german: LANGUAGE_META[7],
  'german-grammar': LANGUAGE_META[8],
  japanese: LANGUAGE_META[9],
  'japanese-vocab': LANGUAGE_META[10],
  chinese: LANGUAGE_META[11],
  poetry: LANGUAGE_META[12],
}
