// Racing World 스토리 모드 (서버·클라이언트 공용)
// 등장인물
export const CAST = {
  seoyun: { name: '한서윤', role: '레이싱 월드 페스티벌 디렉터', color: '#ffd23f', init: '서' },
  marco:  { name: '마르코', role: '전설의 정비사', color: '#4fc3ff', init: 'M' },
  hana:   { name: '하나', role: '드리프트 퀸', color: '#ff3df2', init: '하' },
  leon:   { name: '레온 크로스', role: '무패의 챔피언 · 라이벌', color: '#ff4d4d', init: 'L' },
  jay:    { name: '제이', role: '스트리트 레이서 · 정보통', color: '#2ee68a', init: 'J' },
  me:     { name: '나', role: '신인 드라이버', color: '#ffffff', init: '나' },
};

// 목표 타입
// race {circuit?, pos}       : 해당 서킷(생략 시 아무 곳) 레이스에서 pos위 이내
// rival {circuit}            : 라이벌 레이스에서 레온보다 먼저 결승
// drift {score}              : 드리프트 존 점수
// trap {kmh}                 : 스피드 트랩 속도
// upgrade / paint / tune     : 해당 작업 1회
// buy {cls}                  : 해당 클래스 이상 차 구매
// level {n}                  : 레벨 도달
// ta {circuit}               : 타임어택 완주
export const CHAPTERS = [
  {
    title: '1장 · 레이싱 월드에 오신 것을 환영합니다',
    intro: [
      ['seoyun', '어서 와요! 여기가 바로 세계 최대의 자동차 축제, 레이싱 월드예요.'],
      ['seoyun', '이 섬에서는 실력 하나로 모든 게 결정돼요. 루키에서 시작해서 골드 배지를 다는 사람은 극소수죠.'],
      ['seoyun', '먼저 실력을 보여줘요. 다운타운 스트리트 레이스에서 3위 안에 들어오면 정식 페스티벌 드라이버로 등록해 줄게요.'],
    ],
    goals: [{ type: 'race', circuit: 'city', pos: 3, text: '다운타운 스트리트 레이스 3위 이내' }],
    outro: [
      ['seoyun', '좋아요! 첫 레이스치고 꽤 하는데요?'],
      ['seoyun', '등록 축하금이에요. 정비소에 들러봐요. 마르코가 기다리고 있을 거예요.'],
    ],
    reward: { credits: 50000, xp: 2000 },
  },
  {
    title: '2장 · 정비소의 마르코',
    intro: [
      ['marco', '자네가 서윤이 말한 신인인가? 차 상태가... 순정 그대로군.'],
      ['marco', '레이스는 운전 실력 반, 머신 반이야. 메뉴의 업그레이드에서 아무 부품이나 하나 올려 봐.'],
      ['marco', '그리고 그 밋밋한 색은 좀 바꾸게. 관중은 멋진 차에 환호하거든.'],
    ],
    goals: [
      { type: 'upgrade', text: '업그레이드 1회 장착' },
      { type: 'paint', text: '차량 도색 1회' },
      { type: 'race', pos: 8, text: '아무 서킷 레이스 완주' },
    ],
    outro: [
      ['marco', '훨씬 낫군. 이제야 레이싱카 같아.'],
      ['marco', '참, 요즘 산 쪽에서 드리프트로 유명한 녀석이 있다던데... 하나라고 하지.'],
    ],
    reward: { credits: 60000, xp: 2500 },
  },
  {
    title: '3장 · 드리프트 퀸',
    intro: [
      ['hana', '흐음, 네가 요즘 소문난 루키? 레이스는 빠르다던데, 옆으로도 달릴 줄 알아?'],
      ['hana', '캐니언 드리프트 존에서 15,000점 넘겨봐. 핸드브레이크로 차를 던지고, 가속으로 각을 유지하는 거야.'],
      ['hana', '팁 하나. 튜닝에서 "드리프트 세팅"을 켜면 훨씬 쉬워져.'],
    ],
    goals: [{ type: 'drift', score: 15000, text: '드리프트 존에서 15,000점 이상' }],
    outro: [
      ['hana', '...오, 제법인데? 인정할게.'],
      ['hana', '근데 조심해. 레온 크로스가 너를 지켜보고 있어. 이 섬의 무패 챔피언이야.'],
    ],
    reward: { credits: 70000, xp: 3000 },
  },
  {
    title: '4장 · 속도의 맛',
    intro: [
      ['jay', '야, 신인! 레온 얘기 들었지? 그 녀석은 직선에서 절대 안 져.'],
      ['jay', '고속도로 스피드 트랩을 200km/h 이상으로 통과해 봐. 진짜 속도가 뭔지 알게 될 거야.'],
    ],
    goals: [{ type: 'trap', kmh: 200, text: '스피드 트랩 200km/h 이상' }],
    outro: [
      ['jay', '하하! 카메라에 찍힌 숫자 봤어? 이제 레온이랑 붙어볼 만하겠는데.'],
      ['leon', '...네가 요즘 시끄럽다는 루키인가.'],
      ['leon', '레이크 루프에서 기다리지. 실망시키지 마라.'],
    ],
    reward: { credits: 80000, xp: 3000 },
  },
  {
    title: '5장 · 첫 번째 대결',
    intro: [
      ['leon', '규칙은 간단해. 나보다 먼저 결승선을 통과해라.'],
      ['leon', '내 차는 R34 GT-R. 너 같은 신인한테 질 일은 없지만.'],
      ['seoyun', '레온은 코너 탈출이 정말 빨라요. 브레이크를 일찍 밟고, 빨리 가속하는 게 핵심이에요!'],
    ],
    goals: [{ type: 'rival', circuit: 'lake', carId: 'nissan_skyline_gt_r_v_spec_ii_r34_2002', skill: 0.97, text: '레이크 루프에서 레온보다 먼저 결승' }],
    outro: [
      ['leon', '...운이 좋았군. 다음엔 이렇게 안 될 거다.'],
      ['seoyun', '레온을 이기다니! 섬 전체가 난리가 났어요. 이제 더 강한 차가 필요할 거예요.'],
    ],
    reward: { credits: 150000, xp: 5000 },
  },
  {
    title: '6장 · 새로운 머신',
    intro: [
      ['marco', '레온이 다음엔 진짜 차를 들고 올 거야. 자네도 준비해야지.'],
      ['marco', '딜러나 경매장에서 A 클래스 이상 차를 하나 구해 와. 그리고 포레스트 링에서 우승해서 실력을 증명하라고.'],
    ],
    goals: [
      { type: 'buy', cls: 'A', text: 'A 클래스 이상 차량 구매' },
      { type: 'race', circuit: 'forest', pos: 1, text: '포레스트 링 우승' },
    ],
    outro: [
      ['marco', '좋은 차를 골랐군. 잘 다뤄 주게.'],
      ['hana', '산에서 소식 들었어? 알파인 패스는 진짜 실력자만 살아남는 곳이야.'],
    ],
    reward: { credits: 200000, xp: 6000 },
  },
  {
    title: '7장 · 산을 정복하라',
    intro: [
      ['hana', '알파인 패스는 눈 덮인 고갯길이야. 고저차가 심해서 브레이킹 포인트를 외워야 해.'],
      ['hana', '알파인 패스에서 우승하고, 드리프트 존에서 40,000점을 넘겨봐. 그럼 너도 진짜 산의 왕이야.'],
    ],
    goals: [
      { type: 'race', circuit: 'alpine', pos: 1, text: '알파인 패스 우승' },
      { type: 'drift', score: 40000, text: '드리프트 존 40,000점 이상' },
    ],
    outro: [
      ['hana', '...졌다. 완전히. 앞으로 언니라고 불러도 돼. 아, 반대인가?'],
      ['jay', '큰일이야! 레온이 맥라렌 720S를 뽑았대. 코스탈 하이웨이에서 기다린다고!'],
    ],
    reward: { credits: 250000, xp: 7000 },
  },
  {
    title: '8장 · 해안선의 리벤지',
    intro: [
      ['leon', '지난번은 실수였다. 이번엔 720S다. 직선에서 끝장을 내주지.'],
      ['jay', '코스탈 하이웨이는 초고속 코스야. 슬립스트림(바로 뒤에 붙으면 공기저항 감소)을 이용해!'],
    ],
    goals: [{ type: 'rival', circuit: 'coast', carId: 'mclaren_720s_2017', skill: 0.98, text: '코스탈 하이웨이에서 레온보다 먼저 결승' }],
    outro: [
      ['leon', '...말도 안 돼.'],
      ['leon', '좋다. 인정하지. 하지만 진짜 승부는 그랑프리다. 거기서 모든 걸 끝내자.'],
      ['seoyun', 'RW 그랑프리 결승전이 확정됐어요! 그 전에 실력을 더 쌓아요. 레벨 20을 달성해요.'],
    ],
    reward: { credits: 350000, xp: 9000 },
  },
  {
    title: '9장 · 결승을 향해',
    intro: [
      ['seoyun', '그랑프리 결승은 섬 최고의 무대예요. 레벨 20 이상의 드라이버만 출전할 수 있어요.'],
      ['marco', '레온의 결승 머신은 코닉세그 제스코라는 소문이야. 자네 차도 최대한 다듬어 둬.'],
    ],
    goals: [
      { type: 'level', n: 20, text: '레벨 20 달성' },
      { type: 'race', circuit: 'gp', pos: 1, text: 'RW 그랑프리 서킷 우승 (예선)' },
    ],
    outro: [
      ['seoyun', '예선 1위 통과! 이제 결승만 남았어요.'],
      ['leon', '여기까지 올라온 건 칭찬해 주지. 하지만 거기까지다.'],
    ],
    reward: { credits: 400000, xp: 10000 },
  },
  {
    title: '10장 · 그랑프리 결승',
    intro: [
      ['seoyun', '드디어 결승이에요. 관중석이 꽉 찼어요!'],
      ['hana', '긴장하지 마. 넌 이미 나도 이겼잖아.'],
      ['jay', '모두가 너한테 걸었어. 가서 보여줘!'],
      ['leon', '시작하자. 레이싱 월드의 왕을 정할 시간이다.'],
    ],
    goals: [{ type: 'rival', circuit: 'gp', carId: 'koenigsegg_jesko_absolut_2022', skill: 1.0, text: 'RW 그랑프리 결승에서 레온보다 먼저 결승' }],
    outro: [
      ['leon', '...내가 졌다. 완벽하게.'],
      ['leon', '이 섬의 챔피언 자리는 이제 네 거다. 하지만 언젠가 다시 도전하겠다.'],
      ['seoyun', '축하해요, 레이싱 월드의 새 챔피언! 우승 트로피와 함께 특별한 차를 준비했어요.'],
      ['seoyun', '이제 남은 목표는 하나. 레벨 45, 금색 골드 배지! 진짜 레전드가 되어 주세요.'],
    ],
    reward: { credits: 1000000, xp: 20000, car: 'bugatti_bolide_2024' },
  },
];

export function storyRewardFor(ch) { return CHAPTERS[ch] ? CHAPTERS[ch].reward : null; }
