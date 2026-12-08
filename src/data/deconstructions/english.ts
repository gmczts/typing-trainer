/**
 * Curated 7-layer word deconstruction pack for the English Core 20 verbs.
 * Written in natural Traditional Chinese (Taiwan usage).
 */
import type { WordDeconstruction } from '../../core/types'

export const ENGLISH_DECONSTRUCTIONS: WordDeconstruction[] = [
  {
    wordId: 'english:0',
    word: 'make',
    languageId: 'english',
    tagline: 'make = 無中生有，造出來',
    diagram: { presetId: 'make', caption: 'get（拿現成的）' },
    formula: { parts: ['原本沒有', '人的手藝'], result: '新東西，make' },
    primitiveScene:
      '左邊一個虛線的杯子，現在還不存在。右邊一個人雙手捧著一隻實心的杯子，剛做出來。一支箭從空無走到有形。原來沒有的東西，被人做成了，這就是 make。',
    explanation: {
      etymology:
        'make 源自古英語 macian，與德語 machen 同源，本義是「揉、捏」，把軟的材料捏成形，就像揉麵團、捏陶土。',
      contrast: {
        refWord: 'get',
        lead: 'get 是拿到一樣現成的，make 是自己造一樣新的。',
        body: 'make a cake 是蛋糕本來沒有；make money 是錢本來不在，掙出來了；make a decision 是決定本來沒有，拍板定出來了；make him laugh 是笑本來沒有，被你「造」出來了；make it 是「做成了」，事成了。',
      },
      reminder: {
        lead: '它和 do 的差別也在這裡：do 是上去處理現成的事，make 是讓一樣東西出現。',
        body: '先問後面這個詞是原來就有，還是做完才有，就知道該用哪一個。',
      },
    },
    clozeItems: [
      { scene: '早餐', before: 'I ', blank: 'make', after: ' coffee every morning.', translation: '我每天早上都沖咖啡。' },
      { scene: '搞笑', before: 'You ', blank: 'make', after: ' me laugh.', translation: '你總能把我逗笑。' },
      { scene: '決定', before: "Let's ", blank: 'make', after: ' a plan.', translation: '我們來擬個計畫吧。' },
    ],
    punchline: {
      target: "Make is bringing something into the world that wasn't there.",
      native: 'Make，是讓一樣原來沒有的東西，出現在世上。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:1',
    word: 'know',
    languageId: 'english',
    tagline: 'know = 已經裝在腦袋裡',
    diagram: { presetId: 'know', caption: 'think（還在轉）' },
    formula: { parts: ['東西', '已經穩穩裝進腦袋'], result: 'know' },
    primitiveScene:
      '一個人的腦袋裡，裝著一顆實心的紅點。那樣東西已經在裡面，不用再轉、不用再猜。已經裝進去、穩穩待在裡面，這就是 know。',
    explanation: {
      etymology:
        'know 源自古英語 cnāwan，與拉丁語 gnoscere（知道）同根，所以 notice、ignore（不去知道）、cognition 裡都有它。can 原本也是這一支：cunnan 的意思是「知道怎麼做」，會，就是知道。',
      contrast: {
        refWord: 'think',
        lead: 'think 是念頭還在腦袋裡轉，know 是轉完了、已經定好裝妥了。',
        body: 'I know him 是這個人我已經裝在腦袋裡；I know the answer 是答案就在裡面；I know how to swim 是方法已經內化；口頭禪 you know，意思是「你那邊也裝著這個共識吧」。',
      },
      reminder: {
        lead: '還在猜、還在推敲，那是 think；已經能直接拿出來用，才叫 know。',
      },
    },
    clozeItems: [
      { scene: '回答', before: "I don't ", blank: 'know', after: ' the answer.', translation: '我不知道答案。' },
      { scene: '認人', before: 'Do you ', blank: 'know', after: ' her?', translation: '你認識她嗎？' },
      { scene: '技能', before: 'I ', blank: 'know', after: ' how to cook.', translation: '我懂得怎麼下廚。' },
    ],
    punchline: {
      target: 'Know is the thing already settled in your head.',
      native: 'Know，是那樣東西已經穩穩裝在你腦袋裡。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:2',
    word: 'take',
    languageId: 'english',
    tagline: 'take = 伸手拿到自己這邊',
    diagram: { presetId: 'take', caption: 'give（遞出去）' },
    formula: { parts: ['別處的東西', '伸手拿到自己這邊'], result: 'take' },
    primitiveScene:
      '桌上放著一顆蘋果。一個人伸出手，蘋果被拿過來，到了他這一邊。東西從別處，移到了自己手裡。朝自己這邊拿，這就是 take。',
    explanation: {
      etymology: 'take 來自古北歐語 taka（抓住、拿取），後來取代了古英語原本的 niman（德語 nehmen 還留著那個詞）。',
      contrast: {
        refWord: 'give',
        lead: 'give 是從我這邊遞出去，take 是朝我這邊拿過來，一出、一進。',
        body: 'take a book 是書到手；take a bus 是把這班車「拿來」用、坐上它；take an hour 是一件事把你的一個小時「拿」走；take a photo 是把畫面收進鏡頭；take it easy 是把事情用輕鬆的方式接過來。',
      },
      reminder: {
        lead: '不管拿的是物品、交通工具、時間還是畫面，方向永遠不變：從那邊，到我這邊。',
      },
    },
    clozeItems: [
      { scene: '出門', before: "Don't forget to ", blank: 'take', after: ' your umbrella.', translation: '出門別忘了帶傘。' },
      { scene: '通勤', before: 'I ', blank: 'take', after: ' the subway to work.', translation: '我搭捷運去上班。' },
      { scene: '做事', before: 'It will ', blank: 'take', after: ' about ten minutes.', translation: '這大概會花十分鐘。' },
    ],
    punchline: {
      target: 'Take is pulling something from over there to over here.',
      native: 'Take，是把「那邊」的東西，拿到「這邊」來。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:3',
    word: 'get',
    languageId: 'english',
    tagline: 'get = 結果落到手上，變成那樣',
    diagram: { presetId: 'get', caption: 'make（從無到有造出來）' },
    formula: { parts: ['原本沒有到手', '最終取得或抵達'], result: 'get' },
    primitiveScene:
      '一份現成的東西原本在別處，一支箭把它直接送到你張開的手心裡。你不必親自從頭製造，重點是「最後到手了、抵達了那個狀態」，這就是 get。',
    explanation: {
      etymology: 'get 同樣來自古北歐語 geta（獲得、觸及），核心重點不是過程多費工，而是「取得結果」那一刻。',
      contrast: {
        refWord: 'make',
        lead: 'make 強調你親手造出新東西，get 強調你把現成的結果拿到手。',
        body: 'get a message 是訊息進來了；get home 是人「抵達」家這個狀態；get tired 是人進入了「累」的狀態；I get it 是意思落進你手裡了，懂了。',
      },
      reminder: {
        lead: '只要你想表達「從沒拿到 → 拿到」或「從狀態 A → 進入狀態 B」，get 幾乎都能接住。',
      },
    },
    clozeItems: [
      { scene: '訊息', before: 'Did you ', blank: 'get', after: ' my message?', translation: '你收到我的訊息了嗎？' },
      { scene: '理解', before: 'Now I ', blank: 'get', after: ' what you mean.', translation: '我現在懂你的意思了。' },
      { scene: '天氣', before: 'It starts to ', blank: 'get', after: ' dark at six.', translation: '六點天就開始變暗了。' },
    ],
    punchline: {
      target: 'Get is reaching the result and having it in your hand.',
      native: 'Get，是不管過程，東西或狀態最後落到了你身上。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:4',
    word: 'give',
    languageId: 'english',
    tagline: 'give = 從自己手裡往外遞出去',
    diagram: { presetId: 'give', caption: 'take（往自己這邊拿）' },
    formula: { parts: ['我這邊有的', '伸手遞給對方'], result: 'give' },
    primitiveScene:
      '一個人手裡拿著一顆紅點，沿著一道弧線往外遞到另一個人的手裡。起點永遠在自己身上，方向永遠朝外送出，這就是 give。',
    explanation: {
      etymology: 'give 源自古英語 giefan，與德語 geben 同源，和 gift（禮物）是親兄弟——禮物就是「遞出去的東西」。',
      contrast: {
        refWord: 'take',
        lead: 'take 是往內收進自己這邊，give 是往外送給別人。',
        body: 'give a hand 是把手伸出去幫一把；give a talk 是把一場演講交給聽眾；give up 是把手裡的執念往上鬆開、交出去（放棄）；give in 是防線向內退讓（屈服）。',
      },
      reminder: {
        lead: '抽象的時間、機會、建議、微笑，只要方向是「我 → 你」，一律用 give。',
      },
    },
    clozeItems: [
      { scene: '稍等', before: 'Please ', blank: 'give', after: ' me a minute.', translation: '請給我一分鐘。' },
      { scene: '堅持', before: 'Never ', blank: 'give', after: ' up too early.', translation: '千萬別太早放棄。' },
      { scene: '協助', before: 'Can you ', blank: 'give', after: ' me a hand?', translation: '可以幫我一把嗎？' },
    ],
    punchline: {
      target: 'Give is handing something outward from your side to another.',
      native: 'Give，是把自己手上的東西，往外遞給對方。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:5',
    word: 'do',
    languageId: 'english',
    tagline: 'do = 上去把現成的事辦完',
    diagram: { presetId: 'do', caption: 'make（生出原本沒有的新東西）' },
    formula: { parts: ['已經存在的任務', '動手去處理完'], result: 'do' },
    primitiveScene:
      '清單已經寫好擺在桌上，一個人走上前逐項打勾處理。沒有憑空變出新物品，而是把「該做的動作」確實執行完畢，這就是 do。',
    explanation: {
      etymology: 'do 來自古英語 dōn，原意是「放置、施行、付諸行動」，也是英文最萬用的動作代名詞。',
      contrast: {
        refWord: 'make',
        lead: 'make 產出新成品，do 消化既定流程與日常事務。',
        body: 'do the dishes 是碗本來就堆在那裡，你去洗完；do homework 是作業老師已經出好，你去完成；do exercise 是照流程活動身體；That will do 是「這樣就夠辦事了」。',
      },
      reminder: {
        lead: '家事、作業、工作、運動這類「本來就在待辦清單上」的事，優先用 do。',
      },
    },
    clozeItems: [
      { scene: '家事', before: 'I will ', blank: 'do', after: ' the dishes tonight.', translation: '今晚我來洗碗。' },
      { scene: '日常', before: 'What do you ', blank: 'do', after: ' on weekends?', translation: '你週末通常做些什麼？' },
      { scene: '盡力', before: 'Just ', blank: 'do', after: ' your best.', translation: '盡力而為就好。' },
    ],
    punchline: {
      target: 'Do is stepping in to carry out a task that is already there.',
      native: 'Do，是走上前，把本來就擺在那裡的事辦妥。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:6',
    word: 'put',
    languageId: 'english',
    tagline: 'put = 放到某個具體位置上',
    diagram: { presetId: 'put', caption: 'set（卡準定位、調妥）' },
    formula: { parts: ['物體', '移到指定落點'], result: 'put' },
    primitiveScene:
      '手裡拿著一個方塊，垂直往下輕輕落到桌面指定的那一點上。從「拿在半空」到「落到某個位置」，這就是 put。',
    explanation: {
      etymology: 'put 源自古英語 putian（推、放、置入），核心畫面永遠帶著「目標地點」——少了地點，句子就不完整。',
      contrast: {
        refWord: 'set',
        lead: 'put 只管把東西放上去，set 還多了「擺正、調妥、固定好」的講究。',
        body: 'put on a coat 是把外套放到身上（穿上）；put off a meeting 是把會議往後推到別的日子（延期）；put it simply 是把複雜想法「擺」在簡單的話裡（簡而言之）。',
      },
      reminder: {
        lead: '用 put 時腦中一定要接一個「放去哪裡」的介系詞或地點（on / in / off / down）。',
      },
    },
    clozeItems: [
      { scene: '收納', before: 'Please ', blank: 'put', after: ' the keys on the table.', translation: '請把鑰匙放在桌上。' },
      { scene: '穿衣', before: 'It is cold, ', blank: 'put', after: ' on your jacket.', translation: '天氣冷了，穿上外套吧。' },
      { scene: '延期', before: "Don't ", blank: 'put', after: ' it off until tomorrow.', translation: '別拖到明天才做。' },
    ],
    punchline: {
      target: 'Put is moving something onto a specific spot.',
      native: 'Put，是把一樣東西，安放到一個明確的位置上。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:7',
    word: 'set',
    languageId: 'english',
    tagline: 'set = 卡進刻度裡，調到定位',
    diagram: { presetId: 'set', caption: 'put（單純放上去）' },
    formula: { parts: ['放好位置', '固定就緒'], result: 'set' },
    primitiveScene:
      '一條標滿刻度的軌道上，一枚紅點精準卡進目標凹槽裡不再晃動。不只是隨手一放，而是「調好、定好、準備就緒」，這就是 set。',
    explanation: {
      etymology: 'set 源自古英語 settan，是 sit（坐）的使動形，本義就是「讓它穩穩坐定」。',
      contrast: {
        refWord: 'put',
        lead: 'put 是隨手放上去，set 是有目的、帶標準地固定就位。',
        body: 'set an alarm 是把鬧鐘刻度撥定；set the table 是把餐具按規矩擺妥；set a goal 是把目標釘在前面；All set! 是「全部各就各位、準備好了」。',
      },
      reminder: {
        lead: '連太陽下山（the sun sets）也是太陽「落定到地平線下」的同一個畫面。',
      },
    },
    clozeItems: [
      { scene: '鬧鐘', before: "Let's ", blank: 'set', after: ' an alarm for seven.', translation: '我們設個七點的鬧鐘。' },
      { scene: '目標', before: 'She likes to ', blank: 'set', after: ' clear goals.', translation: '她習慣訂立明確目標。' },
      { scene: '出發', before: 'We are all ', blank: 'set', after: ' to go.', translation: '我們全都準備就緒可以出發了。' },
    ],
    punchline: {
      target: 'Set is placing something firmly into its ready position.',
      native: 'Set，是把東西穩穩卡進定位，進入就緒狀態。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:8',
    word: 'keep',
    languageId: 'english',
    tagline: 'keep = 圍住守好，不讓它溜走',
    diagram: { presetId: 'keep', caption: 'hold（用手握住承重）' },
    formula: { parts: ['現有狀態或物品', '持續守住不放'], result: 'keep' },
    primitiveScene:
      '兩道括號從左右穩穩護住中間的紅點，不讓它滾走、也不讓它變質。把已經擁有的東西或狀態「一直留著」，這就是 keep。',
    explanation: {
      etymology: 'keep 源自古英語 cēpan（看守、留意、留住），本義就像牧人守著羊群不讓牠們跑散。',
      contrast: {
        refWord: 'hold',
        lead: 'hold 強調此刻用手握住承重，keep 強調跨時間地「持續保留與維持」。',
        body: 'keep a secret 是把秘密圈在心裡不漏出去；keep going 是讓前進這個狀態不斷線；keep warm 是守住溫度別散掉；keep the change 是零錢你留著不用找。',
      },
      reminder: {
        lead: '只要想說「一直保持某個樣子」或「別丟、留著」，立刻想到 keep。',
      },
    },
    clozeItems: [
      { scene: '隨手', before: 'Please ', blank: 'keep', after: ' the door closed.', translation: '請讓門保持關著。' },
      { scene: '鼓勵', before: 'You can ', blank: 'keep', after: ' going, almost there.', translation: '繼續往前走，就快到了。' },
      { scene: '承諾', before: 'Always ', blank: 'keep', after: ' your promise.', translation: '要始終信守承諾。' },
    ],
    punchline: {
      target: 'Keep is guarding a thing or state so it stays with you.',
      native: 'Keep，是把東西或狀態穩穩守住，不讓它散掉。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:9',
    word: 'hold',
    languageId: 'english',
    tagline: 'hold = 雙手托牢，承住重量',
    diagram: { presetId: 'hold', caption: 'keep（長期留存狀態）' },
    formula: { parts: ['有重量的東西', '穩穩抓握承載'], result: 'hold' },
    primitiveScene:
      '一隻張開的托掌從下方穩穩承住一顆圓球，向上的力量頂住它的重量，不讓它掉落、也不讓它失控。穩穩握住與承載，這就是 hold。',
    explanation: {
      etymology: 'hold 源自古英語 haldan（握住、支撐、容納），與德語 halten 同源，充滿「實體受力」的畫面感。',
      contrast: {
        refWord: 'keep',
        lead: 'keep 偏重長期持有，hold 偏重當下「握住、撐住、裝得下」。',
        body: 'hold my bag 是幫我提一下重量；This room can hold 50 people 是空間「承載得住」五十人；hold on 是抓緊別鬆手（請稍等）；hold a meeting 是把人聚在一起撐起一場會（舉行）。',
      },
      reminder: {
        lead: '遇到「抓緊、容納、暫停一下、舉辦活動」，背後全都是同一雙「托住」的手。',
      },
    },
    clozeItems: [
      { scene: '幫忙', before: 'Could you ', blank: 'hold', after: ' my bag for a second?', translation: '可以幫我拿一下包包嗎？' },
      { scene: '通話', before: 'Please ', blank: 'hold', after: ' on a moment.', translation: '請稍等一下別掛斷。' },
      { scene: '容量', before: 'This bottle can ', blank: 'hold', after: ' one liter.', translation: '這個瓶子裝得下一公升。' },
    ],
    punchline: {
      target: 'Hold is gripping firmly and carrying the weight.',
      native: 'Hold，是穩穩托住、握牢，承起那份重量。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:10',
    word: 'run',
    languageId: 'english',
    tagline: 'run = 沿著軌道順暢不停地跑',
    diagram: { presetId: 'run', caption: 'walk（一步步慢走）' },
    formula: { parts: ['持續動力', '沿軌道向前流動'], result: 'run' },
    primitiveScene:
      '一個人向前邁開步子奔跑，身後拉出筆直連續的紅線。不只是雙腳快跑，任何「沿著軌道持續順暢運轉、流動」的畫面，都是 run。',
    explanation: {
      etymology: 'run 源自古英語 rinnan（流動、奔流），早期甚至常拿來形容河水奔流，後來才延伸到機器、程式與經營。',
      contrast: {
        refWord: 'work',
        lead: 'work 是「能發揮作用」，run 是「正在持續運轉流動中」。',
        body: 'run a program 是讓程式跑起來；run a cafe 是讓一間咖啡館日常流程持續轉動（經營）；The tap is running 是水龍頭的水正流著；run out of time 是時間沿著軌道跑光了。',
      },
      reminder: {
        lead: '看到「程式執行、機器運轉、水流、經營店面」，全都是在跑同一條連續軌道。',
      },
    },
    clozeItems: [
      { scene: '系統', before: 'This server can ', blank: 'run', after: ' all night.', translation: '這台伺服器可以整晚穩定運轉。' },
      { scene: '創業', before: 'They ', blank: 'run', after: ' a small bakery nearby.', translation: '他們在附近經營一間小麵包店。' },
      { scene: '用盡', before: 'We are about to ', blank: 'run', after: ' out of coffee.', translation: '我們的咖啡快喝完了。' },
    ],
    punchline: {
      target: 'Run is moving continuously forward along a smooth track.',
      native: 'Run，是不中斷地沿著軌道順暢往前跑。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:11',
    word: 'turn',
    languageId: 'english',
    tagline: 'turn = 繞軸一轉，換了方向或面貌',
    diagram: { presetId: 'turn', caption: 'change（泛指改變）' },
    formula: { parts: ['原本直走的方向', '繞圓心轉向'], result: 'turn' },
    primitiveScene:
      '一條筆直往前的線，碰到軸心後沿著圓弧彎向全新的方向。只要有「旋轉軸」或「朝向翻轉」的感覺，就是 turn。',
    explanation: {
      etymology: 'turn 源自拉丁語 tornare（用車床車削旋轉），原本就是木匠旋轉車床的動作，天生帶著圓弧感。',
      contrast: {
        refWord: 'change',
        lead: 'change 是任何改變，turn 是「順勢一轉、翻到另一面」的漸變或轉折。',
        body: 'turn left 是車頭繞軸左轉；turn on the light 源自早期要「旋轉」的開關；turn red 是臉色或樹葉「轉」紅；It is your turn 是輪盤轉到你面前（輪到你了）。',
      },
      reminder: {
        lead: '轉彎、翻頁、開關旋鈕、顏色轉變、輪到某人，全部共享同一個「旋轉」意象。',
      },
    },
    clozeItems: [
      { scene: '指路', before: 'Please ', blank: 'turn', after: ' left at the corner.', translation: '請在轉角左轉。' },
      { scene: '開燈', before: 'Could you ', blank: 'turn', after: ' on the lamp?', translation: '可以幫我開一下檯燈嗎？' },
      { scene: '輪流', before: 'Now it is your ', blank: 'turn', after: ' to try.', translation: '現在輪到你試試看了。' },
    ],
    punchline: {
      target: 'Turn is pivoting around a center into a new direction or state.',
      native: 'Turn，是繞著中心軸一轉，換到另一個方向或面貌。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:12',
    word: 'break',
    languageId: 'english',
    tagline: 'break = 把連續的整體咔嚓斷開',
    diagram: { presetId: 'break', caption: 'stop（單純停下）' },
    formula: { parts: ['原本連貫完整', '從中間裂開中斷'], result: 'break' },
    primitiveScene:
      '一根完整的實心長條，從正中央咔嚓裂出一道紅色的鋸齒斷口，分成兩截。無論是玻璃、規則還是連續的工作時間，一旦從中切斷，就是 break。',
    explanation: {
      etymology: 'break 源自古英語 brecan，與德語 brechen 同源，擬聲般帶著乾脆折斷的脆響。',
      contrast: {
        refWord: 'stop',
        lead: 'stop 是平順停下來，break 是把原本連貫的結構或連續性「打斷」。',
        body: 'break a cup 是完整杯子裂開；break a rule 是打破原本連貫的規範；take a break 是在連續工作裡切出一段空檔（休息）；break the ice 是敲開沉默的冰層。',
      },
      reminder: {
        lead: '名詞「休息（a break）」和動詞「打破」其實是一件事：把連續忙碌切開一個口子。',
      },
    },
    clozeItems: [
      { scene: '休息', before: "Let's take a short ", blank: 'break', after: '.', translation: '我們稍微休息一下吧。' },
      { scene: '規則', before: 'We should not ', blank: 'break', after: ' the rule.', translation: '我們不該違反規定。' },
      { scene: '故障', before: 'My old watch might ', blank: 'break', after: ' soon.', translation: '我的舊手錶可能快壞了。' },
    ],
    punchline: {
      target: 'Break is snapping a continuous whole apart.',
      native: 'Break，是把原本連續完整的一體，咔嚓斷開。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:13',
    word: 'bring',
    languageId: 'english',
    tagline: 'bring = 帶著東西朝「這裡」走來',
    diagram: { presetId: 'bring', caption: 'take（從這裡帶走去別處）' },
    formula: { parts: ['拎著東西', '朝話者所在走近'], result: 'bring' },
    primitiveScene:
      '一個人提著包裹，沿著紅箭頭朝右側那顆寫著「這裡」的紅點走來。只要終點是「我／你現在所站的位置」，就是 bring。',
    explanation: {
      etymology: 'bring 源自古英語 bringan，與德語 bringen 同源，重點永遠綁在「朝向參照點靠近」的方向感。',
      contrast: {
        refWord: 'take',
        lead: 'bring 是「帶過來（向這裡）」，take 是「帶過去（往那邊）」。',
        body: 'Bring your umbrella when you come 是你來我這裡時把傘帶著；bring back memories 是把過去的記憶帶回眼前；bring up a topic 是把話題從底下端上檯面。',
      },
      reminder: {
        lead: '記住一個座標判斷：方向朝向說話人或聽話人所在的地方，就用 bring。',
      },
    },
    clozeItems: [
      { scene: '邀約', before: 'Feel free to ', blank: 'bring', after: ' a friend.', translation: '歡迎帶個朋友一起來。' },
      { scene: '雨天', before: 'Please ', blank: 'bring', after: ' your umbrella with you.', translation: '過來時別忘了帶傘。' },
      { scene: '回憶', before: 'This song can ', blank: 'bring', after: ' back old memories.', translation: '這首歌會喚起舊日回憶。' },
    ],
    punchline: {
      target: 'Bring is carrying something along toward where we are.',
      native: 'Bring，是把一樣東西，一路帶到「這裡」來。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:14',
    word: 'come',
    languageId: 'english',
    tagline: 'come = 朝著這個原點靠近',
    diagram: { presetId: 'come', caption: 'go（背離此處遠去）' },
    formula: { parts: ['在遠處', '走向話者焦點'], result: 'come' },
    primitiveScene:
      '遠方的小人順著紅箭頭，一步步走向右側那顆亮著紅點的圓心。終點永遠是「話者心裡認定的『這邊』」，這就是 come。',
    explanation: {
      etymology: 'come 源自古英語 cuman，與德語 kommen 同源，是空間移動裡「向心」的基礎方向詞。',
      contrast: {
        refWord: 'go',
        lead: 'go 是離開原點往外走，come 是從外圍朝原點靠攏。',
        body: 'Come over 是過來我這兒；Spring is coming 是春天朝我們走近；come true 是原本遙遠的夢走進現實；come up with an idea 是點子浮上來走到你面前。',
      },
      reminder: {
        lead: '英文說「我這就過去找你」常說 I am coming——因為聽話人站的地方就是焦點。',
      },
    },
    clozeItems: [
      { scene: '拜訪', before: 'You can ', blank: 'come', after: ' over anytime.', translation: '你隨時都可以過來。' },
      { scene: '成真', before: 'I hope your wish will ', blank: 'come', after: ' true.', translation: '希望你的願望能成真。' },
      { scene: '來源', before: 'Where do you ', blank: 'come', after: ' from?', translation: '你來自哪裡？' },
    ],
    punchline: {
      target: 'Come is moving closer toward the anchor point.',
      native: 'Come，是從遠處朝著焦點原點一步步靠近。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:15',
    word: 'go',
    languageId: 'english',
    tagline: 'go = 離開此處，往外前行',
    diagram: { presetId: 'go', caption: 'come（朝此處靠近）' },
    formula: { parts: ['離開出發點', '朝外部目標延伸'], result: 'go' },
    primitiveScene:
      '從左側的出發圓點起跑，一支筆直的紅箭頭往右離開，朝遠方的虛線目標前進。只要是「離心、出發、往下推進」，都是 go。',
    explanation: {
      etymology: 'go 源自古英語 gān，與德語 gehen 同源，是最純粹的「離開原位往前移動」。',
      contrast: {
        refWord: 'come',
        lead: 'come 是收進來、走進視線，go 是走出去、離開原狀。',
        body: 'go smoothly 是事情順著往前推進；go bad 是食物離開新鮮狀態、變質了；go through 是整段路從頭走到尾（經歷／檢視）；Let it go 是放手讓它離去。',
      },
      reminder: {
        lead: '表達「進展如何（How did it go?）」或「變糟（go wrong）」，全都是「往外走了多遠」。',
      },
    },
    clozeItems: [
      { scene: '順利', before: 'Everything will ', blank: 'go', after: ' smoothly.', translation: '一切都會順利進行。' },
      { scene: '散步', before: "Let's ", blank: 'go', after: ' for a walk after dinner.', translation: '晚飯後我們去散步吧。' },
      { scene: '釋懷', before: 'Sometimes you just have to let it ', blank: 'go', after: '.', translation: '有時候只能學會放手。' },
    ],
    punchline: {
      target: 'Go is moving away from here and progressing onward.',
      native: 'Go，是離開出發點，往外頭一直推進下去。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:16',
    word: 'see',
    languageId: 'english',
    tagline: 'see = 畫面進到眼裡，看明白了',
    diagram: { presetId: 'see', caption: 'look（主動把視線瞄過去）' },
    formula: { parts: ['外頭的畫面', '自然映入眼底'], result: 'see' },
    primitiveScene:
      '右側的太陽發出光線，沿著紅箭頭直接流進左側的眼睛裡。你不用刻意張望，影像就已經「進來了、接收到了」，這就是 see。',
    explanation: {
      etymology: 'see 源自古英語 sēon，與德語 sehen 同源，從視覺「接收到影像」自然延伸成心智的「明白」。',
      contrast: {
        refWord: 'look',
        lead: 'look 是你主動轉頭瞄向目標（動作），see 是畫面真的映進眼底（結果）。',
        body: 'I see 是「畫面進來了，我明白了」；See you tomorrow 是明天再度進入彼此視線；see a doctor 是去「見」醫生；see through 是一眼看穿表象。',
      },
      reminder: {
        lead: 'look 可以「看了卻沒看見」（looked but did not see），因為 see 才是真正的成像結果。',
      },
    },
    clozeItems: [
      { scene: '理解', before: 'Oh, now I ', blank: 'see', after: ' what you mean.', translation: '喔，我現在明白你的意思了。' },
      { scene: '道別', before: 'I will ', blank: 'see', after: ' you tomorrow morning.', translation: '明天早上見。' },
      { scene: '遠景', before: 'We can ', blank: 'see', after: ' the mountains from here.', translation: '從這裡看得到群山。' },
    ],
    punchline: {
      target: 'See is an image entering your eyes and clicking in your mind.',
      native: 'See，是畫面進了眼裡，也在心裡亮了起來。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:17',
    word: 'look',
    languageId: 'english',
    tagline: 'look = 主動把視線射向目標',
    diagram: { presetId: 'look', caption: 'see（畫面自然映入眼底）' },
    formula: { parts: ['雙眼轉向', '有意識瞄準靶心'], result: 'look' },
    primitiveScene:
      '左邊的眼睛轉動瞳孔，射出一道筆直的紅箭頭，牢牢鎖定右邊靶心的紅點。重點是「主動把注意力投過去」，這就是 look。',
    explanation: {
      etymology: 'look 源自古英語 lōcian（凝視、觀察），天生帶著意志與方向感，所以後面常緊跟著介系詞 at / for / after。',
      contrast: {
        refWord: 'see',
        lead: 'see 是被動成像的結果，look 是主動把鏡頭對準的動作。',
        body: 'look at 是把視線停在某一點；look for 是四處掃描視線去「找」；look after 是眼睛始終跟著照看（照顧）；You look great 是「在別人眼中看起來」很棒。',
      },
      reminder: {
        lead: '要叫別人「看那個！」，永遠說 Look at that!，而不是 See that!。',
      },
    },
    clozeItems: [
      { scene: '風景', before: 'Just ', blank: 'look', after: ' at that sunset.', translation: '快看那道夕陽。' },
      { scene: '尋找', before: 'Help me ', blank: 'look', after: ' for my glasses.', translation: '幫我找一下眼鏡。' },
      { scene: '稱讚', before: 'You ', blank: 'look', after: ' really refreshed today.', translation: '你今天看起來精神很好。' },
    ],
    punchline: {
      target: 'Look is aiming your gaze intentionally at a target.',
      native: 'Look，是主動把視線鏡頭對準那個目標。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:18',
    word: 'feel',
    languageId: 'english',
    tagline: 'feel = 指尖一碰，感官傳回波紋',
    diagram: { presetId: 'feel', caption: 'think（用大腦理性推論）' },
    formula: { parts: ['肌膚或心靈接觸', '傳回直覺感受'], result: 'feel' },
    primitiveScene:
      '一根指尖輕輕點上桌面，接觸點立刻泛起兩道向內回傳的紅色波紋。無論是布料軟硬、身體冷暖或心裡情緒，那股直接觸感就是 feel。',
    explanation: {
      etymology: 'feel 源自古英語 fēlan（以手觸摸、感知），最初就是「用手去摸摸看」，後來延伸到所有身心感受。',
      contrast: {
        refWord: 'think',
        lead: 'think 是用大腦分析判斷，feel 是用身體與直覺「觸碰到」的體感。',
        body: 'feel soft 是摸起來柔軟；feel better 是身體或心情的體感好轉；feel like coffee 是心裡泛起「想來杯咖啡」的感覺；feel at home 是自在得像在自己家。',
      },
      reminder: {
        lead: '當你想柔和表達觀點而非斬釘截鐵下結論時，I feel... 比 I think... 更帶溫度。',
      },
    },
    clozeItems: [
      { scene: '恢復', before: 'I ', blank: 'feel', after: ' much better today.', translation: '我今天感覺好多了。' },
      { scene: '念頭', before: 'I ', blank: 'feel', after: ' like drinking iced tea.', translation: '我好想喝杯冰茶。' },
      { scene: '自在', before: 'Make yourself ', blank: 'feel', after: ' at home.', translation: '別拘束，就像在自己家一樣。' },
    ],
    punchline: {
      target: 'Feel is touching with your senses and receiving the ripple back.',
      native: 'Feel，是輕輕一碰，從身體或心裡收到的真實波紋。',
    },
    source: 'builtin',
  },
  {
    wordId: 'english:19',
    word: 'let',
    languageId: 'english',
    tagline: 'let = 抬起柵欄，放行讓它過去',
    diagram: { presetId: 'let', caption: 'make（主動推力迫使發生）' },
    formula: { parts: ['不阻擋', '把柵欄抬起來'], result: 'let' },
    primitiveScene:
      '原本橫在路中央的柵欄向上抬起，底下的紅箭頭暢通無阻地穿過。你不去強推，只是「撤開阻礙、允許它自然發生」，這就是 let。',
    explanation: {
      etymology: 'let 源自古英語 lǣtan（放開、允許、留置），與德語 lassen 同源，核心是「鬆手不攔」。',
      contrast: {
        refWord: 'make',
        lead: 'make 是你施加力量讓它發生，let 是你撤除阻礙、順勢放行。',
        body: 'Let me think 是給我空間讓我想想；let go 是鬆開抓住的手；let someone in 是開門放行進來；Let us (Let’s) go 是一起放開腳步出發。',
      },
      reminder: {
        lead: '跟 make 一樣，let 後面直接接原形動詞（不加 to），因為放行動作乾淨俐落。',
      },
    },
    clozeItems: [
      { scene: '思考', before: 'Please ', blank: 'let', after: ' me think about it.', translation: '請讓我想一下。' },
      { scene: '告知', before: 'Just ', blank: 'let', after: ' me know when you arrive.', translation: '到了就跟我說一聲。' },
      { scene: '放手', before: 'It is time to ', blank: 'let', after: ' the past go.', translation: '該放下過去了。' },
    ],
    punchline: {
      target: 'Let is lifting the gate so something can pass through freely.',
      native: 'Let，是把柵欄抬起來，不阻擋地讓它發生。',
    },
    source: 'builtin',
  },
]
