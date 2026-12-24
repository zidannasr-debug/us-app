// Texts in Arabic and English
const STR = {
  ar: {
    appName: 'Us', welcome: 'أهلاً بيك في عالمكم الصغير', email: 'الإيميل', password: 'الباسورد', login: 'دخول', signup: 'حساب جديد',
    haveAcc: 'عندي حساب', noAcc: 'أول مرة؟ اعمل حساب', yourName: 'اسمك', save: 'حفظ', cancel: 'إلغاء', done: 'تم', delete: 'مسح', edit: 'تعديل',
    home: 'الرئيسية', chat: 'الشات', calls: 'المكالمات', memories: 'الذكريات', more: 'المزيد', games: 'الألعاب',
    online: 'أونلاين', typing: '{p} بيكتب…', typing_f: '{p} بتكتب…', lastSeen: 'آخر ظهور', typeMsg: 'اكتب رسالة…', reply: 'رد', react: 'ريأكشن', pin: 'تثبيت', unpin: 'إلغاء التثبيت',
    copy: 'نسخ', deleted: 'الرسالة اتمسحت', photo: 'صورة', voice: 'فويس', search: 'بحث في الرسايل', pinned: 'رسايل مثبّتة', noResults: 'مفيش نتايج',
    missYou: 'وحشتيني ❤️', missYou_f: 'وحشتني ❤️', missYouSent: 'وصلتها ❤️', recording: 'بيسجّل… اضغط تاني للإرسال',
    audioCall: 'مكالمة صوت', videoCall: 'مكالمة فيديو', sleepCall: 'نوم مع بعض', incoming: 'مكالمة واردة', calling: 'بيرن…', connecting: 'بيوصّل…',
    accept: 'رد', decline: 'رفض', hangup: 'إنهاء', mute: 'كتم', camera: 'الكاميرا', flip: 'تبديل', speaker: 'السماعة', missed: 'فايتة', declinedCall: 'مرفوضة',
    totalTalk: 'اتكلمتوا الشهر ده', hours: 'ساعة', minutes: 'دقيقة', days: 'يوم', callLog: 'سجل المكالمات', noCalls: 'لسه مفيش مكالمات',
    sleepHint: 'الشاشة هتفضل غامقة والمكالمة شغالة. المس الشاشة علشان تظهر الزراير.', callFailed: 'المكالمة ما وصلتش. جرّب تاني أو اتأكد من النت.',
    untilMeet: 'لحد ما نتقابل', untilWedding: 'لحد الفرح', together: 'بقالنا مع بعض', setDate: 'حدّد التاريخ', meetDate: 'ميعاد المقابلة', weddingDate: 'ميعاد الفرح', sinceDate: 'من إمتى مع بعض',
    addMemory: 'ذكرى جديدة', title: 'العنوان', note: 'كلمتين', date: 'التاريخ', choosePhoto: 'اختار صورة', noMemories: 'لسه مفيش ذكريات. ضيف أول واحدة 💫',
    star: 'نجمتنا', starWhere: 'فين نجمتنا دلوقتي؟', starTap: 'ارفع الموبايل للسما واضغط هنا', starBelow: 'النجمة تحت الأفق دلوقتي من مكانك', starUp: 'النجمة فوق الأفق', starSet: 'حدّد مدينتك الأول من البروفايل',
    starPoint: 'لفّ الموبايل لحد ما السهم يبقى لفوق', starFound: 'هي هنا ✨', alt: 'الارتفاع', az: 'الاتجاه',
    moon: 'القمر بتاعنا', lookMoon: 'أنا ببص للقمر دلوقتي 🌙', moonTogether: 'بصّيتوا للقمر في نفس الوقت ✨', moonWait: 'اتبعتت 🌙 لو بصّيتوا الاتنين في خلال 10 دقايق هتنوّروا مع بعض',
    distance: 'المسافة بينا', km: 'كم', chooseCity: 'اختار مدينتك',
    letters: 'افتحيني لما…', newLetter: 'جواب جديد', openWhen: 'افتحه لما…', letterBody: 'اكتب الجواب', open: 'افتح', opened: 'اتفتح', fromMe: 'مني', forYou: 'ليك',
    dreams: 'أحلامنا مع بعض', addDream: 'حلم جديد…', dreamsDone: 'اتحقق',
    touch: 'لمسة مع بعض', touchHint: 'حط صباعك على الشاشة. لما صوابعكم تتقابل هتنوّر ✨', touchWait: 'في انتظار لمسة {p}…', touchMet: 'اتقابلنا ✨',
    profile: 'البروفايل', settings: 'الإعدادات', punch: 'زعلان منك', anger: 'زعلي', punchHint: 'اضرب براحتك 👊', calmNow: 'خلاص هديت؟', sendUpset: 'ابعتله إني زعلان علشان يصالحني', sendUpset_f: 'ابعتلها إني زعلان علشان تصالحني', justCalm: 'لا، هديت خلاص', upsetMsg: 'أنا زعلان منك 😤 صالحني', upsetMsg_me_f: 'أنا زعلانة منك 😤 صالحني', makeUp: 'صالحني 🤍', makeUpDone: 'اتصالحنا 🤗', hugFrom: 'بيصالحك وبيحضنك 🤗', hugFrom_f: 'بتصالحك وبتحضنك 🤗', hugBack: 'حضنتك ❤️', hugRefuse: 'لسه زعلان 😤', hugRefuse_f: 'لسه زعلانة 😤', hugRefused: 'رفضت الصلح… بس هيوصله إنك لسه زعلان', hugRefused_f: 'رفضتي الصلح… بس هيوصله إنك لسه زعلانة', stillUpset: 'لسه زعلان منك 😤 صالحني تاني', stillUpset_f: 'لسه زعلانة منك 😤 صالحني تاني', ouchVoice: 'صوتك لما تتضرب', ouchVoice_f: 'صوتك لما تتضربي', ouchHelp: 'سجّل كذا صوت قصير زي "آه" و"آي" و"يا لهوي". لما يتضرب مجسمك هيطلع صوتك انت.', ouchHelp_f: 'سجّلي كذا صوت قصير زي "آه" و"آي" و"يا لهوي". لما يتضرب مجسمك هيطلع صوتك انتي.', ouchOne: 'صوت', ouchRec: 'اضغط وسجّل', drawTogether: 'رسم مع بعض', uno: 'أونو', unoYourTurn: 'دورك، العب كارت', unoMustDraw: 'مفيش كارت ينفع… اسحب من الكومة', unoDrewPlay: 'الكارت ده ينفع، العبه أو عدّي', unoPass: 'عدّي', unoCall: 'أونو!', unoCatch: 'مسكته! ⚠️', unoCatch_f: 'مسكتها! ⚠️', unoCaught: 'اتمسكت! +٢', unoCaughtThem: 'مسكته! +٢ 😈', unoCaughtThem_f: 'مسكتها! +٢ 😈', unoPick: 'اختار اللون', inviteSent: 'اتبعتت الدعوة ✓', inviteMsg: 'عايز يلعب معاكي', inviteMsg_f: 'عايزة تلعب معاك', inviteHere: 'مستنيك هنا 🎮', letsGo: 'يلا', ludo: 'لودو', yourRoll: 'دورك، ارمي الزهر 🎲', theirRoll: 'دور {p}…', pickToken: 'اختار حجر تحركه', noMove: 'مفيش حركة… الدور راح', sixAgain: '٦! العب تاني', threeSixes: 'تلات ستات ورا بعض… الدور راح', captured: 'أكلت حجر 😈 العب تاني', gotCaptured: '{p} أكل حجرك 😤', gotCaptured_f: '{p} أكلت حجرك 😤', tokenHome: 'حجر وصل البيت ⭐ العب تاني', theirHome: 'حجر لـ {p} وصل البيت', makeUpIcon: 'صالحني', makeUpTitle: 'صالحه 🤍', makeUpTitle_f: 'صالحها 🤍', makeUpHelp: 'هيوصله حضن من مجسمك مع كلامك', makeUpHelp_f: 'هيوصلها حضن من مجسمك مع كلامك', mkRight: 'حقك عليا 🤍', mkSorry: 'أنا آسف، ما تزعلش مني', mkSorry_f: 'أنا آسف، ما تزعليش مني', mkSorry_me_f: 'أنا آسفة، ما تزعلش مني', mkDont: 'مقدرش على زعلك 🥺', mkLove: 'بحبك أكتر من أي حاجة ❤️', makeUpOwn: 'أو اكتب كلامك…', makeUpSend: 'ابعت الصلح', makeUpSent: 'وصل الصلح 🤍', freeDraw: 'رسم حر', guessMode: 'ارسم وخمّن', drawWord: 'ارسم:', guessHere: 'خمّن الكلمة…', guessHere_f: 'خمّن الكلمة…', letters: 'حروف', skip: 'مش عارف أرسمها', solvedMe: 'برافو! خمّنتها 🎉', solvedThem: '{p} خمّنها 🎉', solvedThem_f: '{p} خمّنتها 🎉', timeUp: 'الوقت خلص ⏰', theWordWas: 'الكلمة كانت', waitGuess: '{p} بيرسم… خمّن', waitGuess_f: '{p} بترسم… خمّن', guessHelp: 'واحد يرسم كلمة سرية والتاني يخمّنها في ٩٠ ثانية', startRound: 'ابدأ جولة', youGuess: 'انت اللي بتخمّن المرة دي 😉', startFirst: 'دوس "ابدأ جولة" الأول', clearAll: 'امسح الرسمة', saveMemory: 'احفظها في الذكريات', savedMemory: 'اتحفظت في الذكريات ✓', drawMemory: 'رسمة مع بعض 🎨', eraser: 'أستيكة', undo: 'رجوع', wrongGuess: 'لا مش هي 😅', ouchStop: 'وقّف', ouchMax: 'كفاية كده (٦ أصوات)', iAm: 'أنا', male: 'راجل', female: 'ست', nickname: 'اسم الدلع اللي تحب تشوفه لـ {p}', mood: 'مودي النهارده', avatar: 'صورتي', city: 'مدينتي', language: 'اللغة',
    wallpaper: 'خلفية الشات', removeWallpaper: 'شيل الخلفية', lock: 'قفل التطبيق بأرقام', setPin: 'اختار 4 أرقام', enterPin: 'ادخل الأرقام', wrongPin: 'غلط',
    notifications: 'الإشعارات', enableNotif: 'فعّل الإشعارات', notifOn: 'الإشعارات شغالة ✓', notifNeedHome: 'لازم تفتح التطبيق من الشاشة الرئيسية الأول',
    logout: 'خروج', timeHere: 'عندي', timeThere: 'عند {p}',
    xo: 'XO', rps: 'حجر ورقة مقص', daily: 'سؤال اليوم', quiz: 'تعرفني قد إيه؟', score: 'النتيجة', you: 'إنت', draw: 'تعادل', youWin: 'كسبت 🎉', youLose: 'خسرت 😅',
    yourTurn: 'دورك', theirTurn: 'دور {p}', newGame: 'لعبة جديدة', waitPartner: 'في انتظار {p}…', invite: 'ابعت دعوة لـ {p}',
    rock: 'حجر', paper: 'ورقة', scissors: 'مقص', choose: 'اختار', waitChoice: 'في انتظار اختيار {p}…',
    yourAnswer: 'إجابتك', send: 'إرسال', hiddenAnswer: 'جاوب الأول علشان تشوف إجابة {p} 🔒', notAnswered: 'لسه مفيش إجابة من {p}',
    askQuiz: 'اسأل سؤال عن نفسك', question: 'السؤال', option: 'اختيار', correctIs: 'اضغط على الإجابة الصح', guessIt: 'خمّن', correct: 'صح 🎉', wrong: 'غلط 😅',
    waitingGuess: 'في انتظار تخمين {p}', theAnswer: 'الإجابة', quizScore: 'عرفتني', of: 'من',
    installTitle: 'نزّل التطبيق على الموبايل', installSteps: 'في Safari: اضغط زرار المشاركة ⬆️ ثم "إضافة إلى الشاشة الرئيسية"، وافتح التطبيق من هناك.',
    offline: 'مفيش نت', loading: 'ثانية…', error: 'حصلت مشكلة', confirmDelete: 'متأكد إنك عايز تمسح؟',
  },
  en: {
    appName: 'Us', welcome: 'Welcome to your little world', email: 'Email', password: 'Password', login: 'Log in', signup: 'Sign up',
    haveAcc: 'I have an account', noAcc: 'First time? Sign up', yourName: 'Your name', save: 'Save', cancel: 'Cancel', done: 'Done', delete: 'Delete', edit: 'Edit',
    home: 'Home', chat: 'Chat', calls: 'Calls', memories: 'Memories', more: 'More', games: 'Games',
    online: 'online', typing: '{p} is typing…', lastSeen: 'last seen', typeMsg: 'Message…', reply: 'Reply', react: 'React', pin: 'Pin', unpin: 'Unpin',
    copy: 'Copy', deleted: 'Message deleted', photo: 'Photo', voice: 'Voice note', search: 'Search messages', pinned: 'Pinned', noResults: 'No results',
    missYou: 'I miss you ❤️', missYouSent: 'Sent ❤️', recording: 'Recording… tap again to send',
    audioCall: 'Voice call', videoCall: 'Video call', sleepCall: 'Sleep together', incoming: 'Incoming call', calling: 'Ringing…', connecting: 'Connecting…',
    accept: 'Answer', decline: 'Decline', hangup: 'End', mute: 'Mute', camera: 'Camera', flip: 'Flip', speaker: 'Speaker', missed: 'Missed', declinedCall: 'Declined',
    totalTalk: 'Talked this month', hours: 'h', minutes: 'min', days: 'days', callLog: 'Call log', noCalls: 'No calls yet',
    sleepHint: 'The screen stays dark and the call stays on. Touch the screen to show buttons.', callFailed: 'The call could not connect. Try again or check the internet.',
    untilMeet: 'Until we meet', untilWedding: 'Until the wedding', together: 'Together for', setDate: 'Set date', meetDate: 'Meeting date', weddingDate: 'Wedding date', sinceDate: 'Together since',
    addMemory: 'New memory', title: 'Title', note: 'A few words', date: 'Date', choosePhoto: 'Choose photo', noMemories: 'No memories yet. Add the first one 💫',
    star: 'Our star', starWhere: 'Where is our star now?', starTap: 'Hold your phone up to the sky and tap here', starBelow: 'The star is below the horizon from where you are', starUp: 'The star is above the horizon', starSet: 'Set your city in your profile first',
    starPoint: 'Turn the phone until the arrow points up', starFound: "It's right there ✨", alt: 'Altitude', az: 'Direction',
    moon: 'Our moon', lookMoon: "I'm looking at the moon now 🌙", moonTogether: 'You looked at the moon at the same time ✨', moonWait: 'Sent. If they look within 10 minutes you light up together',
    distance: 'Distance between us', km: 'km', chooseCity: 'Choose your city',
    letters: 'Open when…', newLetter: 'New letter', openWhen: 'Open when…', letterBody: 'Write the letter', open: 'Open', opened: 'Opened', fromMe: 'From me', forYou: 'For you',
    dreams: 'Our dreams', addDream: 'New dream…', dreamsDone: 'done',
    touch: 'Touch together', touchHint: 'Put your finger on the screen. When your fingers meet it glows ✨', touchWait: "Waiting for {p}'s touch…", touchMet: 'We met ✨',
    profile: 'Profile', settings: 'Settings', punch: 'Upset with you', anger: 'Anger', punchHint: 'Hit as much as you like 👊', calmNow: 'Feeling better?', sendUpset: 'Tell them I am upset so they make up with me', justCalm: 'No, I am calm now', upsetMsg: 'I am upset with you 😤 make it up to me', makeUp: 'Make up 🤍', makeUpDone: 'We made up 🤗', hugFrom: 'is making up with a hug 🤗', hugBack: 'Hug back ❤️', hugRefuse: 'Still upset 😤', hugRefused: 'Make-up refused… they will know you are still upset', stillUpset: 'Still upset with you 😤 try again', ouchVoice: 'Your voice when hit', ouchHelp: 'Record a few short sounds like "ouch" and "ow". When your figure is hit, your own voice plays.', ouchOne: 'Sound', ouchRec: 'Tap to record', drawTogether: 'Draw together', uno: 'UNO', unoYourTurn: 'Your turn, play a card', unoMustDraw: 'Nothing fits… draw from the deck', unoDrewPlay: 'That card fits: play it or pass', unoPass: 'Pass', unoCall: 'UNO!', unoCatch: 'Caught you! ⚠️', unoCaught: 'Caught! +2', unoCaughtThem: 'Caught! +2 😈', unoPick: 'Pick a colour', inviteSent: 'Invite sent ✓', inviteMsg: 'wants to play', inviteHere: 'Waiting for you here 🎮', letsGo: "Let's go", ludo: 'Ludo', yourRoll: 'Your turn, roll the dice 🎲', theirRoll: "{p}'s turn…", pickToken: 'Pick a token to move', noMove: 'No move… turn passes', sixAgain: 'A 6! Roll again', threeSixes: 'Three sixes in a row… turn passes', captured: 'You captured a token 😈 roll again', gotCaptured: '{p} captured your token 😤', tokenHome: 'A token reached home ⭐ roll again', theirHome: "{p}'s token reached home", makeUpIcon: 'Make up', makeUpTitle: 'Make up 🤍', makeUpHelp: 'They get a hug from your figure with your words', mkRight: 'I am sorry 🤍', mkSorry: 'Please don\'t be upset with me', mkSorry_me_f: 'Please don\'t be upset with me', mkDont: 'I can\'t stand you being upset 🥺', mkLove: 'I love you more than anything ❤️', makeUpOwn: 'Or write your own…', makeUpSend: 'Send the make-up', makeUpSent: 'Make-up sent 🤍', freeDraw: 'Free draw', guessMode: 'Draw & guess', drawWord: 'Draw:', guessHere: 'Guess the word…', letters: 'letters', skip: 'Skip', solvedMe: 'Yes! You got it 🎉', solvedThem: '{p} got it 🎉', timeUp: 'Time is up ⏰', theWordWas: 'The word was', waitGuess: '{p} is drawing… guess', guessHelp: 'One draws a secret word, the other guesses it in 90 seconds', startRound: 'Start a round', youGuess: 'You are guessing this time 😉', startFirst: 'Tap "Start a round" first', clearAll: 'Clear the drawing', saveMemory: 'Save to memories', savedMemory: 'Saved to memories ✓', drawMemory: 'Drawn together 🎨', eraser: 'Eraser', undo: 'Undo', wrongGuess: 'Not that 😅', ouchStop: 'Stop', ouchMax: 'That is enough (6 sounds)', iAm: 'I am', male: 'a man', female: 'a woman', nickname: 'Pet name you want to see for {p}', mood: "Today's mood", avatar: 'My photo', city: 'My city', language: 'Language',
    wallpaper: 'Chat wallpaper', removeWallpaper: 'Remove wallpaper', lock: 'Lock with a PIN', setPin: 'Choose 4 digits', enterPin: 'Enter PIN', wrongPin: 'Wrong',
    notifications: 'Notifications', enableNotif: 'Turn on notifications', notifOn: 'Notifications on ✓', notifNeedHome: 'Open the app from the Home Screen first',
    logout: 'Log out', timeHere: 'Here', timeThere: "{p}'s time",
    xo: 'Tic-tac-toe', rps: 'Rock paper scissors', daily: 'Question of the day', quiz: 'How well do you know me?', score: 'Score', you: 'You', draw: 'Draw', youWin: 'You win 🎉', youLose: 'You lose 😅',
    yourTurn: 'Your turn', theirTurn: "{p}'s turn", newGame: 'New game', waitPartner: 'Waiting for {p}…', invite: 'Invite {p}',
    rock: 'Rock', paper: 'Paper', scissors: 'Scissors', choose: 'Choose', waitChoice: 'Waiting for {p}…',
    yourAnswer: 'Your answer', send: 'Send', hiddenAnswer: "Answer first to see {p}'s 🔒", notAnswered: "{p} hasn't answered yet",
    askQuiz: 'Ask a question about yourself', question: 'Question', option: 'Option', correctIs: 'Tap the right answer', guessIt: 'Guess', correct: 'Right 🎉', wrong: 'Wrong 😅',
    waitingGuess: 'Waiting for {p} to guess', theAnswer: 'Answer', quizScore: 'Knew me', of: 'of',
    installTitle: 'Install the app', installSteps: 'In Safari: tap Share ⬆️ then "Add to Home Screen", and open the app from there.',
    offline: 'No internet', loading: 'One sec…', error: 'Something went wrong', confirmDelete: 'Delete this?',
  },
};

const DAILY_Q = {
  ar: ['أكتر حاجة بتفتكرها من أول مرة كلمنا بعض؟','لو هنسافر بكرة، تحب نروح فين؟','إيه الأكلة اللي نفسك نطبخها مع بعض؟','أكتر حاجة بتضحكك فيا؟','إيه الأغنية اللي بتفكرك بيا؟','لو عندك يوم كامل معايا، هتعمل فيه إيه؟','إيه الحاجة اللي عايز نعملها في أول سنة جواز؟','إيه أحلى هدية جاتلك في حياتك؟','إيه الحاجة اللي بتخاف منها ومحدش يعرفها؟','إيه أكتر صفة بتحبها فيا؟','لو هتوصفني في 3 كلمات؟','إيه أكتر ذكرى من طفولتك بتحبها؟','نفسك بيتنا يكون شكله إيه؟','إيه الفيلم اللي عايز نتفرج عليه مع بعض؟','لو كسبت مليون، أول حاجة هتعملها؟','إيه العادة اللي نفسك نعملها كل يوم مع بعض؟','إمتى حسيت إني فعلاً بحبك؟','إيه الحاجة اللي اتعلمتها مني؟','صباح ولا ليل؟ وليه؟','إيه البلد اللي نفسك نعيش فيها شوية؟','إيه أكتر أكلة جزائرية أو مصرية بتحبها؟','إيه الحاجة اللي بتخليك تهدى لما تتضايق؟','لو نقدر نرجع يوم واحد من اللي فات، تختار أنهي؟','إيه الحلم اللي نفسك أساعدك فيه؟','أحلى مكالمة بينا كانت إمتى؟','إيه اللقب اللي نفسك أناديك بيه؟','تحب الهدايا ولا المفاجآت ولا الكلام الحلو؟','إيه أكتر حاجة وحشاك فيا دلوقتي؟','لو هتكتبلي جواب، أول سطر هيكون إيه؟','إيه الحاجة الصغيرة اللي بتفرّحك جداً؟'],
  en: ['What do you remember most from our first talk?','If we travel tomorrow, where would you go?','What dish do you want us to cook together?','What makes you laugh most about me?','Which song reminds you of me?','If you had a whole day with me, what would we do?','What do you want us to do in our first year of marriage?','Best gift you ever got?','A fear nobody knows about?','What do you love most about me?','Describe me in 3 words.','Favourite childhood memory?','What should our home look like?','Which film should we watch together?','If you won a million, first thing you would do?','A habit you want us to share every day?','When did you really feel I love you?','Something you learned from me?','Morning or night person? Why?','A country you would like us to live in for a while?','Favourite Algerian or Egyptian dish?','What calms you down when you are upset?','If we could relive one day, which one?','A dream you want my help with?','When was our best call?','A pet name you want me to call you?','Gifts, surprises or sweet words?','What do you miss most about me right now?','First line of a letter you would write me?','A small thing that makes you very happy?'],
};

const CITIES = [
  ['القاهرة','Cairo',30.044,31.236],['الجيزة','Giza',30.013,31.208],['الإسكندرية','Alexandria',31.2,29.919],['مدينة السادات','Sadat City',30.37,30.52],['طنطا','Tanta',30.787,31.0],['المنصورة','Mansoura',31.04,31.38],['الزقازيق','Zagazig',30.587,31.502],['بورسعيد','Port Said',31.265,32.302],['الإسماعيلية','Ismailia',30.596,32.272],['السويس','Suez',29.966,32.55],['أسيوط','Asyut',27.18,31.183],['الأقصر','Luxor',25.687,32.639],['أسوان','Aswan',24.089,32.899],['الغردقة','Hurghada',27.257,33.811],['شرم الشيخ','Sharm El Sheikh',27.915,34.33],
  ['الجزائر العاصمة','Algiers',36.753,3.059],['وهران','Oran',35.697,-0.633],['قسنطينة','Constantine',36.365,6.615],['عنابة','Annaba',36.9,7.767],['البليدة','Blida',36.47,2.83],['باتنة','Batna',35.556,6.174],['سطيف','Setif',36.19,5.41],['تلمسان','Tlemcen',34.878,-1.315],['بجاية','Bejaia',36.75,5.084],['تيزي وزو','Tizi Ouzou',36.712,4.045],['بسكرة','Biskra',34.85,5.73],['ورقلة','Ouargla',31.95,5.33],['سكيكدة','Skikda',36.876,6.909],['جيجل','Jijel',36.82,5.766],['الشلف','Chlef',36.165,1.334],['مستغانم','Mostaganem',35.931,0.089],['غرداية','Ghardaia',32.49,3.67],
];

let LANG = localStorage.getItem('us_lang') || 'ar';
// t('typing') picks the female form when the partner is a woman, and fills {p} with the partner's name
function t(k) {
  const d = STR[LANG] || STR.ar;
  const pf = window.U && U.partner && U.partner.gender === 'f';
  let s = (pf && d[k + '_f']) || d[k] || STR.ar[k] || k;
  if (s.includes('{p}')) s = s.replace(/\{p\}/g, (window.U && U.partnerName && U.partnerName()) || '…');
  return s;
}
// my own gendered words (e.g. the "I miss you" button)
function tMe(k) {
  const d = STR[LANG] || STR.ar;
  return (window.U && U.me && U.me.gender === 'f' && d[k + '_f']) || d[k] || k;
}
function setLang(l) {
  LANG = l === 'en' ? 'en' : 'ar';
  localStorage.setItem('us_lang', LANG);
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
}
setLang(LANG);
