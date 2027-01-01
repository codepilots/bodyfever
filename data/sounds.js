// Original short effects shipped in assets/sounds/. These IDs are the only values
// the newsroom can select; a saved show never gets to supply an audio URL.
export const SOUND_LIBRARY={
  impact:"Rubbery punch or kick impact",
  rocket:"Tiny rocket blasting off",
  pump:"Squeaky balloon pump",
  clunk:"Chunky printing press or block landing",
  splash:"Playful water splash",
  spark:"Electric crackle and zap",
  boing:"Springy cartoon bounce",
  chime:"Bright reward ping",
  whoosh:"Fast airy swish",
  squeak:"Comical rubber twist",
  shutter:"Camera shutter snap",
  ice:"Brittle ice crystal crack",
  ratchet:"Mechanical winding clicks",
  celebrate:"Party popper and quick cheer",
  tumble:"Comic pots and pans tumbling",
  newsflash:"Paper flip and printing press slam",
  footstep:"Quick trainer footsteps on gym floor",
  stomp:"Huge comic boot stomp on a stage",
  clap:"Crisp hand clap",
  whistle:"Short referee sports whistle",
  basketball:"Basketball bouncing on court",
  tennis:"Tennis racket striking a ball",
  goal:"Brief sports crowd cheer",
  typewriter:"Mechanical typewriter keys and carriage bell",
  paper:"Newspaper rustling and flipping open",
  "camera-flash":"Camera flash burst and shutter clicks",
  phone:"Old-fashioned telephone ring",
  keyboard:"Computer keyboard typing clicks",
  robot:"Friendly robot servo movement and chirp",
  cash:"Cash register drawer and cha-ching",
  coin:"Coin dropping and ringing",
  train:"Toy-like train horn and wheels",
  "car-horn":"Friendly vintage car horn honks",
  bike:"Bicycle bell ring",
  airplane:"Tiny propeller aircraft flyby",
  dog:"Playful small dog bark",
  bird:"Cheerful bird chirp",
  rain:"Rain pattering on an umbrella",
  wind:"Gust of wind rustling leaves",
  glass:"Bright glass clink",
  door:"Wooden door creak and click",
  bell:"Small service desk bell ding",
  drum:"Comedic snare drum rimshot",
  cooking:"Frying pan sizzle",
  popcorn:"Rapid popcorn pops",
  bubble:"Watery bubble popping",
  suction:"Suction cup popping off a surface",
  "arcade-hit":"Bright rising arcade beat reward",
  "arcade-combo":"Ascending arcade combo starburst",
  "arcade-win":"Arcade round-clear victory flourish",
  "arcade-perfect":"Maximum-combo arcade jackpot flourish"
};

// Tags let the director discover sounds even when it searches for a headline's
// subject (e.g. climate, transport, finance) instead of a sound's exact name.
export const SOUND_TAGS={
  impact:"movement boxing punch kick hit sport collision", rocket:"space launch flight science transport",
  pump:"movement inflation balloon pressure growth", clunk:"movement mechanical printing stacking delivery",
  splash:"water swimming surfing flood sport", spark:"electricity science energy technology charge",
  boing:"movement jump bounce spring toy", chime:"reward bell music timing", whoosh:"movement dodge speed wind flight",
  squeak:"movement rubber twist friction", shutter:"camera photography media celebrity news", ice:"weather winter ice freeze science",
  ratchet:"machine work mechanical winding fishing construction", celebrate:"win reward celebration crowd",
  tumble:"miss failure clatter falling crash", newsflash:"title news media printing",
  footstep:"movement march walk step dance running fitness", stomp:"movement step squat kick heavy giant",
  clap:"movement hands applause music rhythm", whistle:"sport referee football race competition",
  basketball:"sport basketball ball bounce court", tennis:"sport tennis racket tournament ball",
  goal:"sport football stadium crowd competition victory",
  typewriter:"news media writing author book literature office", paper:"news media newspaper article books reading",
  "camera-flash":"news photography camera media celebrity award", phone:"communications telephone conversation announcement signal",
  keyboard:"technology computer internet programming office typing", robot:"technology science robotics AI machine automation",
  cash:"money economy business shopping retail finance", coin:"money economy finance cash currency price",
  train:"transport rail travel transit railway", "car-horn":"transport car vehicle traffic road travel",
  bike:"transport cycling bicycle sport travel", airplane:"transport aviation flight travel airport",
  dog:"animal pet wildlife canine", bird:"animal wildlife nature birds", rain:"weather climate water umbrella rain",
  wind:"weather climate nature air storm leaves", glass:"everyday object glass dishes dining", door:"everyday object house building opening closing",
  bell:"everyday object school shop service announcement", drum:"music rhythm percussion comedy performance",
  cooking:"food cooking kitchen restaurant frying", popcorn:"food cinema movie film snack cooking",
  bubble:"water bubbles science soap underwater", suction:"movement pull suction vacuum grip toy",
  "arcade-hit":"arcade reward rhythm beat score", "arcade-combo":"arcade reward combo streak beat",
  "arcade-win":"arcade victory round clear reward", "arcade-perfect":"arcade victory jackpot perfect combo reward"
};

// These feedback sounds belong to the rhythm judge, independent of the story.
export const ARCADE_SOUNDS=["arcade-hit","arcade-combo","arcade-win","arcade-perfect"];
const presentationOnly=["celebrate","tumble","newsflash",...ARCADE_SOUNDS];
const storyOnly=["goal","rain","cooking"];
export const HIT_SOUNDS=Object.keys(SOUND_LIBRARY).filter(id=>!presentationOnly.includes(id) && !storyOnly.includes(id));
export const STORY_SOUNDS=Object.keys(SOUND_LIBRARY).filter(id=>!["celebrate","tumble",...ARCADE_SOUNDS].includes(id));

// First choice is the default for local editions, old shows and the boss.
export const TEMPLATE_SOUNDS={
  launch:["rocket","whoosh","boing","airplane"], press:["clunk","shutter","ratchet","paper","typewriter"],
  dodge:["whoosh","shutter","boing","camera-flash"], inflate:["pump","squeak","boing","bubble"],
  smash:["impact","clunk","ice","stomp"], reel:["ratchet","splash","whoosh","suction"],
  freeze:["ice","chime","spark","glass"], balance:["chime","boing","clunk","bell"],
  beat:["impact","chime","clunk","clap","drum"], race:["whoosh","boing","impact","footstep","whistle"],
  charge:["spark","ratchet","chime","robot"], stack:["clunk","boing","impact","coin"],
  carry:["clunk","whoosh","chime","footstep"], twist:["squeak","splash","ratchet","paper"],
  step:["clunk","boing","chime","footstep","stomp"], wave:["splash","whoosh","boing","wind"],
  kick:["impact","whoosh","boing","tennis","basketball"], flamingo:["splash","chime","boing","bird"],
  eavesdrop:["chime","shutter","spark","phone"], shove:["clunk","impact","whoosh","door"],
  singalong:["chime","boing","impact","clap","drum"], punch:["impact","clunk","whoosh","drum"],
  boss:["ratchet","clunk","impact"]
};

export const ENDING_SOUNDS={
  orbit:["rocket","celebrate","boing","airplane"], grow:["celebrate","pump","boing","popcorn"],
  tower:["clunk","celebrate","impact","coin"], stampede:["celebrate","whoosh","impact","goal","stomp"],
  disco:["celebrate","chime","spark","clap","drum"], page:["newsflash","celebrate","shutter","paper","typewriter"],
  splat:["splash","tumble","impact","suction"], fizzle:["spark","tumble","squeak","robot"],
  bury:["tumble","clunk","impact","stomp"], deflate:["squeak","pump","whoosh","bubble"],
  melt:["splash","ice","tumble","rain"], snail:["tumble","boing","squeak","drum"]
};

export function hitSound(game={}){
  const choices=Object.hasOwn(TEMPLATE_SOUNDS,game.key)?TEMPLATE_SOUNDS[game.key]:TEMPLATE_SOUNDS.boss;
  return HIT_SOUNDS.includes(game.hitSound)?game.hitSound:choices[0];
}

export const storySound=(game={})=>STORY_SOUNDS.includes(game.storySound)?game.storySound:"newsflash";

export function endingSound(scene,won,game={}){
  const choices=Object.hasOwn(ENDING_SOUNDS,scene)?ENDING_SOUNDS[scene]:[won?"celebrate":"tumble"];
  const selected=game.big?.[won?"win":"miss"]?.sound;
  return choices.includes(selected)?selected:choices[0];
}
