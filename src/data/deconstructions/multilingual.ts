/**
 * Curated cross-language sample deconstruction cards across the six existing
 * Lexicon Press languages (Cantonese, Korean, Spanish, Japanese Vocab,
 * Japanese Grammar, and Mandarin Chinese), bound to exact real Lexeme IDs.
 */
import type { LanguageId, WordDeconstruction } from '../../core/types'

export const MULTILINGUAL_DECONSTRUCTIONS: Partial<Record<LanguageId, WordDeconstruction[]>> = {
  cantonese: [
    {
      wordId: 'cantonese:44',
      word: '做',
      languageId: 'cantonese',
      tagline: '做（zou6）= 捲起袖子動手幹',
      diagram: { presetId: 'make', caption: '搞（著重處理／弄妥）' },
      formula: { parts: ['行動目標', '實際落手去做'], result: '做（zou6）' },
      primitiveScene:
        '從空手到捲起袖子真正動手，不論是煮菜、工作還是扮演角色，把事情具體做出來，在粵語日常裡最常落到「做」字上。',
      explanation: {
        etymology: '粵語讀陽去聲 zou6（LichenIME 粵雙 Z+B · SGPB Z+U），同時承接英文 make 與 do 的廣義行動核心。',
        contrast: {
          refWord: '搞',
          lead: '「做」著重親手執行與產出，「搞」偏向張羅、處理或把麻煩擺平。',
          body: '做嘢（工作／做事）、做飯（煮飯）、做乜（幹嘛／做什麼）、做戲（演戲）都緊扣「動手演出或完成」。',
        },
        reminder: {
          lead: '粵語口語「做乜」就是「做什麼」，帶點反問或好奇語氣。',
        },
      },
      clozeItems: [
        { scene: '好奇', before: '', blank: '做', after: '乜咁開心呀？', reading: 'zou6', translation: '幹嘛這麼開心啊？' },
        { scene: '上班', before: '我返工好忙，好多嘢要', blank: '做', after: '。', reading: 'zou6', translation: '我上班很忙，很多事要做。' },
        { scene: '行動', before: '講完就要落手去', blank: '做', after: '。', reading: 'zou6', translation: '說完就要動手去做。' },
      ],
      punchline: {
        target: '做（zou6）係真正落手落腳整出嚟、辦妥佢。',
        native: '做，就是真正捲起袖子動手完成。',
      },
      source: 'builtin',
    },
    {
      wordId: 'cantonese:54',
      word: '知',
      languageId: 'cantonese',
      tagline: '知（zi1）= 心裡有數，已經裝進腦海',
      diagram: { presetId: 'know', caption: '估（還在猜測）' },
      formula: { parts: ['訊息事實', '穩穩存進心裡'], result: '知（zi1）' },
      primitiveScene:
        '別人還沒說出口，你腦袋裡已經亮著那顆紅點——這件事早就裝在裡面、心裡有底，這就是粵語裡俐落的一聲「知」。',
      explanation: {
        etymology: '粵語讀陰平聲 zi1（LichenIME 粵雙 Z+I · SGPB Z+I），口語單用「知」比書面「知道」更自然道地。',
        contrast: {
          refWord: '估',
          lead: '「估」是還在猜想推敲，「知」是已經確認裝進腦袋裡。',
          body: '唔知（不知道）、知唔知（知不知道）、點知（誰知道／怎料）、知己（彼此裝在心裡的人）。',
        },
        reminder: {
          lead: '口語常說「我知啦」（我知道了），短促有節奏，不需要每次都說「我知道」。',
        },
      },
      clozeItems: [
        { scene: '反問', before: '你估我唔', blank: '知', after: '呀？', reading: 'zi1', translation: '你以為我不知道嗎？' },
        { scene: '確認', before: '好啦，我', blank: '知', after: '點做喇。', reading: 'zi1', translation: '好啦，我知道怎麼做了。' },
        { scene: '提問', before: '你', blank: '知', after: '唔知佢去咗邊？', reading: 'zi1', translation: '你知道他去哪裡了嗎？' },
      ],
      punchline: {
        target: '知（zi1），係件事已經穩穩裝喺個腦度。',
        native: '知，就是那件事已經穩穩裝在腦子裡、心裡有數。',
      },
      source: 'builtin',
    },
    {
      wordId: 'cantonese:134',
      word: '拎',
      languageId: 'cantonese',
      tagline: '拎（ling1）= 伸手提起來拿到這邊',
      diagram: { presetId: 'take', caption: '放（擺回去）' },
      formula: { parts: ['手裡提握', '從別處拿過來'], result: '拎（ling1）' },
      primitiveScene:
        '伸手抓住袋子或物件的提把，向上一提拿到自己身邊。比普通「拿」多了一份「提在手上帶走」的真實手感，這就是粵語高頻詞「拎」。',
      explanation: {
        etymology: '粵語讀陰平 ling1（LichenIME 粵雙 L+Y · SGPB L+B），日常幾乎完全取代書面的「提」與「拿取」。',
        contrast: {
          refWord: '俾',
          lead: '「拎」是朝自己提過來，「俾」是往外遞給別人。',
          body: '拎包（提包包）、拎外賣（拿外帶）、拎起（提起來）、拎走（帶走）。',
        },
        reminder: {
          lead: '在餐廳說「唔該拎走」就是「麻煩外帶」。',
        },
      },
      clozeItems: [
        { scene: '外帶', before: '呢杯咖啡我想', blank: '拎', after: '走。', reading: 'ling1', translation: '這杯咖啡我想外帶。' },
        { scene: '幫忙', before: '幫我', blank: '拎', after: '住個袋得唔得？', reading: 'ling1', translation: '可以幫我提一下袋子嗎？' },
        { scene: '出門', before: '落雨喇，記得', blank: '拎', after: '遮。', reading: 'ling1', translation: '下雨了，記得帶傘。' },
      ],
      punchline: {
        target: '拎（ling1），係伸手一提，帶過嚟自己呢邊。',
        native: '拎，就是伸手一提，把東西帶到自己這邊來。',
      },
      source: 'builtin',
    },
    {
      wordId: 'cantonese:25',
      word: '睇',
      languageId: 'cantonese',
      tagline: '睇（tai2）= 把目光落過去細看',
      diagram: { presetId: 'look', caption: '見（自然映入眼簾）' },
      formula: { parts: ['目光投射', '對準對象觀察'], result: '睇（tai2）' },
      primitiveScene:
        '轉過頭把視線投向螢幕、書頁或遠處風景，粵語不用「看」，而是用極富畫面感的「睇」字囊括所有「注視、閱讀與看法」。',
      explanation: {
        etymology: '《說文》本有「睇」字（小視、斜視），粵語保留古音讀陰上 tai2（LichenIME 粵雙 T+W · SGPB T+F），成為日常最核心的視覺動詞。',
        contrast: {
          refWord: '見到',
          lead: '「睇」是主動把視線放過去，「見到」是畫面真正進了眼睛。',
          body: '睇戲（看電影）、睇書（讀書）、睇醫生（看診）、睇下（看看／視情況）。',
        },
        reminder: {
          lead: '「睇化」意思是看開、看淡了；「睇唔起」就是看不起。',
        },
      },
      clozeItems: [
        { scene: '休閒', before: '今晚不如一齊去', blank: '睇', after: '戲？', reading: 'tai2', translation: '今晚不如一起去看電影？' },
        { scene: '閱讀', before: '佢最鍾意喺咖啡室', blank: '睇', after: '書。', reading: 'tai2', translation: '他最喜歡在咖啡廳看書。' },
        { scene: '觀察', before: '過嚟', blank: '睇', after: '下呢幅畫。', reading: 'tai2', translation: '過來看看這幅畫。' },
      ],
      punchline: {
        target: '睇（tai2），係將目光對準前面，仔細望過去。',
        native: '睇，就是把目光對準前方，主動望過去。',
      },
      source: 'builtin',
    },
  ],

  korean: [
    {
      wordId: 'korean:54',
      word: '만들다',
      languageId: 'korean',
      tagline: '만들다 = 親手捏出原本沒有的東西',
      diagram: { presetId: 'make', caption: '하다（處理現成的動作）' },
      formula: { parts: ['原本沒有', '動手成形'], result: '만들다' },
      primitiveScene:
        '桌上原本空無一物，雙手揉製、組合之後，一個蛋糕、一個機會或一段回憶成形出現了——從無到有，正是韓語的 만들다。',
      explanation: {
        etymology: '純韓語固有詞（ㄹ 不規則動詞），和英文 make 的底層意象幾乎完全重合。',
        contrast: {
          refWord: '하다',
          lead: '하다 是執行既定動作，만들다 是把原本沒有的新事物做出來。',
          body: '케이크를 만들다（做蛋糕）、친구를 만들다（交新朋友）、시간을 만들다（擠出原本沒有的時間）、기회를 만들다（創造機會）。',
        },
        reminder: {
          lead: '注意 ㄹ 脫落：遇 ㄴ / ㅂ / ㅅ 時 ㄹ 會脫落（만들다 → 만듭니다 / 만드는）。',
        },
      },
      clozeItems: [
        { scene: '烘焙', before: '집에서 빵을 ', blank: '만들다', after: '.', reading: 'mandeulda', translation: '在家自己做麵包。' },
        { scene: '交友', before: '새로운 친구를 ', blank: '만들다', after: '.', reading: 'mandeulda', translation: '結交新朋友。' },
        { scene: '擠時間', before: '바빠도 시간을 ', blank: '만들다', after: '.', reading: 'mandeulda', translation: '再忙也要擠出時間。' },
      ],
      punchline: {
        target: '없던 것을 손으로 새로 생겨나게 하는 것이 만들다.',
        native: '만들다，是把本來沒有的東西，親手讓它成形出現。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean:30',
      word: '알다',
      languageId: 'korean',
      tagline: '알다 = 已經裝進腦海、心領神會',
      diagram: { presetId: 'know', caption: '모르다（裡面還是空的／不知道）' },
      formula: { parts: ['資訊與人', '已經在心裡定妥'], result: '알다' },
      primitiveScene:
        '腦袋裡那顆實心紅點已經亮起，不用再猜、不用再找。認識一個人、懂得一道題、聽懂對方心意，全部收束在 알다。',
      explanation: {
        etymology: '純韓語固有核心動詞（ㄹ 不規則），與反義詞 모르다（不知道）構成韓語最高頻的認知對偶。',
        contrast: {
          refWord: '생각하다',
          lead: '생각하다 是念頭還在腦中運轉，알다 是已經裝妥、心裡有底。',
          body: '알겠어요（明白了）、잘 알다（非常熟悉）、알아보다（打聽查明）、알려주다（把知道的傳給別人＝告訴）。',
        },
        reminder: {
          lead: '「不知道」通常不說 안 알다，而是直接用專屬反義詞 모르다。',
        },
      },
      clozeItems: [
        { scene: '認識', before: '그 사람을 잘 ', blank: '알다', after: '.', reading: 'alda', translation: '很認識那個人。' },
        { scene: '答案', before: '정답을 이미 ', blank: '알다', after: '.', reading: 'alda', translation: '早就知道正確答案。' },
        { scene: '方法', before: '가는 길을 ', blank: '알다', after: '.', reading: 'alda', translation: '知道怎麼走。' },
      ],
      punchline: {
        target: '머릿속에 이미 또렷이 들어와 있는 상태가 알다.',
        native: '알다，是那件事已經清清楚楚裝在腦袋裡。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean:86',
      word: '가지다',
      languageId: 'korean',
      tagline: '가지다 = 伸手拿到手上並握著擁有',
      diagram: { presetId: 'take', caption: '주다（遞給別人）' },
      formula: { parts: ['拿過來', '握在自己手上'], result: '가지다' },
      primitiveScene:
        '把外頭的東西收到自己手裡並留著擁有——無論是帶在身上的物品，還是懷抱在心裡的夢想與想法，都是 가지다。',
      explanation: {
        etymology: '純韓語動詞，常縮寫為 갖다，也是複合動詞 가져가다（帶走）、가져오다（帶來）的起點。',
        contrast: {
          refWord: '있다',
          lead: '있다 只平淡描述「存在／有」，가지다 強調「主動拿在手裡擁有」。',
          body: '꿈을 가지다（懷抱夢想）、시간을 가지다（騰出一段屬於自己的時間）、관심을 가지다（產生興趣）、가지고 오다（拿過來）。',
        },
        reminder: {
          lead: '加方向動詞超直覺：가져오다（拿來）對標 bring，가져가다（拿走）對標 take。',
        },
      },
      clozeItems: [
        { scene: '夢想', before: '큰 꿈을 ', blank: '가지다', after: '.', reading: 'gajida', translation: '懷抱遠大夢想。' },
        { scene: '興趣', before: '언어에 관심을 ', blank: '가지다', after: '.', reading: 'gajida', translation: '對語言產生興趣。' },
        { scene: '擁有', before: '좋은 습관을 ', blank: '가지다', after: '.', reading: 'gajida', translation: '養成好習慣。' },
      ],
      punchline: {
        target: '손에 쥐고 내 쪽으로 품는 것이 가지다.',
        native: '가지다，是拿到手裡、收歸自己擁有的那份掌握感。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean:18',
      word: '주다',
      languageId: 'korean',
      tagline: '주다 = 往外遞出去，也用來「替別人做」',
      diagram: { presetId: 'give', caption: '받다（伸手接收）' },
      formula: { parts: ['我這邊的資源或善意', '遞向對方'], result: '주다' },
      primitiveScene:
        '雙手把東西順著弧線遞給對方。韓語更把這份「遞出善意」延伸成補助動詞「-아/어 주다」，意思是把整個動作當成禮物送給對方。',
      explanation: {
        etymology: '純韓語核心動詞，和日語 あげる／くれる 一樣具備強大的「授受補助」功能。',
        contrast: {
          refWord: '받다',
          lead: '주다 是從自己往外遞出去，받다 是從別人那裡收進來。',
          body: '선물을 주다（送禮物）、도와주다（幫忙＝把幫助遞給對方）、알려주다（告訴）、기다려 주다（替人等待）。',
        },
        reminder: {
          lead: '對長輩遞東西或請求長輩幫忙時，敬語換成 드리다／주시다。',
        },
      },
      clozeItems: [
        { scene: '贈禮', before: '친구에게 선물을 ', blank: '주다', after: '.', reading: 'juda', translation: '送禮物給朋友。' },
        { scene: '遞物', before: '물을 한 잔 ', blank: '주다', after: '.', reading: 'juda', translation: '遞給對方一杯水。' },
        { scene: '機會', before: '한 번 더 기회를 ', blank: '주다', after: '.', reading: 'juda', translation: '再給一次機會。' },
      ],
      punchline: {
        target: '내 손에서 상대방 쪽으로 건네는 마음이 주다.',
        native: '주다，是從自己手裡，把物品或善意往外遞出去。',
      },
      source: 'builtin',
    },
  ],

  'korean-grammar': [
    {
      wordId: 'korean-grammar:36',
      word: '－아/어서',
      languageId: 'korean-grammar',
      tagline: '－아/어서 = 順著這件事往下推，自然連到下一格',
      diagram: { presetId: 'grammar-origin', caption: '－(으)니까（帶主觀理由，可接命令句）' },
      formula: { parts: ['前一動作／原因', '自然銜接下一個結果'], result: '－아/어서' },
      primitiveScene:
        '把前因或前動作釘成一顆起點紅點，紅箭頭毫不費力地滑向下一個結果。不管是「因為遲到了所以抱歉」，還是「見了面之後一起吃飯」，全都在同一條自然因果線上。',
      explanation: {
        etymology: '韓語最高頻連結語尾（TOPIK 1·2），對應日語「～て／～ので」，依前面語幹母音陰陽交替為 아서 / 어서。',
        contrast: {
          refWord: '－(으)니까',
          lead: '－아/어서 是客觀自然的因果（後句禁命令／共動），－(으)니까 強調說話人主觀理由（可接「做吧／走吧」）。',
          body: '늦어서 미안해요（因為遲到很抱歉）、만나서 반가워요（見到你很開心）、카페에 가서 커피를 마셨어요（去咖啡廳喝了咖啡）。',
        },
        reminder: {
          lead: '兩大鐵律：前面不可加過去式 았/었；後面不可接命令句（-(으)세요）或共動句（-자）。',
        },
      },
      clozeItems: [
        { scene: '致歉', before: '늦', blank: '어서', after: ' 미안해요.', reading: 'eoseo', translation: '不好意思我遲到了。' },
        { scene: '寒暄', before: '만나', blank: '서', after: ' 반가워요.', reading: 'seo', translation: '很高興見到你。' },
        { scene: '行程', before: '집에 가', blank: '서', after: ' 푹 쉬었어요.', reading: 'seo', translation: '回到家後好好休息了。' },
      ],
      punchline: {
        target: '앞의 이유나 동작이 자연스럽게 다음으로 이어지는 연결고리가 －아/어서.',
        native: '－아/어서，是把前因或前動作，順勢滑向下一格的自然連線。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean-grammar:91',
      word: '－(ㄴ/는) 김에',
      languageId: 'korean-grammar',
      tagline: '－(ㄴ/는) 김에 = 趁著這股勢頭，順便辦了另一件事',
      diagram: { presetId: 'turn', caption: '－(ㄹ/을) 겸（兩個目的並重）' },
      formula: { parts: ['已經出門或正在做的事', '順勢拐個彎多辦一件'], result: '－(ㄴ/는) 김에' },
      primitiveScene:
        '原本只是為了逛街出門，腳步已經走到外面了，順著這股勢頭拐個彎順手把銀行也辦了。不費額外起跑成本的「順便趁機」，就是 김에（實讀 기메）。',
      explanation: {
        etymology: '김 本義是「蒸氣、勢頭、氣勢」——趁著熱氣和勢頭還沒散（김에）順手把另一件事一起解決，對應日語「～するついでに」。',
        contrast: {
          refWord: '－(ㄹ/을) 겸',
          lead: '－(ㄹ/을) 겸 是出發前就計畫好「一舉兩得」，－(ㄴ/는) 김에 是「既然都做了 A，就順便 B」。',
          body: '나온 김에 은행에 들렀어요（都出來了順便去趟銀行）、간 김에 사 왔어요（去了就順便買回來）、아픈 김에 푹 쉬기로 했어요（乾脆趁生病好好休養）。',
        },
        reminder: {
          lead: '只接動詞，不接形容詞；語幹有 ㄹ 收音時 ㄹ 脫落（만들다 → 만든 김에）。',
        },
      },
      clozeItems: [
        { scene: '順路', before: '쇼핑하러 나온 ', blank: '김에', after: ' 은행도 들렀어요.', reading: 'gime', translation: '出來逛街順便也去了銀行。' },
        { scene: '採買', before: '마트에 간 ', blank: '김에', after: ' 과일도 사 왔어요.', reading: 'gime', translation: '去超市順便也買了水果回來。' },
        { scene: '休養', before: '아픈 ', blank: '김에', after: ' 며칠 푹 쉬었어요.', reading: 'gime', translation: '趁生病乾脆好好休息幾天。' },
      ],
      punchline: {
        target: '이미 시작한 기세를 타서 다른 일까지 곁들이는 것이 －(ㄴ/는) 김에.',
        native: '－(ㄴ/는) 김에，是趁著已經起跑的勢頭，順便多完成一件事。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean-grammar:92',
      word: '－(ㄴ/는) 대로',
      languageId: 'korean-grammar',
      tagline: '－(ㄴ/는) 대로 = 緊貼原本軌跡，照著樣子走',
      diagram: { presetId: 'run', caption: '같이（單純像……一樣）' },
      formula: { parts: ['前面給定的範本或節奏', '原封不動緊跟著走'], result: '－(ㄴ/는) 대로' },
      primitiveScene:
        '前面畫好一條清晰的軌道，後面分毫不差地沿著同一條軌道前進。套在行為上是「照說的做」，套在時間上是「一結束就立刻接著做」，這就是 대로。',
      explanation: {
        etymology: '依存名詞 대로（按照、照樣），對應日語「～とおり／～次第に」，在 TOPIK 3·4 中同時以「照樣」與「一……就……」兩大高頻面貌登場。',
        contrast: {
          refWord: '－자마자',
          lead: '表示「一……就……」時，－자마자 適合過去或各種時態，－(ㄴ/는) 대로 後句多表未來打算或請求。',
          body: '시키는 대로 하세요（照我說的做）、생각한 대로（如預想般）、끝나는 대로 갈게（一結束我馬上過去）、메일을 확인하는 대로（一確認信件就……）。',
        },
        reminder: {
          lead: '動詞現在接 －는 대로、過去接 －(으)ㄴ 대로；名詞直接貼上 대로（마음대로 隨心所欲）。',
        },
      },
      clozeItems: [
        { scene: '照辦', before: '내가 시키는 ', blank: '대로', after: ' 하세요.', reading: 'daero', translation: '請照我說的去做。' },
        { scene: '即時', before: '일 끝나는 ', blank: '대로', after: ' 바로 갈게.', reading: 'daero', translation: '工作一結束我就馬上過去。' },
        { scene: '預想', before: '생각한 ', blank: '대로', after: ' 잘 진행됐어요.', reading: 'daero', translation: '如同預想般順利進行了。' },
      ],
      punchline: {
        target: '앞선 기준이나 흐름에서 벗어나지 않고 그대로 따르는 것이 －(ㄴ/는) 대로.',
        native: '－(ㄴ/는) 대로，是不偏離既有軌道，照原樣緊跟著走。',
      },
      source: 'builtin',
    },
    {
      wordId: 'korean-grammar:194',
      word: '－ㄹ/을 수 있다 [없다]',
      languageId: 'korean-grammar',
      tagline: '－ㄹ/을 수 있다 = 手裡握有「辦法」，所以做得到',
      diagram: { presetId: 'hold', caption: '－(으)ㄹ 줄 알다（懂得操作技能）' },
      formula: { parts: ['未來的動作（ㄹ/을）', '有辦法（수 있다）'], result: '－ㄹ/을 수 있다' },
      primitiveScene:
        '수 本身是「方法、手段、招數」。「那個動作的方法存在我手裡（있다）」就是做得到、有可能；「沒有辦法（없다）」就是做不到。',
      explanation: {
        etymology: '依存名詞 수（手段、方法，如 뾰족한 수가 없다「沒轍」）＋ 있다（有）／없다（沒有），對應日語「～ことができる」。',
        contrast: {
          refWord: '－(으)ㄹ 줄 알다',
          lead: '－(으)ㄹ 줄 알다 專指「會不會這項技能」，－ㄹ/을 수 있다 涵蓋「技能＋客觀條件允不允許」。',
          body: '갈 수 있어요（去得了）、할 수 있다（做得到）、약속이 있어서 갈 수 없어요（因有約所以去不了）、비가 올 수도 있어요（也有可能會下雨）。',
        },
        reminder: {
          lead: '表示客觀環境不允許（例如有約不能去）時，只能用 －ㄹ/을 수 없다，不可用 －(으)ㄹ 줄 모르다。',
        },
      },
      clozeItems: [
        { scene: '能力', before: '저는 한국어를 읽', blank: '을 수 있다', after: '.', reading: 'eul su itda', translation: '我能夠閱讀韓文。' },
        { scene: '鼓勵', before: '열심히 하면 해낼 ', blank: '수 있다', after: '.', reading: 'su itda', translation: '只要努力就能辦到。' },
        { scene: '可能', before: '내일 다시 만날 ', blank: '수 있다', after: '.', reading: 'su itda', translation: '明天可以再見面。' },
      ],
      punchline: {
        target: '그 일을 해낼 방법(수)이 손안에 있다는 표현이 －ㄹ/을 수 있다.',
        native: '－ㄹ/을 수 있다，是手裡握有「辦法（수）」，因此做得到、有可能。',
      },
      source: 'builtin',
    },
  ],

  spanish: [
    {
      wordId: 'spanish:53',
      word: 'hacer',
      languageId: 'spanish',
      tagline: 'hacer = 一詞包辦 make 與 do 的萬能行動',
      diagram: { presetId: 'make', caption: 'tener（已經握在手裡擁有）' },
      formula: { parts: ['念頭或任務', '親手落實成形'], result: 'hacer' },
      primitiveScene:
        '把原本不在眼前的東西造出來，或把該辦的事親手做完。西班牙文不細分 make 與 do，全都收進一個俐落的 hacer。',
      explanation: {
        etymology: '源自拉丁語 facere（做、製造），和英文 fact（做出來的事實）、factory（工廠）完全同源。',
        contrast: {
          refWord: 'tener',
          lead: 'tener 是靜態地「握著擁有」，hacer 是動態地「出手去做、去造」。',
          body: 'hacer café（沖咖啡）、hacer la tarea（寫作業）、hacer calor（天氣「造出」熱度＝天氣很熱）、hacer una pregunta（提出問題）。',
        },
        reminder: {
          lead: '西文說天氣熱（hace calor）、過了三年（hace tres años）全都在用 hacer 的「生成感」。',
        },
      },
      clozeItems: [
        { scene: '提問', before: '¿Qué podemos ', blank: 'hacer', after: ' hoy?', translation: '我們今天可以做什麼？' },
        { scene: '早餐', before: 'Voy a ', blank: 'hacer', after: ' un poco de café.', translation: '我要來泡一點咖啡。' },
        { scene: '運動', before: 'Me gusta ', blank: 'hacer', after: ' ejercicio.', translation: '我喜歡運動。' },
      ],
      punchline: {
        target: 'Hacer es dar forma a algo con tus propias manos.',
        native: 'Hacer，是用雙手把事情或成品真正落實成形。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish:164',
      word: 'saber',
      languageId: 'spanish',
      tagline: 'saber = 事實與技能已經裝進腦袋',
      diagram: { presetId: 'know', caption: 'conocer（認識人／去過某地）' },
      formula: { parts: ['知識或技能', '穩穩存進大腦'], result: 'saber' },
      primitiveScene:
        '答案、事實、騎腳踏車的本領，已經化為腦海裡那顆實心紅點，隨時能拿出來用——這就是西班牙文的 saber。',
      explanation: {
        etymology: '源自拉丁語 sapere（品嚐、有智慧），先「嚐出滋味」才真正懂得，所以 saber 同時也有「嚐起來像……」的意思。',
        contrast: {
          refWord: 'conocer',
          lead: 'saber 是知道「資訊與怎麼做」，conocer 是「認識某人、熟悉某地」。',
          body: 'saber la respuesta（知道答案）、saber nadar（會游泳）、saber español（懂西班牙文）、¿sabes?（你知道嗎？）。',
        },
        reminder: {
          lead: '後面直接接動詞原形（saber + inf.）時，意思永遠是「會做某件事」。',
        },
      },
      clozeItems: [
        { scene: '確認', before: 'Quiero ', blank: 'saber', after: ' la verdad.', translation: '我想知道真相。' },
        { scene: '技能', before: 'Es útil ', blank: 'saber', after: ' cocinar.', translation: '懂得下廚非常實用。' },
        { scene: '告知', before: 'Házmelo ', blank: 'saber', after: ' pronto.', translation: '請盡快讓我知道。' },
      ],
      punchline: {
        target: 'Saber es tener el dato o la habilidad ya guardada en la mente.',
        native: 'Saber，是把事實或技能穩穩裝進腦袋裡。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish:266',
      word: 'tomar',
      languageId: 'spanish',
      tagline: 'tomar = 伸手拿到自己這邊（含喝、搭車）',
      diagram: { presetId: 'take', caption: 'dar（往外遞出去）' },
      formula: { parts: ['外頭的東西', '收到自己這邊來'], result: 'tomar' },
      primitiveScene:
        '伸手把桌上的咖啡端過來喝、把公車「拿來」坐上、把決定收歸己用——方向全部朝向自己，跟英文 take 是跨語系雙胞胎。',
      explanation: {
        etymology: '羅曼語族高頻動詞，從「抓握、拿取」一路延伸出吃喝、搭交通工具與做決定。',
        contrast: {
          refWord: 'dar',
          lead: 'dar 是從自己手裡給出去，tomar 是從外頭朝自己拿進來。',
          body: 'tomar un café（喝杯咖啡）、tomar el metro（搭地鐵）、tomar una foto（拍張照）、tomar una decisión（做決定）。',
        },
        reminder: {
          lead: '在餐廳點飲料或輕食，西班牙文母語者最常說的不是 beber，而是 tomar。',
        },
      },
      clozeItems: [
        { scene: '咖啡', before: '¿Quieres ', blank: 'tomar', after: ' un café?', translation: '想喝杯咖啡嗎？' },
        { scene: '通勤', before: 'Voy a ', blank: 'tomar', after: ' el autobús.', translation: '我要去搭公車。' },
        { scene: '休息', before: 'Necesito ', blank: 'tomar', after: ' un descanso.', translation: '我需要休息一下。' },
      ],
      punchline: {
        target: 'Tomar es atraer algo hacia tu lado para usarlo o disfrutarlo.',
        native: 'Tomar，是把那邊的東西拿到自己這邊來享用或使用。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish:307',
      word: 'dar',
      languageId: 'spanish',
      tagline: 'dar = 從自己手裡往外遞出',
      diagram: { presetId: 'give', caption: 'tomar（往自己這邊拿）' },
      formula: { parts: ['我這邊的所有物或動作', '交到對方那邊'], result: 'dar' },
      primitiveScene:
        '把禮物、感謝或一個擁抱從自己懷裡往外遞出去，乾淨俐落的單音節動詞 dar，撐起西班牙文半數的日常互動片語。',
      explanation: {
        etymology: '直接承襲拉丁語 dare（給予），和英文 data（被「給出來」的原始資料）、donate 同根。',
        contrast: {
          refWord: 'tomar',
          lead: 'tomar 是往內收進來，dar 是往外送出去。',
          body: 'dar las gracias（道謝）、dar un paseo（去散步＝走出一趟步子）、dar un abrazo（給個擁抱）、darse cuenta（突然意識到）。',
        },
        reminder: {
          lead: '看到 dar un paseo（散步）別死背，想像成「往外邁出一段行程」。',
        },
      },
      clozeItems: [
        { scene: '感謝', before: 'Quiero ', blank: 'dar', after: ' las gracias a todos.', translation: '我想向大家道謝。' },
        { scene: '散步', before: 'Vamos a ', blank: 'dar', after: ' un paseo.', translation: '我們去散步吧。' },
        { scene: '幫助', before: 'Te puedo ', blank: 'dar', after: ' una mano.', translation: '我可以幫你一把。' },
      ],
      punchline: {
        target: 'Dar es entregar algo desde tus manos hacia el mundo.',
        native: 'Dar，是把自己手上的東西，往外遞給世界與他人。',
      },
      source: 'builtin',
    },
  ],

  'japanese-vocab': [
    {
      wordId: 'japanese-vocab:389',
      word: '作る',
      languageId: 'japanese-vocab',
      tagline: '作る（つくる）= 雙手加工，無中生有',
      diagram: { presetId: 'make', caption: 'する（處理既有動作）' },
      formula: { parts: ['材料或構想', '加工成形'], result: '作る（つくる）' },
      primitiveScene:
        '把木頭刨成桌子、把食材煮成料理、把原本空白的日程表排滿——只要是親手讓一個新成品出現，日語就是 作る。',
      explanation: {
        etymology: '和語動詞 つくる，對應不同規模可寫成 作る（日常製作）、造る（大型建造／釀造）、創る（獨創）。',
        contrast: {
          refWord: 'する',
          lead: 'する 是執行動作（如 勉強する），作る 是親手造出有形或無形的新成品。',
          body: '料理を作る（做菜）、友達を作る（交朋友）、時間を作る（擠出時間）、ルールを作る（訂新規矩）。',
        },
        reminder: {
          lead: '五段動詞（ラ行），て形為 作って，ない形為 作らない。',
        },
      },
      clozeItems: [
        { scene: '下廚', before: '今夜はカレーを', blank: '作る', after: 'つもりです。', reading: 'つくる', translation: '今晚打算煮咖哩。' },
        { scene: '時間', before: '休む時間を', blank: '作る', after: 'ことが大切です。', reading: 'つくる', translation: '留出休息時間很重要。' },
        { scene: '計畫', before: '旅行の計画を', blank: '作る', after: '。', reading: 'つくる', translation: '擬定旅行計畫。' },
      ],
      punchline: {
        target: 'なかったものに形を与えるのが「作る」。',
        native: '作る，是賦予原本沒有的東西一個具體形狀。',
      },
      source: 'builtin',
    },
    {
      wordId: 'japanese-vocab:302',
      word: '知る',
      languageId: 'japanese-vocab',
      tagline: '知る（しる）= 訊息進到腦裡，成為已知',
      diagram: { presetId: 'know', caption: '分かる（理通脈絡、明白了）' },
      formula: { parts: ['外在資訊', '收進腦袋裡'], result: '知る（しる）' },
      primitiveScene:
        '一個名字、一則消息、一段歷史，原本在腦袋外面；一旦進入腦中點亮那顆紅點並持續留在裡面（知っている），就是 知る。',
      explanation: {
        etymology: '和語五段動詞 しる，原本聚焦在「得知那一瞬間」，所以「現在處於知道狀態」一定要說 知っている。',
        contrast: {
          refWord: '分かる',
          lead: '知る 是「頭腦裡有沒有這筆資料」，分かる 是「這件事的道理通不通」。',
          body: '知っている（知道）、知らない（不知道——注意否定不用 知っていない）、知り合い（認識的熟人）。',
        },
        reminder: {
          lead: '超級易錯點：說「我不知道」是 知りません／知らない，不是 知っていません！',
        },
      },
      clozeItems: [
        { scene: '得知', before: '新しい言葉を', blank: '知る', after: 'のは楽しい。', reading: 'しる', translation: '認識新詞彙很有趣。' },
        { scene: '了解', before: '相手の気持ちを', blank: '知る', after: '。', reading: 'しる', translation: '了解對方的心情。' },
        { scene: '真相', before: '本当の理由を', blank: '知る', after: '必要がある。', reading: 'しる', translation: '有必要知道真正的原因。' },
      ],
      punchline: {
        target: '新しい情報が頭の中に入ってくるのが「知る」。',
        native: '知る，是把外頭的資訊收進腦海，變成你手裡的已知。',
      },
      source: 'builtin',
    },
    {
      wordId: 'japanese-vocab:443',
      word: '取る',
      languageId: 'japanese-vocab',
      tagline: '取る（とる）= 伸手抓過來歸自己用',
      diagram: { presetId: 'take', caption: 'あげる（往外送給別人）' },
      formula: { parts: ['外頭的東西', '伸手取到自己這邊'], result: '取る（とる）' },
      primitiveScene:
        '伸手把桌上的筆記本、水杯、假期甚至連絡方式「取」到自己手上。方向與英文 take 一樣：永遠從那邊移到自己這邊。',
      explanation: {
        etymology: '和語五段動詞 とる，依對象不同衍生出寫法：取る（拿取）、撮る（拍照）、採る（採摘／錄用），讀音與意象完全同源。',
        contrast: {
          refWord: '置く',
          lead: '置く 是把東西放離手邊，取る 是把東西收到自己這邊來。',
          body: 'メモを取る（記筆記）、休みを取る（請假）、連絡を取る（取得聯繫）、バランスを取る（取得平衡）。',
        },
        reminder: {
          lead: '「水分を取る」是把水分「攝取進來」，背後仍是同一個「收歸己用」的畫面。',
        },
      },
      clozeItems: [
        { scene: '筆記', before: '授業中にメモを', blank: '取る', after: '。', reading: 'とる', translation: '上課時記筆記。' },
        { scene: '休假', before: '来週、少し休みを', blank: '取る', after: '予定です。', reading: 'とる', translation: '下週預計請幾天假。' },
        { scene: '平衡', before: '仕事と生活のバランスを', blank: '取る', after: '。', reading: 'とる', translation: '取得工作與生活的平衡。' },
      ],
      punchline: {
        target: '向こうにあるものを自分の手元へ引き寄せるのが「取る」。',
        native: '取る，是把那邊的東西，伸手拉回自己手邊來用。',
      },
      source: 'builtin',
    },
    {
      wordId: 'japanese-vocab:668',
      word: '分かる',
      languageId: 'japanese-vocab',
      tagline: '分かる（わかる）= 條理分開清楚了，懂了',
      diagram: { presetId: 'know', caption: '知る（收進一筆資訊）' },
      formula: { parts: ['原本糊成一團', '脈絡分明清晰'], result: '分かる（わかる）' },
      primitiveScene:
        '原本糾結成一團的線頭，突然清清楚楚地「分開」了，每一條脈絡都看得明明白白——這就是漢字寫作「分」的 分かる。',
      explanation: {
        etymology: '和 分ける（分開）同源！日語認為「理解」的本質，就是把混沌的東西「分清楚」。',
        contrast: {
          refWord: '知る',
          lead: '知る 是「聽說過、擁有資訊」，分かる 是「脈絡打通、真正聽懂了」。',
          body: '意味が分かる（懂意思）、日本語が分かる（聽得懂日文）、分かりやすい（脈絡清晰、好懂）。',
        },
        reminder: {
          lead: '分かる 是自動詞，前面的對象助詞用「が」（日本語が分かる），不要用「を」。',
        },
      },
      clozeItems: [
        { scene: '語言', before: '少しずつ日本語が', blank: '分かる', after: 'ようになった。', reading: 'わかる', translation: '漸漸聽得懂日文了。' },
        { scene: '原因', before: 'よく見れば理由が', blank: '分かる', after: '。', reading: 'わかる', translation: '仔細看就能明白原因。' },
        { scene: '心情', before: 'あなたの気持ちがよく', blank: '分かる', after: '。', reading: 'わかる', translation: '我很能體會你的心情。' },
      ],
      punchline: {
        target: '絡まっていた筋道がきれいに分かれて見えるのが「分かる」。',
        native: '分かる，是把糊在一起的脈絡分開看清，豁然開朗。',
      },
      source: 'builtin',
    },
  ],

  japanese: [
    {
      wordId: 'japanese:50',
      word: 'ている',
      languageId: 'japanese',
      tagline: 'ている = 動作過後，狀態還亮著留在那裡',
      diagram: { presetId: 'grammar-state', caption: 'た（單純點出動作已發生）' },
      formula: { parts: ['動詞て形', '持續在場（いる）'], result: 'ている' },
      primitiveScene:
        '電燈按下開關那一瞬間動作已經結束，但光線仍然亮在房間裡。動作完成後「結果狀態持續留存」，正是 ている 最常被忽略的核心畫面。',
      explanation: {
        etymology: '由連接助詞 て ＋ 存在動詞 いる 結合，直譯就是「做完之後，就那樣待在那裡」。',
        contrast: {
          refWord: 'た',
          lead: '「結婚した」是點出結婚那個瞬間，「結婚している」是此刻處於已婚狀態。',
          body: '窓が開いている（窗戶開著）、知っている（正處於知道的狀態）、住んでいる（住在某處）、眼鏡をかけている（戴著眼鏡）。',
        },
        reminder: {
          lead: '別只把 ている 當成英文 -ing！接瞬間動詞（開く、結婚する、知る）時表「結果存續」。',
        },
      },
      clozeItems: [
        { scene: '狀態', before: '窓が開い', blank: 'ている', after: '。', reading: 'teiru', translation: '窗戶正開著。' },
        { scene: '居住', before: '東京に住ん', blank: 'ている', after: '。', reading: 'teiru', translation: '目前住在東京。' },
        { scene: '穿戴', before: '彼女は眼鏡をかけ', blank: 'ている', after: '。', reading: 'teiru', translation: '她戴著眼鏡。' },
      ],
      punchline: {
        target: '動作のあとに残った状態がそこに居続けるのが「ている」。',
        native: 'ている，是動作發生後，留下的畫面還一直在場。',
      },
      source: 'builtin',
    },
    {
      wordId: 'japanese:93',
      word: 'てみる',
      languageId: 'japanese',
      tagline: 'てみる = 先做一下，再睜眼看看結果',
      diagram: { presetId: 'grammar-try', caption: 'ようとする（用力嘗試去達成）' },
      formula: { parts: ['先動手做（て）', '觀察看看（みる）'], result: 'てみる' },
      primitiveScene:
        '輕輕跨出試探的一小步，落腳後睜大眼睛觀察會發生什麼事。沒有沉重壓力，就是「做做看、試試看」，這就是 てみる。',
      explanation: {
        etymology: '動詞て形 ＋ 補助動詞 みる（看），字面意象直白到不行：「做了再看」。與韓語 -아/어 보다 完全同構。',
        contrast: {
          refWord: 'ようとする',
          lead: 'てみる 是輕鬆試做看看結果如何，ようとする 是卯起來試圖完成某事。',
          body: '食べてみる（吃吃看）、着てみる（試穿看看）、聞いてみる（問問看）、行ってみる（去看看）。',
        },
        reminder: {
          lead: '作補助動詞時習慣寫平假名 みる，不寫漢字「見る」。',
        },
      },
      clozeItems: [
        { scene: '試吃', before: 'このケーキを食べ', blank: 'てみる', after: '。', reading: 'temiru', translation: '吃吃看這個蛋糕。' },
        { scene: '詢問', before: '先生に聞い', blank: 'てみる', after: 'ことにした。', reading: 'temiru', translation: '決定去問問看老師。' },
        { scene: '體驗', before: '一度自分でやっ', blank: 'てみる', after: 'のが一番だ。', reading: 'temiru', translation: '自己親手試做一次最好。' },
      ],
      punchline: {
        target: 'まず一歩やって、その結果を目で確かめるのが「てみる」。',
        native: 'てみる，就是先輕輕做一次，再親眼看看會怎麼樣。',
      },
      source: 'builtin',
    },
    {
      wordId: 'japanese:9',
      word: 'から',
      languageId: 'japanese',
      tagline: 'から = 釘下一顆起點，往後延伸出去',
      diagram: { presetId: 'grammar-origin', caption: 'まで（畫出終點邊界）' },
      formula: { parts: ['時間／空間／原因的起點', '由此出發'], result: 'から' },
      primitiveScene:
        '在數線上釘下一顆醒目的紅點，所有的時間、路程甚至因果理由，全都從這顆起點一路向右延伸出去，這就是 から。',
      explanation: {
        etymology: '從具體的「空間／時間起點」，自然隱喻延伸為「事情之所以發生的起點（原因、因為）」。',
        contrast: {
          refWord: 'まで',
          lead: 'から 標定「從哪裡出發」，まで 標定「到哪裡為止」。',
          body: '九時から（從九點起）、家から駅まで（從家裡到車站）、木から作る（以木頭為原料起點）、寒いからコートを着る（因為冷這個起點，所以穿外套）。',
        },
        reminder: {
          lead: '日語 から 一詞通吃空間起點與時間起點（韓語則分成 에서 與 부터）。',
        },
      },
      clozeItems: [
        { scene: '時間', before: '会議は九時', blank: 'から', after: '始まります。', reading: 'kara', translation: '會議從九點開始。' },
        { scene: '距離', before: 'ここ', blank: 'から', after: '駅まで十分です。', reading: 'kara', translation: '從這裡到車站要十分鐘。' },
        { scene: '原因', before: '雨が降っている', blank: 'から', after: '、傘を持って行こう。', reading: 'kara', translation: '因為正在下雨，帶把傘吧。' },
      ],
      punchline: {
        target: '時間・場所・理由すべての出発点を指すのが「から」。',
        native: 'から，就是釘下時間、空間與因果的起點。',
      },
      source: 'builtin',
    },
  ],

  chinese: [
    {
      wordId: 'chinese:149',
      word: '做',
      languageId: 'chinese',
      tagline: '做 = 動手製造，也動手辦事',
      diagram: { presetId: 'make', caption: '當（擔任角色／身分）' },
      formula: { parts: ['具體對象或任務', '親手執行完成'], result: '做' },
      primitiveScene:
        '無論是捏出一個杯子、煮出一桌菜，還是把報告完成，雙手投入並產出具體成果的畫面，都歸於最紮實的「做」。',
      explanation: {
        etymology: '後起俗字，由「作」分化而來，現代漢語偏重具體、生活化的製造與日常行動。',
        contrast: {
          refWord: '作',
          lead: '偏具體實物與日常行動多用「做」，偏抽象書面與創作多用「作」。',
          body: '做飯、做決定、做朋友、做筆記——具體落地、帶著手的溫度。',
        },
        reminder: {
          lead: '雙拼練習提示：小鶴／微軟／自然碼皆為 Z+O（zuo）。',
        },
      },
      clozeItems: [
        { scene: '下廚', before: '週末我喜歡在家自己', blank: '做', after: '飯。', reading: 'zuò' },
        { scene: '計畫', before: '出發前先', blank: '做', after: '好準備。', reading: 'zuò' },
        { scene: '筆記', before: '看書時順手', blank: '做', after: '筆記。', reading: 'zuò' },
      ],
      punchline: {
        target: '把念頭交給雙手落地成形，就是「做」。',
        native: '做，是讓想法經由行動，真正落地成形。',
      },
      source: 'builtin',
    },
    {
      wordId: 'chinese:294',
      word: '知道',
      languageId: 'chinese',
      tagline: '知道 = 已經清楚裝在心裡',
      diagram: { presetId: 'know', caption: '以為（還在主觀猜想）' },
      formula: { parts: ['事實與道理', '已經了然於心'], result: '知道' },
      primitiveScene:
        '腦海裡那顆紅點已經穩穩亮著，不再霧裡看花——這件事的來龍去脈你已經瞭然於心，就是「知道」。',
      explanation: {
        etymology: '「知」原為矢口（出口如箭般準確），「道」為道路規律，合起來就是對事理的路徑清清楚楚。',
        contrast: {
          refWord: '以為',
          lead: '「以為」是腦中還在猜測假設，「知道」是事實已經穩穩裝妥。',
          body: '我知道了、早知道、誰知道、明知故問——全都指向心裡是否已經裝著這份事實。',
        },
        reminder: {
          lead: '注意輕聲習慣：日常口語「道」常讀輕聲 zhīdao。',
        },
      },
      clozeItems: [
        { scene: '確認', before: '這件事我早就', blank: '知道', after: '了。', reading: 'zhīdao' },
        { scene: '詢問', before: '你', blank: '知道', after: '車站怎麼走嗎？', reading: 'zhīdao' },
        { scene: '方法', before: '大家終於', blank: '知道', after: '答案了。', reading: 'zhīdao' },
      ],
      punchline: {
        target: '事情已經清清楚楚裝在腦子裡，就是「知道」。',
        native: '知道，是事實已經穩穩進駐心裡，不再迷惘。',
      },
      source: 'builtin',
    },
    {
      wordId: 'chinese:461',
      word: '拿',
      languageId: 'chinese',
      tagline: '拿 = 五指合攏，取到自己手裡',
      diagram: { presetId: 'take', caption: '給（往外遞出去）' },
      formula: { parts: ['合攏手指', '取回自己這邊'], result: '拿' },
      primitiveScene:
        '字形上面是「合」、下面是「手」——張開手掌伸過去，五指一合把東西收進自己掌心，這就是最直覺的象形動作「拿」。',
      explanation: {
        etymology: '會意字「合＋手」，光看字形就能看見手掌合攏抓起物件的原始畫面。',
        contrast: {
          refWord: '給',
          lead: '「拿」是往自己掌心收進來，「給」是從手裡往外遞出去。',
          body: '拿主意（把決定抓定）、拿手（手握得最穩＝最擅長）、拿起來、拿走。',
        },
        reminder: {
          lead: '連「拿手好菜」也是從「握在手上最穩妥」延伸出來的意象。',
        },
      },
      clozeItems: [
        { scene: '出門', before: '出門前記得', blank: '拿', after: '鑰匙。', reading: 'ná' },
        { scene: '決斷', before: '這件事你來', blank: '拿', after: '主意吧。', reading: 'ná' },
        { scene: '幫忙', before: '麻煩幫我', blank: '拿', after: '一下這本書。', reading: 'ná' },
      ],
      punchline: {
        target: '合起手掌，把那邊的東西收進手心，就是「拿」。',
        native: '拿，就是合手一取，把東西收到自己這邊來。',
      },
      source: 'builtin',
    },
    {
      wordId: 'chinese:180',
      word: '给',
      languageId: 'chinese',
      tagline: '給 = 遞出去，接通我到你的這條線',
      diagram: { presetId: 'give', caption: '拿（收進自己手裡）' },
      formula: { parts: ['自己所有', '順勢交給對方'], result: '給' },
      primitiveScene:
        '把東西從自己手裡沿著弧線遞給對方；引申成介詞時，這條弧線就代表「動作朝著誰而去」。',
      explanation: {
        etymology: '本義是「供給、充足」，從絲線相續供給延伸出「遞交、為某人做某事」。',
        contrast: {
          refWord: '拿',
          lead: '「拿」把方向指向自己，「給」把方向指向別人。',
          body: '給你一本書（遞出物品）、給你打電話（方向朝你）、給我講個故事（為我而做）。',
        },
        reminder: {
          lead: '對應詞庫原字形為簡體「给」，輸入拼音 gei 即可即時過關。',
        },
      },
      clozeItems: [
        { scene: '遞物', before: '請把那杯水遞', blank: '给', after: '我。', reading: 'gěi' },
        { scene: '聯絡', before: '到了記得', blank: '给', after: '我發個訊息。', reading: 'gěi' },
        { scene: '時間', before: '多', blank: '给', after: '自己一點時間。', reading: 'gěi' },
      ],
      punchline: {
        target: '把手上的東西或心意往外遞出去，就是「給」。',
        native: '給，是把這份東西或動作，沿著弧線遞到對方手上。',
      },
      source: 'builtin',
    },
  ],
  german: [
    {
      wordId: 'german:12',
      word: 'machen',
      languageId: 'german',
      tagline: 'machen = 捲起袖子，把事情具體做出來',
      diagram: { presetId: 'make', caption: 'tun（抽象行為／處置）' },
      formula: { parts: ['構想原料', '雙手實作'], result: 'machen（做出／進行）' },
      primitiveScene:
        '與英文 make 同源於古日耳曼語「揉捏成形」——在德語日常裡，machen 不只指造出實體物品，更涵蓋「從事、造成、辦理」的萬用行動核心。',
      explanation: {
        etymology: '源自古高地德語 mahhōn（連結、揉製、塑造），與英文 make 屬同源詞。',
        contrast: {
          refWord: 'tun',
          lead: '「machen」偏向產出具體結果或日常活動，「tun」較偏向抽象行為或慣用片語。',
          body: 'Kaffee machen（沖咖啡）、Pause machen（休息）、Sport machen（做運動）、Sinn machen（說得通）。',
        },
        reminder: {
          lead: '口語常問「Was machst du?」（你在幹嘛？／你是做什麼工作的？），極高頻實用。',
        },
      },
      clozeItems: [
        { scene: '早晨', before: 'Ich möchte heute Kaffee ', blank: 'machen', after: '.', translation: '我今天想沖咖啡。' },
        { scene: '休息', before: 'Wir sollten eine kurze Pause ', blank: 'machen', after: '.', translation: '我們應該稍微休息一下。' },
        { scene: '週末', before: 'Was willst du am Wochenende ', blank: 'machen', after: '?', translation: '你週末想做什麼？' },
      ],
      punchline: {
        target: 'Machen heißt, etwas konkret in die Welt setzen.',
        native: 'machen，就是動手讓具體成果出現在眼前。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german:15',
      word: 'geben',
      languageId: 'german',
      tagline: 'geben = 往外遞出，也把世界「端出來」存在',
      diagram: { presetId: 'give', caption: 'nehmen（往自己這邊拿）' },
      formula: { parts: ['手中持有', '向外遞出'], result: 'geben（給予／es gibt 存在）' },
      primitiveScene:
        '從自己掌心向外遞出物件給對方；當主詞換成中性的 es（世界／環境）時，世界把事物端到你面前，就是德語最核心的存在句「es gibt」（有）。',
      explanation: {
        etymology: '與英文 give 同源，屬強變化動詞（gibt / gab / gegeben），單數第三人稱母音由 e 變為 i。',
        contrast: {
          refWord: 'nehmen',
          lead: '「geben」是向外給出去，「nehmen」是向內拿過來，一進一出互為鏡像。',
          body: 'es gibt（有／存在）、Auskunft geben（提供資訊）、aufgeben（放棄＝把控制權交出去）。',
        },
        reminder: {
          lead: 'es gibt 後面一律接第四格（Akkusativ），如「Es gibt einen Park」。',
        },
      },
      clozeItems: [
        { scene: '幫忙', before: 'Kannst du mir bitte ein Beispiel ', blank: 'geben', after: '?', translation: '你可以給我一個例子嗎？' },
        { scene: '回應', before: 'Ich will dir eine ehrliche Antwort ', blank: 'geben', after: '.', translation: '我想給你一個誠實的回答。' },
        { scene: '建議', before: 'Darf ich Ihnen einen Tipp ', blank: 'geben', after: '?', translation: '我可以給您一個小建議嗎？' },
      ],
      punchline: {
        target: 'Geben reicht etwas hinaus — und lässt es in der Welt erscheinen.',
        native: 'geben 是把東西遞出去，也是世界把萬物端出來（es gibt）。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german:16',
      word: 'nehmen',
      languageId: 'german',
      tagline: 'nehmen = 伸手抓過來，拿來用或搭上車',
      diagram: { presetId: 'take', caption: 'geben（向外遞給別人）' },
      formula: { parts: ['外部選項', '伸手取歸己用'], result: 'nehmen（拿取／搭乘／點餐）' },
      primitiveScene:
        '伸手把桌上的杯子、菜單上的一道菜或路過的公車「抓進自己的行程裡」，就是德語高頻動詞 nehmen 的統一空間意象。',
      explanation: {
        etymology: '原始印歐語 *nem-（分配、取用），強變化為 nimmt / nahm / genommen。',
        contrast: {
          refWord: 'bringen',
          lead: '「nehmen」著重「伸手取用／選定」，「bringen」著重「攜帶並送到某地」。',
          body: 'den Bus nehmen（搭公車）、Platz nehmen（請坐）、Zeit nehmen（花時間）、mitnehmen（外帶／順手帶走）。',
        },
        reminder: {
          lead: '在餐廳點餐最道地說法就是「Ich nehme die Suppe」（我要點這道湯）。',
        },
      },
      clozeItems: [
        { scene: '通勤', before: 'Heute möchte ich den Zug ', blank: 'nehmen', after: '.', translation: '我今天想搭火車。' },
        { scene: '入座', before: 'Bitte wollen Sie kurz Platz ', blank: 'nehmen', after: '?', translation: '請問您要稍微坐一下嗎？' },
        { scene: '旅遊', before: 'Wir sollten eine Kamera mit', blank: 'nehmen', after: '.', translation: '我們應該帶台相機去。' },
      ],
      punchline: {
        target: 'Nehmen holt eine Sache oder Wahl direkt auf die eigene Seite.',
        native: 'nehmen，就是伸手把物品、交通工具或選擇拿到自己這邊來用。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german:17',
      word: 'wissen',
      languageId: 'german',
      tagline: 'wissen = 事實已經穩穩裝進腦海（區別於 kennen）',
      diagram: { presetId: 'know', caption: 'kennen（見過、熟悉人／地）' },
      formula: { parts: ['客觀資訊', '確實掌握於心'], result: 'wissen（知道事實）' },
      primitiveScene:
        '腦海裡已經把「答案、時間、原因」清清楚楚存妥，一問就能直接回答出來——這就是專管「事實與子句」的 wissen。',
      explanation: {
        etymology: '與英文 wit / wise 同源，原意為「已經看過，因此明瞭」；現在式單數變位不規則（ich weiß / er weiß）。',
        contrast: {
          refWord: 'kennen',
          lead: '「wissen」接事實、資訊或 dass/wer/wie 子句；「kennen」接人、地點或書名等具體對象。',
          body: 'die Antwort wissen（知道答案）、Bescheid wissen（心裡有數）、Wissenschaft（科學＝知識體系）。',
        },
        reminder: {
          lead: '別混淆：「Ich kenne Berlin」（我熟悉柏林），但「Ich weiß, wo Berlin liegt」（我知道柏林在哪）。',
        },
      },
      clozeItems: [
        { scene: '提問', before: 'Ich möchte gern die Wahrheit ', blank: 'wissen', after: '.', translation: '我很想知道真相。' },
        { scene: '確認', before: 'Das kann niemand sicher ', blank: 'wissen', after: '.', translation: '這件事沒有人能百分之百確定。' },
        { scene: '時間', before: 'Wollen Sie die genaue Uhrzeit ', blank: 'wissen', after: '?', translation: '您想知道確切時間嗎？' },
      ],
      punchline: {
        target: 'Wissen trägt Fakten fest im Kopf; kennen kennt Gesichter und Orte.',
        native: '知道事實用 wissen，認識人與地方用 kennen。',
      },
      source: 'builtin',
    },
  ],
  wu: [
    {
      wordId: 'wu:8',
      word: '白相',
      languageId: 'wu',
      tagline: '白相（baq sian）= 出門晃晃、玩耍消遣',
      diagram: { presetId: 'go', caption: '做生活（幹活／工作）' },
      formula: { parts: ['入聲白 baq', '相 sian'], result: '白相（玩耍／逛逛）' },
      primitiveScene:
        '拋開正事、輕鬆出門走走看看，不論是孩子玩遊戲、大人逛外灘還是找朋友串門子，上海吳語裡一個地道詞「白相」就能全包。',
      explanation: {
        etymology: '吳語極具代表性的千年口語詞（本字多考作「勃相／白相」），首字「白」保留中古並母全濁聲母 b- 與入聲喉塞尾 -q（baq）。',
        contrast: {
          refWord: '寫意',
          lead: '「白相」是動態出門玩耍嬉戲，「寫意」是靜態享受愜意自在的狀態。',
          body: '白相人（愛玩／江湖客）、白相物事（玩具）、去外灘白相（去外灘逛逛）。',
        },
        reminder: {
          lead: '注意「白」讀全濁入聲 baq，不可誤打成清音 paq，結尾必須補上喉塞尾 q。',
        },
      },
      clozeItems: [
        { scene: '週末', before: '禮拜天阿拉一淘去公園', blank: '白相', after: '。', reading: 'baq sian', translation: '星期天我們一起去公園玩。' },
        { scene: '旅遊', before: '上海有交關好地方好', blank: '白相', after: '。', reading: 'baq sian', translation: '上海有很多好地方可以逛。' },
        { scene: '招呼', before: '有空常來屋裡', blank: '白相', after: '！', reading: 'baq sian', translation: '有空常來家裡玩！' },
      ],
      punchline: {
        target: '「白相（baq sian）」一出口，全濁 b- 加入聲 -q，滿滿江南煙火氣。',
        native: '白相，就是上海話裡最道地的「玩耍、逛逛、串門子」。',
      },
      source: 'builtin',
    },
    {
      wordId: 'wu:11',
      word: '曉得',
      languageId: 'wu',
      tagline: '曉得（shiau teq）= 天亮看清，心裡明白',
      diagram: { presetId: 'know', caption: '勿曉得（不知道）' },
      formula: { parts: ['天明破曉 shiau', '穩穩得著 teq'], result: '曉得（知道／懂得）' },
      primitiveScene:
        '像清晨天色大亮、眼前一切變得明明白白；吳語口語幾乎不說「知道」，而是用畫面感十足的「曉得」表達已經明瞭。',
      explanation: {
        etymology: '「曉」本義為天亮破曉，「得」保留入聲喉塞尾 teq；唐宋白話即已廣泛使用，在吳語中沿用至今。',
        contrast: {
          refWord: '明白',
          lead: '「曉得」涵蓋日常所有「知道／懂得」，語氣自然親切；否定直接說「勿曉得（veq shiau teq）」。',
          body: '我曉得（我知道）、儂曉得𠲎（你知道嗎）、勿曉得哪能辦（不知道怎麼辦）。',
        },
        reminder: {
          lead: '「得」為入聲字，在吳語學堂拼音中拼作 teq（帶 -q 尾）。',
        },
      },
      clozeItems: [
        { scene: '回應', before: '好個，我已經', blank: '曉得', after: '了。', reading: 'shiau teq', translation: '好的，我已經知道了。' },
        { scene: '提問', before: '儂', blank: '曉得', after: '外灘哪能走𠲎？', reading: 'shiau teq', translation: '你知道外灘怎麼走嗎？' },
        { scene: '未知', before: '搿樁事體我真勿', blank: '曉得', after: '。', reading: 'shiau teq', translation: '這件事我真不知道。' },
      ],
      punchline: {
        target: '天亮看明、心裡落定，吳語講一句「曉得（shiau teq）」。',
        native: '曉得，就是像破曉一般看明白、心裡有數。',
      },
      source: 'builtin',
    },
    {
      wordId: 'wu:6',
      word: '覅',
      languageId: 'wu',
      tagline: '覅（viau）= 「勿要」兩字俐落合音成一字',
      diagram: { presetId: 'break', caption: '要（yau，想要／需要）' },
      formula: { parts: ['勿 veq（聲母 v-）', '要 yau（韻母 -iau）'], result: '覅 viau（不要／別）' },
      primitiveScene:
        '急著勸阻別人「不要客氣、別緊張」時，把「勿（veq）」的濁擦聲母 v- 與「要（yau）」的韻母 -iau 快速揉成一個音節 viau，字形也直接寫成上「勿」下「要」的合體字「覅」。',
      explanation: {
        etymology: '典型的吳語合音造字（如同普通話「甭＝不用」），聲母取「勿」之全濁唇齒音 v-，韻母取「要」之 -iau。',
        contrast: {
          refWord: '勿',
          lead: '「勿（veq）」單純否定（不／不是），「覅（viau）」帶有明確勸阻或拒絕意圖（不要／別）。',
          body: '覅客氣（別客氣）、覅急（別著急）、覅忘記（別忘了）、覅去（別去）。',
        },
        reminder: {
          lead: '發音開頭是全濁唇齒擦音 v-（下唇輕觸上齒並震動聲帶），拼作 viau。',
        },
      },
      clozeItems: [
        { scene: '禮貌', before: '大家自家朋友，', blank: '覅', after: '客氣！', reading: 'viau', translation: '大家自己朋友，別客氣！' },
        { scene: '安撫', before: '慢慢叫來，', blank: '覅', after: '著急。', reading: 'viau', translation: '慢慢來，別著急。' },
        { scene: '提醒', before: '落雨了，出門', blank: '覅', after: '忘記帶傘。', reading: 'viau', translation: '下雨了，出門別忘了帶傘。' },
      ],
      punchline: {
        target: '上「勿」下「要」合體成「覅（viau）」，一字道盡吳語合音智慧。',
        native: '覅，就是「勿要」合音而成的道地吳語「別／不要」。',
      },
      source: 'builtin',
    },
    {
      wordId: 'wu:17',
      word: '靈光',
      languageId: 'wu',
      tagline: '靈光（lin kuaon）= 腦筋轉得快、點子真管用',
      diagram: { presetId: 'see', caption: '戆（笨拙／不開竅）' },
      formula: { parts: ['靈活 lin', '透亮 kuaon'], result: '靈光（好極了／聰明管用）' },
      primitiveScene:
        '燈泡一亮、機關順暢接通——無論是誇人腦筋活絡、讚美方法有效，還是說某樣工具特別好用，上海話都讚一句「交關靈光」！',
      explanation: {
        etymology: '「光」在吳語中保留宕攝圓唇鼻音韻母 -aon（kuaon），「靈光」從靈驗透亮引申為萬用好評詞。',
        contrast: {
          refWord: '結棍',
          lead: '「靈光」偏聰明、管用、精緻到位；「結棍」偏強悍、厲害、硬核過人。',
          body: '腦子靈光（聰明機靈）、搿個辦法蠻靈光（這招很管用）、吃起來交關靈光（味道好極了）。',
        },
        reminder: {
          lead: '「光」的吳語拼音為 kuaon，注意特徵韻母 -aon 的拼寫。',
        },
      },
      clozeItems: [
        { scene: '讚美', before: '搿個小囡腦子交關', blank: '靈光', after: '。', reading: 'lin kuaon', translation: '這孩子腦筋非常機靈。' },
        { scene: '工具', before: '新修好個機器用起來蠻', blank: '靈光', after: '。', reading: 'lin kuaon', translation: '新修好的機器用起來很順手。' },
        { scene: '點子', before: '儂想出來個主意真', blank: '靈光', after: '！', reading: 'lin kuaon', translation: '你想出來的主意真棒！' },
      ],
      punchline: {
        target: '點子通透、手感順暢，上海話一句「靈光（lin kuaon）」最高評價。',
        native: '靈光，就是聰明機靈、特別管用、好極了。',
      },
      source: 'builtin',
    },
  ],
  'german-grammar': [
    {
      wordId: 'german-grammar:80',
      word: 'weil + ... + Verb（句尾）',
      languageId: 'german-grammar',
      tagline: 'weil = 把原因打包成從句，把變位動詞「踢到最後面」',
      diagram: { presetId: 'grammar-origin', caption: 'denn（並列連接詞，不改變語序）' },
      formula: { parts: ['主句', 'weil + 主語 + … + 動詞（句尾）'], result: '原因從句' },
      primitiveScene:
        '說完一件事之後，開一個括號把背後的原因裝進去——在德語裡，一看到 weil，就要在腦中預留最後一個位子給變位動詞收尾。',
      explanation: {
        etymology: '原為名詞 Weile（一段時間），後語法化為標準原因從屬連接詞。',
        contrast: {
          refWord: 'denn',
          lead: '「weil」將動詞推至句尾（Nebensatz），且可放句首；「denn」不改語序（Hauptsatz），但只能放在主句之後。',
          body: 'Ich bleibe zu Hause, weil ich krank bin. ↔ Ich bleibe zu Hause, denn ich bin krank.',
        },
        reminder: {
          lead: '若把 weil 從句擺在句首，後面主句須立刻「動詞對動詞」倒裝（Weil ich krank bin, bleibe ich zu Hause）。',
        },
      },
      clozeItems: [
        { scene: '請假', before: 'Ich bleibe zu Hause, ', blank: 'weil', after: ' ich krank bin.', translation: '我待在家裡，因為我生病了。' },
        { scene: '遲到', before: 'Er kommt spät, ', blank: 'weil', after: ' der Zug Verspätung hat.', translation: '他遲到了，因為火車誤點。' },
        { scene: '學習', before: 'Sie lernt Deutsch, ', blank: 'weil', after: ' sie in Wien studieren will.', translation: '她學德語，因為她想去維也納留學。' },
      ],
      punchline: {
        target: 'Nach „weil“ wandert das konjugierte Verb immer ans Ende.',
        native: '看到 weil，變位動詞立刻站到從句最後一格。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german-grammar:88',
      word: 'um ... zu + Infinitiv',
      languageId: 'german-grammar',
      tagline: 'um ... zu = 主語相同時，拉出一條直射目標的目的箭頭',
      diagram: { presetId: 'go', caption: 'damit（主語不同時改用完整目的從句）' },
      formula: { parts: ['主句動作', 'um + 賓語 + zu + 原形動詞'], result: '為了……（同主語）' },
      primitiveScene:
        '前半句是「你現在做的事」，um ... zu 像把弓箭拉滿、直接瞄準你自己的最終目的——因為前後都是同一個人，連主語都省下來直接放原形動詞。',
      explanation: {
        etymology: 'um 表圍繞目標，zu 引導不定詞；可分離動詞須把 zu 夾在字首與詞幹中間（um früh aufzustehen）。',
        contrast: {
          refWord: 'damit',
          lead: '前後主語「相同」用精簡的 um ... zu + 原形；前後主語「不同」必須改用 damit + 完整從句。',
          body: 'Ich lerne, um die Prüfung zu bestehen.（同主語）↔ Ich spreche langsam, damit du mich verstehst.（異主語）。',
        },
        reminder: {
          lead: '逗號不可漏寫，且 um ... zu 結構內絕不再出現額外主語。',
        },
      },
      clozeItems: [
        { scene: '留學', before: 'Ich lerne Deutsch, ', blank: 'um zu', after: ' studieren.', translation: '我學德語是為了留學。' },
        { scene: '運動', before: 'Er läuft täglich, ', blank: 'um zu', after: ' entspannen.', translation: '他每天跑步以放鬆身心。' },
        { scene: '存錢', before: 'Wir sparen Geld, ', blank: 'um zu', after: ' reisen.', translation: '我們存錢為了去旅行。' },
      ],
      punchline: {
        target: 'Gleiches Subjekt → um ... zu + Infinitiv; verschiedenes Subjekt → damit.',
        native: '同主語用 um ... zu，換主語改用 damit。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german-grammar:110',
      word: 'würde + Infinitiv（Konjunktiv II）',
      languageId: 'german-grammar',
      tagline: 'würde = 打開平行假設世界，或替請求披上一層禮貌柔光',
      diagram: { presetId: 'grammar-try', caption: 'wäre / hätte / könnte（高頻動詞優先用原生虛擬形）' },
      formula: { parts: ['würde（第二位）', '動詞原形（句尾）'], result: '第二虛擬式（將會／想要）' },
      primitiveScene:
        '把現實的直白陳述輕輕退後一步：無論是假設「如果我有時間，我就會去」，還是客氣地說「我可以請教一下嗎」，würde 都是德語最萬用的虛擬式引擎。',
      explanation: {
        etymology: 'werden 的第二虛擬式形式（würde / würdest / würde / würden），構成標準分析型 Konjunktiv II。',
        contrast: {
          refWord: 'wäre / hätte',
          lead: '一般動詞用 würde + 原形；但 sein（wäre）、haben（hätte）與情態動詞（könnte/müsste）絕不套 würde，直接用原生虛擬形。',
          body: 'Ich würde gern nach München fahren.（禮貌願望）｜Wenn ich frei hätte, würde ich kochen.（非現實假設）。',
        },
        reminder: {
          lead: '標準德語中，wenn 條件從句與主句不要重複塞太多 würde，能用 wäre/hätte/könnte 就直接用。',
        },
      },
      clozeItems: [
        { scene: '願望', before: 'Ich ', blank: 'würde', after: ' gern ein Jahr in Berlin leben.', translation: '我很想在柏林住一年。' },
        { scene: '假設', before: 'An deiner Stelle ', blank: 'würde', after: ' ich das Angebot annehmen.', translation: '如果我是你，我會接受這個提議。' },
        { scene: '提問', before: 'Was ', blank: 'würde', after: ' ohne Strom passieren?', translation: '如果沒有電會發生什麼事？' },
      ],
      punchline: {
        target: '„würde + Infinitiv“ macht Bitten höflich und Wünsche denkbar.',
        native: 'würde 讓請求變溫和，也讓假設世界立體起來。',
      },
      source: 'builtin',
    },
    {
      wordId: 'german-grammar:122',
      word: 'trotz + Genitiv',
      languageId: 'german-grammar',
      tagline: 'trotz = 頂著阻力照樣往前走（名詞化讓步結構）',
      diagram: { presetId: 'turn', caption: 'obwohl（接完整讓步從句）' },
      formula: { parts: ['trotz', '第二格名詞片語（des / der）'], result: '儘管……（介系詞結構）' },
      primitiveScene:
        '大雨傾盆、時間緊迫，但這股阻力攔不住你——trotz 把整個「雖然……」的讓步條件濃縮成俐落的一組名詞片語。',
      explanation: {
        etymology: '源自名詞 Trotz（倔強、反抗），書面語嚴格支配第二格（Genitiv）：trotz des Regens、trotz der Kälte。',
        contrast: {
          refWord: 'obwohl',
          lead: '「trotz」是介系詞，後面接第二格名詞；「obwohl」是從屬連接詞，後面接含動詞的完整從句。',
          body: 'Trotz des Regens gehen wir spazieren. ↔ Obwohl es regnet, gehen wir spazieren.',
        },
        reminder: {
          lead: 'TestDaF 與 B2–C1 寫作高頻考點：把 obwohl 從句名詞化成 trotz + Genitiv 能立刻提升書面精煉度。',
        },
      },
      clozeItems: [
        { scene: '天氣', before: '', blank: 'trotz', after: ' des starken Regens gehen wir spazieren.', translation: '儘管下著大雨，我們還是去散步。' },
        { scene: '堅持', before: 'Er arbeitet ', blank: 'trotz', after: ' seiner Müdigkeit weiter.', translation: '儘管很疲倦，他仍繼續工作。' },
        { scene: '困難', before: 'Das Projekt gelang ', blank: 'trotz', after: ' aller Probleme.', translation: '儘管困難重重，這個專案依然成功了。' },
      ],
      punchline: {
        target: '„trotz + Genitiv“ verdichtet einen ganzen obwohl-Satz in eine Nominalphrase.',
        native: 'trotz + 第二格，把整句 obwohl 讓步從句濃縮成精煉書面語。',
      },
      source: 'builtin',
    },
  ],
  'spanish-grammar': [
    {
      wordId: 'spanish-grammar:0',
      word: 'ser vs. estar（本質 vs. 狀態）',
      languageId: 'spanish-grammar',
      tagline: 'ser 畫「身分標籤」，estar 拍「當下快照與座標」',
      diagram: { presetId: 'grammar-state', caption: '同一形容詞配 ser / estar 會徹底變義' },
      formula: { parts: ['ser（本質／身分／時間）', 'estar（位置／狀態／進行式）'], result: '西語雙「是」系統' },
      primitiveScene:
        '看一個人或一座城市：寫在身分證上的本質屬性（高矮、國籍、職業）交給 ser；拍一張此刻的快照（在這裡、累了、開著門、正在下雨）交給 estar。',
      explanation: {
        etymology: 'ser 源自拉丁語 esse / sedēre（存在／坐定）；estar 源自 stāre（站立於某處／處於某狀態）。',
        contrast: {
          refWord: '形容詞變義',
          lead: 'ser listo（聰明）vs. estar listo（準備好）；ser aburrido（無聊的人／事）vs. estar aburrido（感到無聊）。',
          body: '注意唯一常考例外：活動／派對「舉辦地點」用 ser（La fiesta es en mi casa），實體「地理位置」一律用 estar（Madrid está en España）。',
        },
        reminder: {
          lead: '凡是現在進行式（estar + gerundio）與結果狀態（está cerrado 關著的）一律用 estar。',
        },
      },
      clozeItems: [
        { scene: '對比', before: 'En español hay que distinguir ', blank: 'ser estar', after: ' según esencia o estado.', translation: '在西語中須依本質或狀態區分 ser 與 estar。' },
        { scene: '身分', before: 'Para profesión y nacionalidad usamos ', blank: 'ser', after: '.', translation: '表達職業與國籍時使用 ser。' },
        { scene: '位置', before: 'Para ubicación y estado actual usamos ', blank: 'estar', after: '.', translation: '表達地理位置與當下狀態時使用 estar。' },
      ],
      punchline: {
        target: 'Ser define qué es algo; estar muestra dónde y cómo está ahora.',
        native: 'ser 定義它是什麼，estar 拍下它此刻在哪裡、怎麼樣。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish-grammar:56',
      word: 'acabar de + Infinitivo',
      languageId: 'spanish-grammar',
      tagline: 'acabar de = 動作的尾音「才剛剛落地」',
      diagram: { presetId: 'break', caption: '只用現在式或過去未完成式（絕不用簡單過去式）' },
      formula: { parts: ['acabar（現在／未完）', 'de + 原形動詞'], result: '剛剛才做完……' },
      primitiveScene:
        '門剛關上、咖啡剛泡好、人剛踏進家門——事情的餘溫還在空氣裡，西語不靠副詞堆砌，直接用 acabar de + 原形動詞一錘定音。',
      explanation: {
        etymology: 'acabar 原義為「結束、完成」，加上 de + 原形形成西班牙語最高頻的完成體貌動詞短語（Perífrasis）。',
        contrast: {
          refWord: 'acabar（單獨用）',
          lead: 'acabar de + 原形表示「剛做完（have just done）」；單獨用 acabar 才表「結束（to finish）」。',
          body: 'Acabo de llegar.（我剛到）｜Acababa de salir cuando llamaste.（你打來時我剛出門）。',
        },
        reminder: {
          lead: '表「剛剛」時，acabar 僅用現在式（acabo de）或過去未完成式（acababa de），不可誤用簡單過去式 acabé de。',
        },
      },
      clozeItems: [
        { scene: '剛抵達', before: 'No te preocupes, ', blank: 'acabar de', after: ' → Acabo de llegar.', translation: '別擔心，我剛剛才到。' },
        { scene: '消息', before: 'El patrón para "have just done" es ', blank: 'acabar de', after: ' + infinitivo.', translation: '表達「剛剛做完」的句型是 acabar de + 原形。' },
        { scene: '閱讀', before: 'Ella usa ', blank: 'acabar de', after: ' para decir que recién terminó el libro.', translation: '她用 acabar de 表示剛看完那本書。' },
      ],
      punchline: {
        target: '„Acabar de + infinitivo“ captura el instante exacto justo después de la acción.',
        native: 'acabar de 鎖住動作才剛結束、餘溫尚存的那一瞬間。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish-grammar:107',
      word: 'ojalá (que) + Subjuntivo',
      languageId: 'spanish-grammar',
      tagline: 'ojalá = 雙手合十許願，百分之百啟動虛擬式',
      diagram: { presetId: 'grammar-try', caption: '接現在虛擬式（有可能）vs. 過去虛擬式（難實現／反事實）' },
      formula: { parts: ['ojalá (que)', 'Subjuntivo（虛擬式）'], result: '但願……／真希望……' },
      primitiveScene:
        '抬頭許下一個還沒發生的願望：「真希望明天別下雨」「但願我有更多時間」——語氣完全落在主觀願望而非客觀事實，因此後面永遠只接虛擬式。',
      explanation: {
        etymology: '源自阿拉伯語 in shāʾ Allāh（若真主願意），在安達盧斯時期融入西班牙語，成為最具辨識度的虛擬式標記。',
        contrast: {
          refWord: 'espero que',
          lead: 'ojalá 本身就是感嘆副詞，不需主語變位，後面的 que 可加可不加；espero que 則須隨主語變位且不可省略 que。',
          body: 'Ojalá llueva mañana.（可能實現，現在虛擬式）｜Ojalá tuviera más tiempo.（反事實遺憾，過去未完成虛擬式）。',
        },
        reminder: {
          lead: 'ojalá 永遠不會接陳述式（Indicativo），且重音落在最後音節 á 上。',
        },
      },
      clozeItems: [
        { scene: '祝願', before: '', blank: 'ojalá', after: ' tengas mucha suerte en el examen.', translation: '祝你考試非常順利。' },
        { scene: '天氣', before: '', blank: 'ojalá', after: ' no llueva este fin de semana.', translation: '但願這個週末別下雨。' },
        { scene: '遺憾', before: '', blank: 'ojalá', after: ' hubiera sabido eso antes.', translation: '要是我早點知道那件事就好了。' },
      ],
      punchline: {
        target: 'Detrás de „ojalá“ siempre vive el subjuntivo: nunca un hecho, siempre un deseo.',
        native: 'ojalá 後面永遠住著虛擬式——因為它說的是願望，不是事實。',
      },
      source: 'builtin',
    },
    {
      wordId: 'spanish-grammar:120',
      word: 'por vs. para（原因 vs. 目的）',
      languageId: 'spanish-grammar',
      tagline: 'por 看背後的推力與路徑，para 看前方的終點與對象',
      diagram: { presetId: 'go', caption: '一組方向相反的因果／目的箭頭' },
      formula: { parts: ['por（起因／交換／經過）', 'para（目的／對象／期限）'], result: '西語雙介系詞核心軸' },
      primitiveScene:
        '想像你站在一條時間與空間的軸線上：回頭看「為什麼做、經過哪裡、花多少錢換的」用 por；抬頭望向前方「為了達成什麼、要交給誰、幾點前截止」用 para。',
      explanation: {
        etymology: '拉丁語 per（經過）與 pro（為了）合併演化成 por，而 pro + ad 演化成指向終點的 para。',
        contrast: {
          refWord: '同一動詞換介詞',
          lead: 'Trabajo por mi familia（因為家人／為了支撐家計，起因）；Este regalo es para mi familia（給家人的，收件對象）。',
          body: 'Gracias por tu ayuda（因幫助致謝）｜Estudio para aprobar（為通過而讀）｜Para el lunes（週一前截止）。',
        },
        reminder: {
          lead: '問「為什麼（起因）」選 por；問「為了什麼目的／給誰／何時截止」選 para。',
        },
      },
      clozeItems: [
        { scene: '辨析', before: 'La pareja clave de causa y finalidad es ', blank: 'por para', after: '.', translation: '表達原因與目的的核心介系詞對是 por 與 para。' },
        { scene: '致謝', before: 'Muchas gracias ', blank: 'por', after: ' tu paciencia.', translation: '非常感謝你的耐心。' },
        { scene: '期限', before: 'Necesito el informe ', blank: 'para', after: ' mañana.', translation: '我明天前需要這份報告。' },
      ],
      punchline: {
        target: 'Por mira hacia atrás al motivo y al camino; para apunta hacia adelante a la meta.',
        native: 'por 往回看起因與路徑，para 往前指目標、對象與期限。',
      },
      source: 'builtin',
    },
  ],
  poetry: [
    {
      wordId: 'poetry:0',
      word: '床前明月光，疑是地上霜。',
      languageId: 'poetry',
      tagline: '靜夜思 = 以寒霜錯覺寫月色，以一仰一俯收盡客愁',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="248" cy="30" r="15" stroke="var(--brand, #c9381f)" stroke-width="2"/><line x1="234" y1="44" x2="112" y2="92" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><line x1="242" y1="50" x2="156" y2="92" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><rect x="44" y="66" width="60" height="26" rx="3" stroke="currentColor" stroke-width="1.8"/><line x1="26" y1="92" x2="294" y2="92" stroke="currentColor" stroke-width="1.6"/><line x1="110" y1="98" x2="188" y2="98" stroke="var(--brand, #c9381f)" stroke-width="2" stroke-dasharray="6 4"/></svg>',
        caption: '明月斜照地面 → 銀白如霜 → 仰望與低頭之間湧起鄉愁',
      },
      formula: { parts: ['銀白月色', '半醒寒意'], result: '疑是地上霜' },
      primitiveScene:
        '秋夜客舍裡半夢半醒，一道冷白光線斜斜落在地磚上。人在微涼恍惚中誤以為結了早霜，循光抬頭見圓月，旋即垂目想起遙遠家園。',
      explanation: {
        etymology: '唐代李白五言絕句，押下平七陽韻（光、霜、鄉）。全詩二十字全用極日常口語，不見半點生僻字，卻能穿透千年。',
        contrast: {
          refWord: '「疑是」vs.「宛如」',
          lead: '「疑是」寫的是剎那間未經思考的真實錯覺，比純粹修辭的「宛如」更貼近深夜獨醒的孤清體感。',
          body: '上聯由視覺（明月光）瞬間轉入觸覺與溫度（地上霜），下聯「舉頭」「低頭」用兩個極小動作完成由外景入內心的情緒大轉折。',
        },
        reminder: {
          lead: '「床」一說為井欄，一說為胡床／臥榻；無論何解，重點都在「獨處清冷之夜」。',
        },
      },
      clozeItems: [
        { scene: '錯覺起筆', before: '床前明月光，', blank: '疑是地上霜', after: '。', translation: '床前灑落皎潔月光，恍惚間彷彿地上結了寒霜。' },
        { scene: '仰觀外景', before: '', blank: '舉頭望明月', after: '，低頭思故鄉。', translation: '抬頭凝望天邊明月，低頭思念遙遠故鄉。' },
        { scene: '歸束鄉心', before: '舉頭望明月，', blank: '低頭思故鄉', after: '。', translation: '低垂雙眼之際，滿腔思鄉之情自然湧現。' },
      ],
      punchline: {
        target: '床前明月光，疑是地上霜；舉頭望明月，低頭思故鄉。',
        native: '不寫一字「苦」與「冷」，只憑一片似霜月光，就讓千年旅人同感秋夜孤寒。',
      },
      source: 'builtin',
    },
    {
      wordId: 'poetry:4',
      word: '白日依山盡，黃河入海流。',
      languageId: 'poetry',
      tagline: '登鸛雀樓 = 視覺向天際展開，格局向上一層推進',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M24 94 L82 44 L132 76 L176 48 L224 94" stroke="currentColor" stroke-width="1.8"/><circle cx="110" cy="48" r="12" stroke="var(--brand, #c9381f)" stroke-width="2"/><path d="M180 94 Q230 78 296 92" stroke="currentColor" stroke-width="1.8"/><path d="M242 54 L276 54 L276 28 L259 16 L242 28 Z" stroke="currentColor" stroke-width="1.6"/><path d="M259 46 L259 24" stroke="var(--brand, #c9381f)" stroke-width="1.8"/></svg>',
        caption: '前兩句水平拉開山河天地，後兩句垂直拔高一層樓臺',
      },
      formula: { parts: ['水平極目（山盡・海流）', '垂直登高（更上一層）'], result: '盛唐進取氣象' },
      primitiveScene:
        '站在蒲州黃河東岸的鸛雀樓上：西邊紅日正貼著群山輪廓緩緩沒入，腳下黃河則一路奔湧向東大海；視線到了盡頭，腳步便自然想再往上一層。',
      explanation: {
        etymology: '盛唐王之渙五言絕句，通篇四句皆對仗（白日對黃河、依山盡對入海流、欲窮對更上、千里目對一層樓），氣度宏大。',
        contrast: {
          refWord: '「依山盡」vs.「入海流」',
          lead: '一靜一動、一西一東、一收一放——二十字裡裝進了整個中原大地的地理座標。',
          body: '「窮」不是貧窮，而是動詞「極盡、望到盡頭」；因為實景寫得極闊，後二句說理才毫無說教感。',
        },
        reminder: {
          lead: '押下平十一尤韻（流、樓）；前聯平仄「仄仄平平仄，平平仄仄平」是最標準的五言音律示範。',
        },
      },
      clozeItems: [
        { scene: '落日西沉', before: '', blank: '白日依山盡', after: '，黃河入海流。', translation: '夕陽依傍群山緩緩西沉。' },
        { scene: '大河奔海', before: '白日依山盡，', blank: '黃河入海流', after: '。', translation: '滔滔黃河奔流向東注入大海。' },
        { scene: '境界昇華', before: '欲窮千里目，', blank: '更上一層樓', after: '。', translation: '想看得更遠，就再登上一層高樓。' },
      ],
      punchline: {
        target: '欲窮千里目，更上一層樓。',
        native: '前兩句打開天地視野，後兩句把登樓動作昇華為永不止步的格局。',
      },
      source: 'builtin',
    },
    {
      wordId: 'poetry:7',
      word: '孤舟簑笠翁，獨釣寒江雪。',
      languageId: 'poetry',
      tagline: '江雪 = 極大空白留白裡，一筆孤高不群的寒江墨點',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M22 92 Q90 86 160 92 T298 90" stroke="currentColor" stroke-width="1.5"/><path d="M114 86 L206 86 L192 96 L128 96 Z" stroke="currentColor" stroke-width="1.8"/><path d="M148 64 L162 54 L176 64 Z" stroke="var(--brand, #c9381f)" stroke-width="1.8"/><line x1="162" y1="64" x2="162" y2="86" stroke="currentColor" stroke-width="1.8"/><path d="M174 72 Q204 54 222 88" stroke="var(--brand, #c9381f)" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="72" cy="30" r="2" fill="currentColor"/><circle cx="242" cy="28" r="2" fill="currentColor"/><circle cx="116" cy="22" r="2" fill="currentColor"/></svg>',
        caption: '千山萬徑皆空（外框留白）→ 鏡頭驟縮至孤舟釣翁一點',
      },
      formula: { parts: ['千山萬徑（極大冰封）', '孤舟獨釣（極小定點）'], result: '孤高不屈風骨' },
      primitiveScene:
        '大雪封住無數山頭與小徑，飛鳥絕跡、行人斷絕。整張宣紙白茫茫一片，唯獨江心浮著一葉小舟，披簑戴笠的老翁正靜靜垂線釣雪。',
      explanation: {
        etymology: '唐代柳宗元貶居永州所作，押短促剛勁的入聲九屑韻（絕、滅、雪）。更巧的是四句首字暗藏「千萬孤獨」四字！',
        contrast: {
          refWord: '「釣魚」vs.「釣雪」',
          lead: '天寒江凍原無魚可釣，偏寫「獨釣寒江雪」——釣的不是魚，而是一份不向世俗低頭的孤清心志。',
          body: '前兩句「千山」「萬徑」把空間推到極大，後兩句「孤舟」「獨釣」將焦點縮到極小，形成極具張力的國畫留白構圖。',
        },
        reminder: {
          lead: '「簑」讀 suō（草編雨衣），與「蓑」通；打字時輸入「蓑」或「簑」皆可過關。',
        },
      },
      clozeItems: [
        { scene: '冰封留白', before: '千山鳥飛絕，', blank: '萬徑人蹤滅', after: '。', translation: '群山飛鳥絕跡，萬條小徑也無人蹤。' },
        { scene: '江心孤影', before: '', blank: '孤舟簑笠翁', after: '，獨釣寒江雪。', translation: '一葉孤舟上披簑戴笠的老翁。' },
        { scene: '點題風骨', before: '孤舟簑笠翁，', blank: '獨釣寒江雪', after: '。', translation: '獨自在嚴寒江面上垂釣滿江飛雪。' },
      ],
      punchline: {
        target: '千山鳥飛絕，萬徑人蹤滅；孤舟簑笠翁，獨釣寒江雪。',
        native: '首字暗藏「千萬孤獨」，以極致寂靜的留白映照絕不妥協的骨氣。',
      },
      source: 'builtin',
    },
    {
      wordId: 'poetry:93',
      word: '但願人長久，千里共嬋娟。',
      languageId: 'poetry',
      tagline: '水調歌頭 = 從出世凌空回落人間，用一輪共月縫合千里相思',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="160" cy="34" r="16" stroke="var(--brand, #c9381f)" stroke-width="2"/><line x1="146" y1="48" x2="66" y2="94" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><line x1="174" y1="48" x2="254" y2="94" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><circle cx="62" cy="96" r="4" fill="currentColor"/><circle cx="258" cy="96" r="4" fill="currentColor"/><path d="M72 96 Q160 76 248 96" stroke="var(--brand, #c9381f)" stroke-width="1.6"/></svg>',
        caption: '天上一輪嬋娟，同時照亮千里之外兩端的思念',
      },
      formula: { parts: ['千里相隔（空間阻絕）', '共賞一月（心靈相通）'], result: '豁達祝願' },
      primitiveScene:
        '中秋夜蘇軾在密州望月思念七年未見的弟弟蘇轍：先想乘風飛上月宮，轉念覺得高處孤寒不如留在人間；最後釋懷，只要兩端平安長久，抬頭便共享同一輪明月。',
      explanation: {
        etymology: '北宋蘇軾熙寧九年中秋作，「嬋娟」原指姿態美好，唐宋以來常借代明月（如孟郊「嬋娟江上月」）。',
        contrast: {
          refWord: '「怨別離」vs.「共嬋娟」',
          lead: '多數懷人詞停留在「月圓人不圓」的遺憾，東坡卻把悲歡離合比作陰晴圓缺，用寬廣胸懷將苦愁化為祝福。',
          body: '上句「人有悲歡離合，月有陰晴圓缺」以自然常理自我寬解，下句「但願人長久，千里共嬋娟」瞬間拉出全詞最溫暖的高光。',
        },
        reminder: {
          lead: '「嬋娟」讀 chán juān，切記「嬋」為翹舌音 chán。',
        },
      },
      clozeItems: [
        { scene: '把酒問天', before: '明月幾時有，', blank: '把酒問青天', after: '。', translation: '端起酒杯向青天發問明月何時誕生。' },
        { scene: '人生常理', before: '人有悲歡離合，', blank: '月有陰晴圓缺', after: '，此事古難全。', translation: '月有陰晴圓缺，世事自古難兩全。' },
        { scene: '千古祝願', before: '但願人長久，', blank: '千里共嬋娟', after: '。', translation: '願彼此長久平安，千里之外共享明月。' },
      ],
      punchline: {
        target: '但願人長久，千里共嬋娟。',
        native: '距離拆散了團聚，卻拆不散抬頭共享同一輪月光的心意。',
      },
      source: 'builtin',
    },
    {
      wordId: 'poetry:110',
      word: '眾裡尋他千百度，驀然回首，那人卻在，燈火闌珊處。',
      languageId: 'poetry',
      tagline: '青玉案・元夕 = 萬燈熱鬧作陪襯，回眸冷清處見真我',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="62" cy="48" r="10" stroke="currentColor" stroke-width="1.5"/><circle cx="94" cy="40" r="12" stroke="currentColor" stroke-width="1.5"/><circle cx="128" cy="50" r="10" stroke="currentColor" stroke-width="1.5"/><circle cx="80" cy="70" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M148 60 Q188 30 226 58" stroke="currentColor" stroke-width="1.6" stroke-dasharray="4 4"/><circle cx="252" cy="64" r="13" stroke="var(--brand, #c9381f)" stroke-width="2.2"/><circle cx="252" cy="64" r="3.5" fill="var(--brand, #c9381f)"/></svg>',
        caption: '左側繁華燈海千樹 → 一記回頭 → 右側稀疏處獨亮一燈',
      },
      formula: { parts: ['繁華萬燈（反襯）', '驀然回首（頓悟）'], result: '燈火闌珊處' },
      primitiveScene:
        '元宵夜臨安街頭花燈如晝、車馬喧騰，你在萬千人潮中苦尋千百遍都撲空；就在燈會將散、忽然轉身回望冷清角落的那一秒，那人正安靜站在微弱燈火下。',
      explanation: {
        etymology: '南宋辛棄疾作。清末學者王國維在《人間詞話》中引此句為古今成大事業、大學問者必經的第三重「豁然頓悟」境界。',
        contrast: {
          refWord: '「花千樹」vs.「燈火闌珊」',
          lead: '前面鋪陳八句極致璀璨，全為了最後一句「燈火闌珊」的反差蓄勢——不隨波逐流者，自然不在最喧囂處。',
          body: '「驀然」寫不經意間的頓悟瞬間；「闌珊」意為稀疏暗淡，既寫實景燈火將殘，亦象徵詞人自守孤高的節操。',
        },
        reminder: {
          lead: '「驀然」讀 mò rán（突然），切勿誤讀作 mù rán。',
        },
      },
      clozeItems: [
        { scene: '元宵盛景', before: '東風夜放花千樹，更吹落、', blank: '星如雨', after: '。', translation: '春風彷彿吹開千樹花燈，又吹落滿天如星雨般的焰火。' },
        { scene: '苦尋頓悟', before: '眾裡尋他千百度，', blank: '驀然回首', after: '，那人卻在，燈火闌珊處。', translation: '在人群中尋找千百遍後忽然回頭。' },
        { scene: '冷清真境', before: '那人卻在，', blank: '燈火闌珊處', after: '。', translation: '她正靜靜立在燈火稀疏暗淡的角落。' },
      ],
      punchline: {
        target: '眾裡尋他千百度，驀然回首，那人卻在，燈火闌珊處。',
        native: '真正值得守候的人與答案，往往不在最喧鬧的燈海中央，而在安靜的轉身處。',
      },
      source: 'builtin',
    },
    {
      wordId: 'poetry:136',
      word: '知否，知否？應是綠肥紅瘦。',
      languageId: 'poetry',
      tagline: '如夢令 = 以「肥」「瘦」二字賦予草木體態，四字寫盡惜春',
      diagram: {
        svg: '<svg viewBox="0 0 320 120" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M52 94 Q102 68 144 42" stroke="currentColor" stroke-width="1.8"/><ellipse cx="106" cy="52" rx="26" ry="13" transform="rotate(-20 106 52)" stroke="currentColor" stroke-width="1.9"/><ellipse cx="128" cy="76" rx="22" ry="11" transform="rotate(14 128 76)" stroke="currentColor" stroke-width="1.8"/><path d="M214 48 Q228 38 232 54 Q218 62 214 48 Z" stroke="var(--brand, #c9381f)" stroke-width="2"/><path d="M242 78 Q254 70 256 84 Q244 90 242 78 Z" stroke="var(--brand, #c9381f)" stroke-width="1.8" stroke-dasharray="3 2"/></svg>',
        caption: '左：雨後飽滿舒展之綠葉（綠肥）｜右：風後零落稀薄之殘花（紅瘦）',
      },
      formula: { parts: ['綠（葉）＋肥（茂盛）', '紅（花）＋瘦（凋零）'], result: '四字定格暮春畫面' },
      primitiveScene:
        '春夜一場急風細雨後，晨起問捲簾侍女海棠花如何，侍女漫不經心說「還跟昨天一樣」；女詞人連聲追問「你知道嗎？經過風雨，早就該是綠葉豐滿、紅花凋零了！」',
      explanation: {
        etymology: '北宋李清照青年成名之作，僅三十三字卻藏著完整的問答戲劇張力，憑「綠肥紅瘦」四字轟動汴京詞壇。',
        contrast: {
          refWord: '「海棠依舊」vs.「綠肥紅瘦」',
          lead: '侍女眼裡是粗枝大葉的「依舊」，詞人心裡卻是一片花瓣都放不下的細膩惜春——兩句對照立見神韻。',
          body: '以色彩字「綠」「紅」借代葉與花，再以形容體態的「肥」「瘦」擬人化，凝縮度與畫面感雙雙封神。',
        },
        reminder: {
          lead: '「雨疏風驟」的「疏」指雨點稀疏、「驟」指風勢急猛，正因為風大才把紅花吹「瘦」。',
        },
      },
      clozeItems: [
        { scene: '春夜風雨', before: '昨夜', blank: '雨疏風驟', after: '，濃睡不消殘酒。', translation: '昨夜雨疏風急，沉睡仍未消去殘酒。' },
        { scene: '對話張力', before: '試問捲簾人，卻道', blank: '海棠依舊', after: '。', translation: '問捲簾侍女，她卻回答海棠花依舊。' },
        { scene: '千古煉字', before: '知否，知否？應是', blank: '綠肥紅瘦', after: '。', translation: '你知道嗎？現在應當是綠葉繁茂、紅花稀疏了。' },
      ],
      punchline: {
        target: '知否，知否？應是綠肥紅瘦。',
        native: '四個字同時完成了借代、對仗、色彩對比與惜春深情，是宋詞煉字的最高示範。',
      },
      source: 'builtin',
    },
  ],
}
